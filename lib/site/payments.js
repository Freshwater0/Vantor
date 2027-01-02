import { createHmac, timingSafeEqual } from 'node:crypto';
import { cleanEmail, cookie, day, esc, HttpError, ipOf, limit, newToken, now, page, PRODUCTS, prose, redirect, setCookie, sha } from './core.js';
import { priceOf, onSale, settingsOf, testMode } from './settings.js';
import { ageFrom, blockCookie, blocked, dobBoxes, needsAge, notAllowed } from './adult.js';
import { idFor, update, one } from '../store.js';
import { accessOf } from './access.js';
import { accountFor, isAdmin, passwordForm, passwordLink, startSession } from './auth.js';
import { send, tellAdmin } from './email.js';
import { boughtEmail } from '../emails.js';

const BROWSER = '__Host-checkout';
const list = (items) => `<ul class="ticks">${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;

function encode(obj, prefix = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') encode(v, key, out); else out.append(key, String(v));
  }
  return out;
}
export async function stripe(env, method, path, body) {
  const r = await fetch(`${env.STRIPE_URL ?? 'https://api.stripe.com'}/v1${path}`, {
    method,
    headers: { authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, ...(body && { 'content-type': 'application/x-www-form-urlencoded' }) },
    body: body && encode(body),
  });
  const json = await r.json();
  if (!r.ok) throw new Error(`Stripe ${path}: ${json.error?.message ?? r.status}`);
  return json;
}

/** Opens Stripe Checkout. Card, Apple Pay and Google Pay show up there by themselves. */
async function checkout(env, { product, email, user, application, cancel, adult }) {
  const subscription = product === 'mastery';
  const browser = newToken();
  const metadata = { product, browser: sha(browser), user_id: user?.id, application_id: application, adult: adult ? '1' : undefined };
  const s = env.settings;
  const session = await stripe(env, 'POST', '/checkout/sessions', {
    mode: subscription ? 'subscription' : 'payment',
    line_items: { 0: { quantity: 1, price_data: { currency: 'aud', unit_amount: Number(s[`amount_${product}`]), product_data: { name: `VANTOR ${PRODUCTS[product].name}` }, recurring: subscription ? { interval: 'month' } : undefined } } },
    customer: user?.customer,
    customer_email: user?.customer ? undefined : email ?? user?.email,
    ...(subscription
      ? { subscription_data: { metadata: { product } } }
      : { customer_creation: user?.customer ? undefined : 'always', invoice_creation: { enabled: true }, allow_promotion_codes: true }),
    metadata,
    success_url: `${env.SITE_URL}/welcome?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.SITE_URL}${cancel ?? `/buy/${product}`}`,
  });
  return redirect(session.url, [setCookie(BROWSER, browser, 86400)]);
}

/** Copies the current state of a subscription from Stripe, so late or repeated events can't leave us wrong. */
async function syncSubscription(env, id, userId) {
  const s = await stripe(env, 'GET', `/subscriptions/${encodeURIComponent(id)}`);
  const owner = userId ?? (await env.DB.prepare('SELECT user_id FROM subscriptions WHERE id = ?').bind(id).first())?.user_id;
  if (!owner) return; // checkout.session.completed will link it to an account
  await env.DB.prepare(`INSERT INTO subscriptions (id, user_id, customer, status, period_end, ending, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET status = excluded.status, period_end = excluded.period_end, ending = excluded.ending, updated_at = excluded.updated_at`)
    .bind(s.id, owner, s.customer, s.status, s.current_period_end ?? s.items?.data?.[0]?.current_period_end ?? null,
      s.cancel_at_period_end || s.cancel_at ? 1 : 0, now(), now()).run();
  return s;
}

/** Runs something once per key. If it fails the key is released, so a retry can finish the job. */
async function once(env, key, work) {
  const claim = await env.DB.prepare('INSERT INTO done (id, at) VALUES (?, ?) ON CONFLICT DO NOTHING').bind(key, now()).run();
  if (!claim.meta.changes) return;
  try { await work(); } catch (e) {
    await env.DB.prepare('DELETE FROM done WHERE id = ?').bind(key).run();
    throw e;
  }
}

/** Which post or ad they first came from, if they joined the waitlist */
async function sourceFor(email, product) {
  try { const p = await one(`people/${idFor(email)}.json`); return (p?.courses?.[product] ?? p?.courses?.strength ?? p?.courses?.wealth)?.source?.utm_source ?? null; } catch { return null; }
}

/** Turns a paid checkout into an account with access. Safe to run many times for the same payment. */
async function fulfil(env, s) {
  const product = s.metadata?.product;
  if (!PRODUCTS[product] || s.status !== 'complete' || !['paid', 'no_payment_required'].includes(s.payment_status)) return null;
  const email = cleanEmail(s.customer_details?.email ?? s.customer_email);
  let user = s.metadata.user_id && await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(s.metadata.user_id).first();
  if (!user) {
    if (!email) throw new Error(`No email on ${s.id}`);
    user = await accountFor(env, email, s.customer_details?.name ?? '', s.id);
  }
  if (!user.customer && s.customer) await env.DB.prepare('UPDATE users SET customer = ? WHERE id = ? AND customer IS NULL').bind(s.customer, user.id).run();

  if (s.metadata.adult === '1') await env.DB.prepare('UPDATE users SET adult_at = ? WHERE id = ? AND adult_at IS NULL').bind(now(), user.id).run();

  if (s.mode === 'subscription') {
    await syncSubscription(env, s.subscription, user.id);
    const other = await env.DB.prepare("SELECT 1 FROM subscriptions WHERE user_id = ? AND id != ? AND status IN ('active', 'trialing', 'past_due')").bind(user.id, s.subscription).first();
    if (other) await once(env, `double:${s.id}`, () => tellAdmin(env, `${user.email} has two Mastery subscriptions`, ['Please cancel and refund one of them in Stripe.']));
    if (s.metadata.application_id) await update(`applications/${s.metadata.application_id}.json`, (a) => a && { ...a, status: 'member', link: undefined, pay: undefined });
  } else {
    const before = await env.DB.prepare("SELECT 1 FROM purchases WHERE user_id = ? AND product = ? AND status = 'paid' AND id != ?").bind(user.id, product, s.id).first();
    await env.DB.prepare('INSERT INTO purchases (id, user_id, product, payment_intent, amount, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING')
      .bind(s.id, user.id, product, s.payment_intent ?? null, s.amount_total ?? null, await sourceFor(user.email, product), now()).run();
    if (before) await once(env, `double:${s.id}`, () => tellAdmin(env, `${user.email} paid twice for ${PRODUCTS[product].name}`, ['They already owned this course. You may want to refund the second payment in Stripe.']));
  }
  await once(env, `welcome:${s.id}`, async () => {
    const link = user.password ? null : await passwordLink(env, user.id, 72);
    const S = env.settings ?? await settingsOf(env);
    await send(env, user.email, ...boughtEmail(product, { name: user.name || s.customer_details?.name || '', price: priceOf(S, product), fresh: Boolean(link), booking: S.booking_url }, link ? { label: 'Choose a password', url: link.url } : { label: 'Open my courses', url: `${env.SITE_URL}/account` }));
  });
  // Anton hears about every sale. If this email fails it must not hold up the customer
  await once(env, `sale:${s.id}`, () => tellAdmin(env, `New sale: ${PRODUCTS[product].name}`, [`${user.email} just paid $${((s.amount_total ?? 0) / 100).toLocaleString('en-AU')} AUD for ${PRODUCTS[product].name}.`, ...(product === 'mastery' ? ['Get in touch to set up their first call.'] : [])], { label: 'Open the admin', url: `${env.SITE_URL}/admin/people` })).catch((e) => console.error('sale alert failed', e?.message));
  return { user, product };
}

function verified(env, payload, header) {
  const parts = (header ?? '').split(',').map((p) => p.split('='));
  const t = Number(parts.find(([k]) => k === 't')?.[1]);
  if (!env.STRIPE_WEBHOOK_SECRET || !t || Math.abs(now() - t) > 300) return false;
  const want = createHmac('sha256', env.STRIPE_WEBHOOK_SECRET).update(`${t}.${payload}`).digest();
  return parts.some(([k, v]) => {
    const got = Buffer.from(v ?? '', 'hex');
    return k === 'v1' && got.length === want.length && timingSafeEqual(got, want);
  });
}

export async function webhook(env, request) {
  const payload = await request.text();
  if (!verified(env, payload, request.headers.get('stripe-signature'))) return new Response('Bad signature', { status: 400 });
  const event = JSON.parse(payload);
  const o = event.data.object;
  await once(env, event.id, async () => {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded':
        await fulfil(env, await stripe(env, 'GET', `/checkout/sessions/${encodeURIComponent(o.id)}`));
        break;
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const before = await env.DB.prepare('SELECT s.status, s.ending, u.email FROM subscriptions s JOIN users u ON u.id = s.user_id WHERE s.id = ?').bind(o.id).first();
        const s = await syncSubscription(env, o.id); if (!before || !s) break;
        const end = s.current_period_end ?? s.items?.data?.[0]?.current_period_end; const live = ['active', 'trialing', 'past_due'];
        if (live.includes(before.status) && !live.includes(s.status)) await send(env, before.email, 'Your Mastery membership has ended', ['Your Mastery access is now closed, and you won\'t be charged again.', 'Any course you bought on its own is still yours.']);
        else if (!before.ending && (s.cancel_at_period_end || s.cancel_at)) await send(env, before.email, "You've cancelled Mastery", [`You won't be charged again. You keep access until ${day(end)}.`, 'Changed your mind? You can undo this from your account before then.'], { label: 'Open my account', url: `${env.SITE_URL}/account` });
        break;
      }
      case 'invoice.upcoming': { // Stripe sends this a set number of days before each renewal
        const u = await env.DB.prepare("SELECT u.email, s.ending FROM subscriptions s JOIN users u ON u.id = s.user_id WHERE s.customer = ? AND s.status IN ('active', 'trialing') ORDER BY s.updated_at DESC LIMIT 1").bind(o.customer).first();
        const due = o.next_payment_attempt ?? o.period_end;
        if (u && !u.ending && due) await send(env, u.email, 'Your Mastery membership renews soon',
          [`Your next payment of $${(o.amount_due / 100).toLocaleString('en-AU', { minimumFractionDigits: o.amount_due % 100 ? 2 : 0 })} AUD is due on ${day(due)}.`, "You don't need to do anything to stay. If you'd like to stop, cancel from your account before that date and you won't be charged again."],
          { label: 'Open my account', url: `${env.SITE_URL}/account` });
        break;
      }
      case 'invoice.payment_failed': {
        const u = await env.DB.prepare('SELECT u.email FROM subscriptions s JOIN users u ON u.id = s.user_id WHERE s.customer = ?').bind(o.customer).first();
        if (u) await send(env, u.email, "Your Mastery payment didn't go through",
          ["Your card was declined. We'll try it again over the next few days, and your access stays open while we do.", 'If your card has changed, please update it so you keep your place.'],
          { label: 'Update my card', url: `${env.SITE_URL}/account` });
        break;
      }
      case 'charge.refunded': // only a full refund closes access
        if (o.refunded && o.payment_intent) await setPurchase(env, o.payment_intent, 'refunded');
        break;
      case 'charge.dispute.created':
        if (o.payment_intent) await setPurchase(env, o.payment_intent, 'disputed');
        break;
      case 'charge.dispute.closed':
        if (o.payment_intent && o.status === 'won') await setPurchase(env, o.payment_intent, 'paid');
        break;
    }
  });
  return new Response('ok');
}
const setPurchase = (env, pi, status) => env.DB.prepare("UPDATE purchases SET status = ? WHERE payment_intent = ? AND status != 'refunded'").bind(status, pi).run();

