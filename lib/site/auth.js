import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';
import { cleanEmail, cookie, esc, HttpError, ipOf, limit, newId, newToken, now, page, redirect, safeNext, setCookie, sha } from './core.js';
import { admins, send } from './email.js';

const COOKIE = '__Host-vantor';
const DAYS = 30 * 86400;
const COST = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

const derive = (password, salt) => new Promise((ok, no) =>
  scrypt(password.normalize('NFKC'), salt, 32, COST, (e, key) => (e ? no(e) : ok(key))));

export async function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString('base64')}:${(await derive(password, salt)).toString('base64')}`;
}
async function checkPassword(password, stored) {
  // Do the same work for unknown emails, so timing doesn't reveal who has an account
  const [salt, key] = (stored ?? `${'A'.repeat(22)}==:${'A'.repeat(43)}=`).split(':').map((s) => Buffer.from(s, 'base64'));
  const same = timingSafeEqual(await derive(password, salt), key);
  return Boolean(stored) && same;
}

export const isOwner = (env, user) => Boolean(user) && admins(env).includes(user.email);
const editors = (env) => (env.EDITOR_EMAILS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
/** Owners can do everything. Editors can only add and change lessons. */
export const isAdmin = (env, user) => isOwner(env, user) || (Boolean(user) && editors(env).includes(user.email));

export async function currentUser(env, request) {
  const token = cookie(request, COOKIE);
  if (!token) return null;
  return env.DB.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ? AND s.expires_at > ?')
    .bind(sha(token), now()).first();
}
export async function startSession(env, userId) {
  const token = newToken();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now()),
    env.DB.prepare('INSERT INTO sessions (hash, user_id, expires_at) VALUES (?, ?, ?)').bind(sha(token), userId, now() + DAYS),
  ]);
  return setCookie(COOKIE, token, DAYS);
}

/** Finds the account for an email, or makes one without a password. */
export async function accountFor(env, email, name = '', createdBy = null) {
  await env.DB.prepare('INSERT INTO users (id, email, name, created_by, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING')
    .bind(newId(), email, name, createdBy, now()).run();
  return env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
}
export async function passwordLink(env, userId, hours) {
  const token = newToken();
  await env.DB.prepare('INSERT INTO links (hash, user_id, expires_at) VALUES (?, ?, ?)').bind(sha(token), userId, now() + hours * 3600).run();
  return { token, url: `${env.SITE_URL}/password?t=${token}` };
}

export const passwordForm = (token, error = '') => `
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}
<form method="post" action="/password" class="card">
<input type="hidden" name="t" value="${esc(token)}">
<label for="password">Choose a password</label>
<input id="password" name="password" type="password" autocomplete="new-password" minlength="10" maxlength="200" required aria-describedby="hint">
<p id="hint" class="small">At least 10 characters.</p>
<button>Save password</button></form>`;

const loginBody = (error = '', email = '', next = '') => `<h1>Welcome back</h1><p>Log in to pick up where you left off.</p>
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}
<form method="post" action="/login" class="card">${next ? `<input type="hidden" name="next" value="${esc(next)}">` : ''}
<label for="email">Email</label><input id="email" name="email" type="email" autocomplete="username" value="${esc(email)}" required>
<label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required>
<button>Log in</button></form>
<p><a href="/forgot">Forgot your password?</a></p><p>New here? <a href="/signup">Create an account</a></p>`;

const emailBody = (kind) => `<h1>${kind === 'signup' ? 'Create an account' : 'Reset your password'}</h1>
<p>${kind === 'signup' ? "We'll email you a link to choose your password. If you buy a course, your account is made for you." : "Enter your email and we'll send you a link."}</p>
<form method="post" action="/${kind}" class="card">
${kind === 'signup' ? '<label for="name">Name</label><input id="name" name="name" autocomplete="name" maxlength="100" required>' : ''}
<label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" required>
<button>Email me a link</button></form><p><a href="/login">Back to log in</a></p>`;

const expired = () => page('Link expired', '<h1>That link has expired</h1><p>Links work once and don\'t last long.</p><a class="button" href="/forgot">Get a new link</a>', { status: 400, photo: 'mastery', back: '/login' });

export async function authRoutes(env, request, url, form, user) {
  const { pathname: path } = url;
  const ip = ipOf(request);
  const post = request.method === 'POST';

  if (path === '/login') {
    const next = safeNext(post ? form.get('next') : url.searchParams.get('next'));
    const back = next.startsWith('/buy/') ? next : '/';
    if (!post) return user ? redirect(next || '/account') : page('Log in', loginBody('', '', next), { photo: 'mastery', back });
    const email = cleanEmail(form.get('email')) ?? '';
    await limit(env, `login-ip:${ip}`, 30, 900);
    await limit(env, `login:${email}`, 10, 900);
    const found = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
    const good = await checkPassword(String(form.get('password') ?? '').slice(0, 200), found?.password);
    if (!good) return page('Log in', loginBody("That email and password don't match.", email, next), { status: 401, photo: 'mastery', back });
    return redirect(next || '/account', [await startSession(env, found.id)]);
  }

  if (path === '/logout' && post) {
    const token = cookie(request, COOKIE);
    if (token) await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(sha(token)).run();
    return redirect('/', [setCookie(COOKIE, '', 0)]);
  }

  if (path === '/signup' || path === '/forgot') {
    const kind = path.slice(1);
    if (!post) return page(kind === 'signup' ? 'Create an account' : 'Reset your password', emailBody(kind), { back: user ? '/account' : '/login', photo: kind === 'signup' ? 'strength' : 'mastery', user, admin: isAdmin(env, user) });
    const email = cleanEmail(form.get('email'));
    if (!email) throw new HttpError(400, "That email address doesn't look right.");
    await limit(env, `mail-ip:${ip}`, 15, 3600);
    await limit(env, `mail:${email}`, 4, 3600);
    const found = kind === 'signup'
      ? await accountFor(env, email, String(form.get('name') ?? '').trim().slice(0, 100))
      : await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
    if (found) {
      const link = await passwordLink(env, found.id, 1);
      await send(env, email, found.password ? 'Reset your VANTOR password' : 'Choose your VANTOR password',
        [found.password ? 'Use this link to choose a new password. It works once and lasts an hour.' : 'Use this link to choose your password and open your account. It works once and lasts an hour.',
          "If you didn't ask for this, you can ignore it."], { label: 'Choose a password', url: link.url });
    }
    // Same answer either way, so nobody can use this to find out who has an account
    return page('Check your email', '<h1>Check your email</h1><p>If that address can be used, a link is on its way. It lasts an hour. Check your junk folder if you can\'t see it.</p>', { photo: 'mastery', back: path });
  }

  if (path === '/password') {
    if (!post) {
      const live = await env.DB.prepare('SELECT 1 FROM links WHERE hash = ? AND expires_at > ?').bind(sha(url.searchParams.get('t') ?? ''), now()).first();
      if (!live) return expired();
    }
    if (!post) return page('Choose a password', `<h1>Choose a password</h1>${passwordForm(url.searchParams.get('t') ?? '')}`, { photo: 'strength' });
    const token = String(form.get('t') ?? '');
    const password = String(form.get('password') ?? '');
    if (password.length < 10 || password.length > 200)
      return page('Choose a password', `<h1>Choose a password</h1>${passwordForm(token, 'Please use at least 10 characters.')}`, { status: 400 });
    const hash = await hashPassword(password);
    // Deleting the link first means it can only ever be used once
    const link = await env.DB.prepare('DELETE FROM links WHERE hash = ? AND expires_at > ? RETURNING user_id').bind(sha(token), now()).first();
    if (!link) return expired();
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET password = ? WHERE id = ?').bind(hash, link.user_id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(link.user_id),
      env.DB.prepare('DELETE FROM links WHERE user_id = ?').bind(link.user_id),
    ]);
    return redirect('/account', [await startSession(env, link.user_id)]);
  }
  return null;
}
