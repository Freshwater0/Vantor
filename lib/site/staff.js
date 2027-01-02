// Logging in to /admin. Each person gets a one-time invite link, then a strong password made for them.
// The passwords are random and long, so a quick hash is safe here. Customers choose their own, so theirs use a slow one (auth.js).
import { randomInt, timingSafeEqual } from 'node:crypto';
import { cleanEmail, cookie, day, esc, HttpError, ipOf, limit, newId, newToken, now, page, redirect, setCookie, sha } from './core.js';

const COOKIE = '__Host-vantor-admin', DAYS = 60 * 86400;
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const newPassword = () => Array.from({ length: 4 }, () => Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join('')).join('-');
const SHAPE = /^[a-z2-9]{5}(-[a-z2-9]{5}){3}$/;
const hashOf = (salt, password) => sha(`${salt}:${password}`);

/** Who is logged in to the admin, if anyone. `staff` is their role: owner or editor */
export async function currentStaff(env, request) {
  const token = cookie(request, COOKIE); if (!token) return null;
  const s = await env.DB.prepare('SELECT s.id, s.email, s.name, s.role FROM staff_sessions x JOIN staff s ON s.id = x.staff_id WHERE x.hash = ? AND x.expires_at > ?').bind(sha(token), now()).first();
  return s && { id: `staff-${s.id}`, staffId: s.id, email: s.email, name: s.name, staff: s.role };
}
async function start(env, id) {
  const token = newToken();
  await env.DB.batch([env.DB.prepare('DELETE FROM staff_sessions WHERE expires_at <= ?').bind(now()), env.DB.prepare('INSERT INTO staff_sessions (hash, staff_id, expires_at) VALUES (?, ?, ?)').bind(sha(token), id, now() + DAYS), env.DB.prepare('UPDATE staff SET seen_at = ? WHERE id = ?').bind(now(), id)]);
  return setCookie(COOKIE, token, DAYS);
}
export async function invite(env, role, staffId = null, days = 7) {
  const token = newToken();
  await env.DB.batch([env.DB.prepare('DELETE FROM invites WHERE expires_at <= ?').bind(now()), env.DB.prepare('INSERT INTO invites (hash, role, staff_id, expires_at) VALUES (?, ?, ?, ?)').bind(sha(token), role, staffId, now() + days * 86400)]);
  return `${env.SITE_URL}/admin/invite?t=${token}`;
}
const bare = (title, body, status = 200) => page(title, body, { status, nav: '<a href="/">Back to the website</a>' });
const fault = (e) => (e ? `<p class="error" role="alert">${esc(e)}</p>` : '');
const loginPage = (error, email = '') => bare('Admin login', `<h1>Admin login</h1>${fault(error)}<form method="post" action="/admin/login" class="card"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="username" value="${esc(email)}" required><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required><button>Log in</button></form><p class="small">Lost your password? Ask someone else with admin access to send you a new link.</p>`, error ? 401 : 200);