async function refuse(env, user) {
  if (user) await env.DB.prepare('UPDATE users SET adult_blocked = ? WHERE id = ?').bind(now(), user.id).run();
  return new Response((await notAllowed(null)).body, { status: 403, headers: { 'content-type': 'text/html; charset=utf-8', 'set-cookie': blockCookie() } });
}

export async function paymentRoutes(env, request, url, form, user) {
  const { pathname: path } = url;
  const post = request.method === 'POST';
  const ip = ipOf(request);

  const S = env.settings; const admin = isAdmin(env, user);
  const banner = testMode(env) ? '<p class="error">Test mode. No real money is taken.</p>' : '';
  const agree = `<p class="small">By continuing you agree to the <a href="/terms">terms</a> and <a href="/refunds">refund policy</a>. Questions? Email <a href="mailto:${esc(S.support_email)}">${esc(S.support_email)}</a>.</p>`;
  const taxed = '<p class="small">Pay by card, Apple Pay or Google Pay on Stripe\'s secure page. Stripe emails your receipt.</p>';

  if (path === '/buy/strength' || path === '/buy/wealth') {
    const product = path.slice(5); const p = PRODUCTS[product];
    if ((await accessOf(env, user)).has(product)) return redirect(`/course/${product}`);
    if (!onSale(env, S, product)) return redirect(`/waitlist?course=${product}`);
    if (p.adult && needsAge(user) && blocked(request, user)) return notAllowed(user);
    const ask = p.adult && needsAge(user);
    const show = (error = '') => page(`Buy ${p.name}`, `${banner}<p class="small">Your order</p><h1>${p.name}</h1><p>${p.about}</p>${list(p.gets)}<div class="notes">${prose(S[`access_${product}`])}</div>
<div class="total"><span>One-off payment</span><strong>${priceOf(S, product)}</strong></div>${error && `<p class="error" role="alert">${error}</p>`}
<form method="post" action="/buy/${product}">${ask ? dobBoxes : ''}<button class="full">Continue to payment</button></form>${taxed}${agree}
${user ? '' : `<p class="small">Already a customer? <a href="/login?next=/buy/${product}">Log in first</a>.</p>`}`, { user, admin, photo: product, back: user ? '/account' : `/${product}`, status: error ? 400 : 200 });
    if (!post) return show();
    await limit(env, `buy:${ip}`, 30, 3600);
    if (ask) { const age = ageFrom(form); if (age === 'unclear') return show('Enter a real date of birth, like 7 3 1995.'); if (age === 'no') return refuse(env, user); }
    return checkout(env, { product, user, adult: p.adult });
  }

  if (path === '/mastery/join') {
    const token = String((post ? form.get('t') : url.searchParams.get('t')) ?? ''); const id = /^([0-9a-f]{64})\.[\w-]{20,}$/.exec(token)?.[1];
    const a = id ? await one(`applications/${id}.json`) : null;
    const emailed = a?.status === 'approved' && a.link === sha(token) && a.link_expires > now(); // Anton sent this link to their inbox
    const fromForm = a && a.status !== 'declined' && a.pay === sha(token) && a.pay_expires > now(); // they just filled in the form
    if (!emailed && !fromForm) return page('Link expired', `<h1>This link isn't active</h1><p>It may have expired or already been used. Email ${esc(S.support_email || 'me')} and I'll sort it out.</p>`, { status: 404 });
    const existing = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(a.email).first();
    if ((await accessOf(env, existing)).has('mastery')) return redirect('/account');
    if (!onSale(env, S, 'mastery')) return page('Nearly ready', "<h1>You're approved</h1><p>Payments aren't open yet. I'll email you when they are, and this link will work then.</p>");
    const own = emailed ? existing : user?.email === a.email ? user : null; // typing someone's email into the form doesn't prove it's theirs, so never use that account's saved cards
    const ask = needsAge(own); if (ask && blocked(request, own)) return notAllowed(null);
    const show = (error = '') => page('Join Mastery', `${banner}<h1>Welcome to Mastery, ${esc(a.name.split(' ')[0])}</h1>
<p>${emailed ? "You've been approved for 1:1 mentorship." : "I've got your details. One step left and we get to work."}</p>${list(PRODUCTS.mastery.gets)}<div class="notes">${prose(S.access_mastery)}</div><div class="total"><span>Charged today, then every month until you cancel</span><strong>${priceOf(S, 'mastery')}</strong></div>
<p>Your next payment is on ${day(now() + 30.4 * 86400)} or close to it. You can cancel or change your card any time from your account. If you cancel, you keep access until the end of the month you've paid for.</p>${error && `<p class="error" role="alert">${error}</p>`}
<form method="post" action="/mastery/join"><input type="hidden" name="t" value="${esc(token)}">${ask ? dobBoxes : ''}<button class="full">Continue to payment</button></form>${taxed}${agree}`, { user, photo: 'mastery', back: '/mastery', status: error ? 400 : 200 });
    if (!post) return show();
    await limit(env, `buy:${ip}`, 30, 3600);
    if (ask) { const age = ageFrom(form); if (age === 'unclear') return show('Enter a real date of birth, like 7 3 1995.'); if (age === 'no') return refuse(env, own); }
    return checkout(env, { product: 'mastery', user: own, email: a.email, application: id, cancel: `/mastery/join?t=${token}`, adult: true });
  }

  if (path === '/welcome') {
    const sid = url.searchParams.get('session_id') ?? '';
    if (!/^cs_[A-Za-z0-9_]+$/.test(sid) || !env.STRIPE_SECRET_KEY) return redirect('/account');
    await limit(env, `welcome:${ip}`, 60, 3600);
    const s = await stripe(env, 'GET', `/checkout/sessions/${sid}`);
    // Only the browser that paid gets past this point. A copied link shows nothing
    const mine = s.metadata?.browser && sha(cookie(request, BROWSER) ?? '') === s.metadata.browser;
    if (!mine) return page('Thank you', '<h1>Thank you</h1><p>Check your email for the link to your account, or <a href="/login">log in</a>.</p>', { user });
    let done = null;
    try { done = await fulfil(env, s); } catch (e) { console.error(e); } // the webhook will finish the job
    if (!done) return page('Payment received', '<h1>Nearly there</h1><p>Your payment is still being confirmed. We\'ll email you as soon as your access is open.</p>', { user });
    if (user?.id === done.user.id) return redirect(`/course/${done.product}`);
    const fresh = done.user.created_by === s.id && !done.user.password && !isAdmin(env, done.user);
    if (!fresh) return page('Thank you', `<h1>You're in</h1><p>${PRODUCTS[done.product].name} is on your account now. We've emailed ${esc(done.user.email)}.</p><p><a class="button" href="/login">Log in to start</a></p>`);
    const link = await passwordLink(env, done.user.id, 1);
    return page('Welcome', `<h1>You're in</h1><p>${PRODUCTS[done.product].name} is open on your new account, <strong>${esc(done.user.email)}</strong>. Choose a password and you can start now.</p>${passwordForm(link.token)}
<p><a href="/course/${done.product}">Do this later and start watching</a></p>`,
    { user: done.user, photo: done.product, cookies: [await startSession(env, done.user.id)] });
  }

  if (post && path === '/account/billing') {
    if (!env.STRIPE_SECRET_KEY) throw new HttpError(400, 'Billing is not connected yet.');
    if (!user) return redirect('/login');
    const sub = await env.DB.prepare('SELECT customer FROM subscriptions WHERE user_id = ? ORDER BY updated_at DESC').bind(user.id).first();
    const customer = sub?.customer ?? user.customer;
    if (!customer) throw new HttpError(400, 'There are no payments on this account yet.');
    const portal = await stripe(env, 'POST', '/billing_portal/sessions', { customer, configuration: env.PORTAL_CONFIG || undefined, return_url: `${env.SITE_URL}/account` });
    return redirect(portal.url);
  }
  return null;
}
