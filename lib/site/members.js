import { day, esc, page, PRODUCTS, prose, redirect, safeNext } from './core.js';
import { onSale, priceOf } from './settings.js';
import { files } from './media.js';
import { needsAge } from './adult.js';
import { accessOf } from './access.js';
import { isAdmin } from './auth.js';

const row = (l, current) => `<li${l.id === current ? ' class="now"' : ''}><a href="/lesson/${l.id}"${l.id === current ? ' aria-current="page"' : ''}>${esc(l.title)}</a>${l.seen ? '<span class="small">Done</span>' : l.seconds > 20 ? '<span class="small">Started</span>' : ''}</li>`;
/** Lessons under their module headings, in order */
const lessonList = (rows, current) => { const out = []; for (const l of rows) { if (!out.length || out.at(-1).module !== l.module) out.push({ module: l.module, items: '' }); out.at(-1).items += row(l, current); } return out.map((m) => `${m.module ? `<h3>${esc(m.module)}</h3>` : ''}<ol class="lessons">${m.items}</ol>`).join(''); };
const lessonsOf = (env, user, product) => env.DB.prepare(`SELECT l.id, l.title, l.module, COALESCE(p.done, 0) = 1 AS seen, COALESCE(p.seconds, 0) AS seconds FROM lessons l LEFT JOIN progress p ON p.lesson_id = l.id AND p.user_id = ?
  WHERE l.product = ? AND l.published = 1 ORDER BY l.position, l.title`).bind(user.id, product).all();