/** The only admin pages that open without being logged in */
export async function staffRoutes(env, request, url, form) {
  const path = url.pathname, post = request.method === 'POST', ip = ipOf(request);
  if (path === '/admin/login') {
    if (!post) return (await currentStaff(env, request)) ? redirect('/admin') : loginPage();
    const email = cleanEmail(form.get('email')) ?? '';
    await limit(env, `staff-ip:${ip}`, 20, 900); await limit(env, `staff:${email}`, 10, 900);
    const s = await env.DB.prepare('SELECT id, password FROM staff WHERE email = ?').bind(email).first();
    const [salt, want] = (s?.password ?? `none:${'0'.repeat(64)}`).split(':');
    const same = timingSafeEqual(Buffer.from(hashOf(salt, String(form.get('password') ?? '').trim().slice(0, 200))), Buffer.from(want));
    return s && same ? redirect('/admin', [await start(env, s.id)]) : loginPage("That email and password don't match.", email);
  }
  if (path === '/admin/logout' && post) {
    const token = cookie(request, COOKIE); if (token) await env.DB.prepare('DELETE FROM staff_sessions WHERE hash = ?').bind(sha(token)).run();
    return redirect('/admin/login', [setCookie(COOKIE, '', 0)]);
  }
  if (path === '/admin/invite') {
    await limit(env, `invite:${ip}`, 40, 900);
    const token = String((post ? form.get('t') : url.searchParams.get('t')) ?? '');
    const live = await env.DB.prepare('SELECT i.role, i.staff_id, s.email, s.name FROM invites i LEFT JOIN staff s ON s.id = i.staff_id WHERE i.hash = ? AND i.expires_at > ?').bind(sha(token), now()).first();
    if (!live) return bare('Link used', '<h1>This link has been used or has run out</h1><p>If you already set up your login, <a href="/admin/login">log in here</a>. If not, ask for a new link.</p>', 400);
    const show = (error = '', name = live.name ?? '', email = live.email ?? '') => bare('Set up your login', `<h1>Set up your admin login</h1><p>Add your details and save the password below. You'll stay logged in on this device.</p>${fault(error)}<form method="post" action="/admin/invite" class="card"><input type="hidden" name="t" value="${esc(token)}">
<label for="name">First name</label><input id="name" name="name" autocomplete="given-name" value="${esc(name)}" maxlength="60" required>
<label for="email">Email</label><input id="email" name="email" type="email" autocomplete="username" value="${esc(email)}"${live.staff_id ? ' readonly' : ''} required>
<label for="password">Your password</label><input id="password" name="password" type="text" autocomplete="new-password" value="${newPassword()}" readonly aria-describedby="keep">
<p id="keep" class="small">Say yes if your phone offers to save it. Otherwise copy it somewhere safe. It won't be shown again.</p><button>I've saved it. Open the admin</button></form>`, error ? 400 : 200);
    if (!post) return show();
    const name = String(form.get('name') ?? '').trim().slice(0, 60), email = live.staff_id ? live.email : cleanEmail(form.get('email')), password = String(form.get('password') ?? '');
    if (!name || !email) return show('Add your first name and a full email address.', name, String(form.get('email') ?? ''));
    if (!SHAPE.test(password)) return show('Please use the password made for you.', name, email);
    if (!live.staff_id && (await env.DB.prepare('SELECT 1 FROM staff WHERE email = ?').bind(email).first())) return show('That email already has a login. Use a different one, or log in.', name, '');
    // Using up the invite first means two people can never share one
    if (!(await env.DB.prepare('DELETE FROM invites WHERE hash = ? AND expires_at > ? RETURNING role').bind(sha(token), now()).first())) return redirect('/admin/login');
    const salt = newToken().slice(0, 16), stored = `${salt}:${hashOf(salt, password)}`, id = live.staff_id ?? newId();
    if (live.staff_id) await env.DB.batch([env.DB.prepare('UPDATE staff SET password = ?, name = ? WHERE id = ?').bind(stored, name, id), env.DB.prepare('DELETE FROM staff_sessions WHERE staff_id = ?').bind(id)]);
    else await env.DB.prepare('INSERT INTO staff (id, email, name, role, password, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, email, name, live.role, stored, now()).run();
    return redirect('/admin', [await start(env, id)]);
  }
  return null;
}

/** Who can log in: owners manage this from the admin */
export async function accessRoutes(env, url, form, user, { show, log, button, post }) {
  if (!url.pathname.startsWith('/admin/access')) return null;
  const list = async () => (await env.DB.prepare('SELECT id, email, name, role, seen_at FROM staff ORDER BY created_at').all()).results;
  const view = async (link = '', who = '') => show('Who can log in', `<h1>Who can log in</h1>${link ? `<section class="card" role="status"><h2>Send this link to ${esc(who)}</h2><p class="copy">${esc(link)}</p><p class="small">It works once and lasts 7 days. Anyone who opens it can set up a login, so send it privately.</p></section>` : ''}
${(await list()).map((s) => `<section class="card"><h2>${esc(s.name)}${s.id === user.staffId ? ' (you)' : ''}</h2><p>${esc(s.email)}<br><span class="small">${s.role === 'owner' ? 'Can see and change everything' : 'Can only add lessons'}. ${s.seen_at ? `Last logged in ${day(s.seen_at)}.` : ''}</span></p><div class="row">${button('/admin/access/reset', 'Make a new password link', { id: s.id })}${s.id === user.staffId ? '' : button('/admin/access/remove', 'Remove', { id: s.id })}</div></section>`).join('')}
<h2>Add someone</h2><form method="post" action="/admin/access/add" class="card"><label>What can they do? <select name="role"><option value="owner">See and change everything</option><option value="editor">Only add lessons</option></select></label><button>Make an invite link</button></form>`);
  if (url.pathname === '/admin/access' && !post) return view();
  if (!post) return null;
  if (url.pathname === '/admin/access/add') { const role = form.get('role') === 'editor' ? 'editor' : 'owner'; const link = await invite(env, role); await log(env, user, 'Made an admin invite link'); return view(link, 'them'); }
  const s = (await list()).find((x) => x.id === form.get('id')); if (!s) return null;
  if (url.pathname === '/admin/access/reset') { const link = await invite(env, s.role, s.id); await log(env, user, `Made a new password link for ${s.email}`); return view(link, s.name); }
  if (url.pathname === '/admin/access/remove') { if (s.id === user.staffId) throw new HttpError(400, "You can't remove yourself."); await env.DB.prepare('DELETE FROM staff WHERE id = ?').bind(s.id).run(); await log(env, user, `Removed ${s.email} from the admin`); return redirect('/admin/access'); }
  return null;
}