export async function memberRoutes(env, request, url, form, user) {
  const { pathname: path } = url;
  const post = request.method === 'POST';
  const admin = isAdmin(env, user);
  const bar = (seen, total) => (total ? `<p class="small">${seen} of ${total} lessons done</p><progress max="${total}" value="${seen}">${seen} of ${total}</progress>` : '<p class="small">The first lessons are on their way.</p>');
  const show = (title, body, more = {}) => page(title, body, { user, admin, ...more });

  const isMember = path === '/account' || /^\/(course|lesson)\//.test(path);
  if (!isMember) return null;
  if (!user) return redirect(safeNext(path) ? `/login?next=${path}` : '/login');
  const open = await accessOf(env, user);

  if (path === '/account') {
    const sub = await env.DB.prepare('SELECT * FROM subscriptions WHERE user_id = ? ORDER BY updated_at DESC').bind(user.id).first();
    const live = sub && ['active', 'trialing', 'past_due'].includes(sub.status);
    const { results: counts } = await env.DB.prepare(`SELECT l.product, count(*) AS total, COALESCE(sum(p.done), 0) AS seen FROM lessons l
      LEFT JOIN progress p ON p.lesson_id = l.id AND p.user_id = ? WHERE l.published = 1 GROUP BY l.product`).bind(user.id).all();
    const cards = Object.entries(PRODUCTS).map(([k, p]) => {
      const c = counts.find((r) => r.product === k) ?? { total: 0, seen: 0 };
      return open.has(k)
        ? `<section class="course"><img src="/img/${k}.webp?v=2" alt=""><div><h2>${p.name}</h2><p>${p.about}</p>${bar(c.seen, c.total)}<a class="button full" href="/course/${k}">${c.seen && c.seen < c.total ? 'Continue' : 'Open'} ${p.name}</a></div></section>`
        : `<section class="course locked"><img src="/img/${k}.webp?v=2" alt=""><div><h2>${p.name}</h2><p>${p.about}</p><p class="price">${priceOf(env.settings, k)}</p><a class="button quiet full" href="${k === 'mastery' ? '/apply">Apply for Mastery' : onSale(env, env.settings, k) ? `/buy/${k}">Unlock ${p.name}` : `/waitlist?course=${k}">Join the waitlist`}</a></div></section>`;
    }).join('');
    const status = !sub ? '' : sub.status === 'past_due' ? `<p class="error" role="alert">Your last Mastery payment didn't go through. Please update your card to keep your place.</p>`
      : !live ? '<p>Your Mastery membership has ended.</p>'
      : sub.ending ? `<p>Mastery is cancelled and stays open until ${day(sub.period_end)}.</p>`
      : `<p>Mastery renews on ${day(sub.period_end)}.</p>`;
    return show('My courses', `<h1>${user.name ? `Welcome back, ${esc(user.name.split(' ')[0])}` : 'My courses'}</h1><div class="courses">${cards}</div>
${sub || user.customer ? `<h2>Billing</h2>${status}<form method="post" action="/account/billing"><button class="quiet">${live ? 'Update card, see invoices or cancel' : 'See my invoices'}</button></form>` : ''}
<h2>Account</h2><p>You're logged in as ${esc(user.email)}. <a href="/forgot">Change password</a></p>`);
  }

  const course = path.match(/^\/course\/([a-z]+)$/)?.[1];
  if (course) {
    if (!PRODUCTS[course]) return null;
    if (!open.has(course) && !admin) return redirect(`/${course}`);
    if (PRODUCTS[course].adult && needsAge(user) && !admin) return redirect(`/adult?next=${path}`);
    const { results } = await lessonsOf(env, user, course);
    const S = env.settings; const plan = course === 'mastery' ? await env.DB.prepare('SELECT * FROM plans WHERE user_id = ?').bind(user.id).first() : null;
    const extra = course !== 'mastery' ? '' : `${S.onboarding ? `<section class="card"><h2>Start here</h2>${prose(S.onboarding)}</section>` : ''}<div class="grid"><section class="card"><h2>Your calls</h2><p>Pick a time that suits you.</p>${S.booking_url ? `<a class="button" href="${esc(S.booking_url)}">Book or change a call</a>` : '<p class="small">Booking opens soon.</p>'}</section>
<section class="card"><h2>Message me</h2>${prose(S.access_mastery)}${S.contact_url ? `<a class="button" href="${esc(S.contact_url)}">Send a message</a>` : '<p class="small">Messaging opens soon.</p>'}</section></div>
<h2>Your plan</h2><section class="card">${plan ? `${prose(plan.body)}<p class="small">Updated ${day(plan.updated_at)}. Only you and I can see this.</p>` : '<p>I\'ll write your plan here after our first call.</p>'}</section>`;
    const next = results.find((l) => !l.seen) ?? results[0];
    const p = PRODUCTS[course];
    return show(p.name, `<a class="back" href="/account">&larr; Back</a><section class="banner"><img src="/img/${course}.webp?v=2" alt=""><div><h1>${p.name}</h1><p>${p.about}</p>${bar(results.filter((l) => l.seen).length, results.length)}
${next ? `<a class="button" href="/lesson/${next.id}">${results.every((l) => l.seen) ? 'Watch again' : results.some((l) => l.seen) ? 'Continue' : 'Start the first lesson'}</a>` : ''}</div></section>${extra}
${results.length ? `<h2>Lessons</h2>${lessonList(results)}` : ''}`);
  }

  const m = path.match(/^\/lesson\/([0-9a-f-]{36})(?:\/(done|at|video|captions|file))?$/);
  if (!m) return null;
  const lesson = await env.DB.prepare('SELECT * FROM lessons WHERE id = ?').bind(m[1]).first();
  if (!lesson || (!lesson.published && !admin)) return null;
  if (!open.has(lesson.product) && !admin) return redirect(`/${lesson.product}`);
  if (PRODUCTS[lesson.product].adult && needsAge(user) && !admin) return redirect(`/adult?next=/lesson/${lesson.id}`);
  if (['video', 'captions', 'file'].includes(m[2])) return sendFile(lesson, m[2]);
  if (m[2] === 'at') {
    if (!post) return null;
    await env.DB.prepare('INSERT INTO progress (user_id, lesson_id, seconds) VALUES (?, ?, ?) ON CONFLICT (user_id, lesson_id) DO UPDATE SET seconds = excluded.seconds').bind(user.id, lesson.id, Math.min(Math.max(Number.parseInt(form.get('seconds'), 10) || 0, 0), 86400)).run();
    return new Response(null, { status: 204 });
  }
  const { results: all } = await lessonsOf(env, user, lesson.product);
  const at = all.findIndex((l) => l.id === lesson.id);
  const next = at < 0 ? null : all[at + 1];
  const prev = all[at - 1];
  if (m[2]) {
    if (!post) return null;
    await env.DB.prepare('INSERT INTO progress (user_id, lesson_id, done) VALUES (?, ?, 1) ON CONFLICT (user_id, lesson_id) DO UPDATE SET done = 1, seconds = 0').bind(user.id, lesson.id).run();
    return redirect(next ? `/lesson/${next.id}` : `/course/${lesson.product}`);
  }
  return show(lesson.title, `<a class="back" href="/course/${lesson.product}">&larr; Back</a>${player(lesson, `/lesson/${lesson.id}`, all[at]?.seconds)}
<div class="watch"><div>${at < 0 ? '' : `<p class="small">Lesson ${at + 1} of ${all.length}</p>`}<h1>${esc(lesson.title)}</h1>${lesson.notes ? `<div class="notes">${esc(lesson.notes)}</div>` : ''}${lesson.file ? `<p><a class="button quiet" href="/lesson/${lesson.id}/file">Download the PDF</a></p>` : ''}
<div class="row">${prev ? `<a class="button quiet" href="/lesson/${prev.id}">Previous</a>` : ''}<form method="post" action="/lesson/${lesson.id}/done"><button>${next ? 'Done, next lesson' : 'Done, finish'}</button></form></div></div>
<aside><h2>${PRODUCTS[lesson.product].name}</h2>${lessonList(all, lesson.id)}</aside></div>`, { script: 'member' });
}

const player = (l, base, seconds = 0) => (l.video ? `<div class="player"><video controls playsinline preload="metadata" controlslist="nodownload" src="${base}/video"${seconds > 5 ? ` data-at="${seconds}"` : ''} data-save="${base.startsWith('/lesson') ? `${base}/at` : ''}" aria-label="${esc(l.title)}">${l.captions ? `<track kind="captions" srclang="en" label="English" src="${base}/captions" default>` : ''}</video></div>` : '');

/** Only ever called after the access check has passed */
async function sendFile(l, kind) {
  const path = l[kind]; if (!path) return null;
  if (kind === 'captions') { const t = await files().text(path); return t === null ? null : new Response(t, { headers: { 'content-type': 'text/vtt; charset=utf-8' } }); }
  return new Response(null, { status: 302, headers: { location: await files().link(path, kind === 'video' ? 3 * 3600 : 300, kind === 'file') } });
}

/** One free lesson per course, if Anton marks one. Wealth samples still need an adult account. */
export async function sampleRoutes(env, request, url, form, user) {
  const m = url.pathname.match(/^\/sample\/([0-9a-f-]{36})(?:\/(video|captions))?$/); if (!m || request.method === 'POST') return null;
  const l = await env.DB.prepare('SELECT * FROM lessons WHERE id = ? AND sample = 1 AND published = 1').bind(m[1]).first(); if (!l) return null;
  if (PRODUCTS[l.product].adult && needsAge(user)) return redirect(user ? '/adult' : '/login');
  if (m[2]) return sendFile(l, m[2]);
  return page(l.title, `<a class="back" href="/${l.product}">&larr; Back</a>${player(l, `/sample/${l.id}`)}<p class="small">A free lesson from ${PRODUCTS[l.product].name}</p><h1>${esc(l.title)}</h1>${l.notes ? `<div class="notes">${esc(l.notes)}</div>` : ''}<p><a class="button" href="/${l.product}">See the course</a></p>`, { user, admin: isAdmin(env, user) });
}
