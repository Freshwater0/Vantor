import { readCounts, today } from '../count.js';
import { cleanEmail, day, esc, HttpError, newId, newToken, now, page, PRODUCTS, redirect, sha } from './core.js';
import { accountFor, isAdmin, isOwner } from './auth.js';
import { accessRoutes, staffRoutes } from './staff.js';
import { countOf, everyone, peopleRoutes, personRow } from './people.js';
import { emailRow, emailsFailed, emailsSent, send } from './email.js';
import { DEFAULTS, missing, money, onSale, priceOf, testMode } from './settings.js';
import { removeMedia, uploadMedia, isPath } from './media.js';
import { readAll, update, idFor } from '../store.js';
import { applicationEmail, boughtEmail, waitlistEmail } from '../emails.js';

const names = (k) => PRODUCTS[k].name;
const pick = (chosen, blank) => `<select name="product">${blank ? `<option value="">${blank}</option>` : ''}${Object.keys(PRODUCTS).map((k) => `<option value="${k}"${chosen === k ? ' selected' : ''}>${names(k)}</option>`).join('')}</select>`;
const tabs = [['', 'Home'], ['/people', 'People'], ['/lessons', 'Lessons'], ['/settings', 'Selling'], ['/more', 'More']];
const log = (env, user, what) => env.DB.prepare('INSERT INTO audit (id, at, who, what) VALUES (?, ?, ?, ?)').bind(newId(), now(), user.email, what).run();
const button = (action, label, fields = {}, quiet = true) => `<form method="post" action="${action}">${Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join('')}<button${quiet ? ' class="quiet"' : ''}>${label}</button></form>`;

const fileBox = (name, label, value, accept) => `<div class="upload" data-accept="${accept}"><label>${label}<input type="file" accept="${accept}" data-for="${name}"></label><input type="hidden" name="${name}" value="${esc(value)}"><p class="small" aria-live="polite">${value ? 'Uploaded.' : 'Nothing uploaded yet.'}</p>${value ? `<label class="check"><input type="checkbox" name="${name}_clear" value="1"> Remove it</label>` : ''}</div>`;
const lessonForm = (l = {}) => `<form method="post" action="/admin/lessons${l.id ? `/${l.id}` : ''}" class="card">
<label>Course ${pick(l.product)}</label>
<label>Module, such as Gym basics <input name="module" value="${esc(l.module)}" maxlength="100"></label>
<label>Lesson title <input name="title" value="${esc(l.title)}" maxlength="200" required></label>
<label>Order (1 comes first) <input name="position" type="number" value="${l.position ?? 1}"></label>
${fileBox('video', 'Video (MP4 works on every phone)', l.video, 'video/mp4,video/quicktime,video/webm')}
${fileBox('captions', 'Captions (VTT file)', l.captions, '.vtt')}
${fileBox('file', 'PDF to download', l.file, 'application/pdf')}
<label>Notes under the video <textarea name="notes" rows="5" maxlength="20000">${esc(l.notes)}</textarea></label>
<label class="check"><input type="checkbox" name="sample" value="1"${l.sample ? ' checked' : ''}> Free sample, watchable before buying</label>
<label class="check"><input type="checkbox" name="published" value="1"${l.published ? ' checked' : ''}> Show to members</label>
<button>${l.id ? 'Save' : 'Add lesson'}</button></form>`;

/** Counts for the last weeks, from the same records that hold the sign-ups and payments */
async function report(env) {
  const seen = {}; for (const c of await readCounts(today(new Date(Date.now() - 30 * 864e5)))) { const k = `${c.page}|${c.source}`; (seen[k] ??= [c.page === '/' ? 'Home' : c.page.slice(1), c.source, 0, 0])[c.what === 'view' ? 2 : 3] += c.n; }
  const visits = Object.values(seen).sort((a, b) => b[2] + b[3] - a[2] - a[3]).slice(0, 40);
  const weeks = 8, start = now() - weeks * 7 * 86400;
  const [people, apps, { results: sold }, { results: subs }] = await Promise.all([readAll('people/'), readAll('applications/'), env.DB.prepare("SELECT product, source, amount, created_at FROM purchases WHERE status = 'paid' AND amount > 0").all(), env.DB.prepare('SELECT status, created_at FROM subscriptions').all()]);
  const joins = people.flatMap((p) => Object.entries(p.courses ?? {}).map(([c, j]) => ({ c, at: Date.parse(j.joined) / 1000, from: j.source?.utm_source || 'No tag' })));
  const rows = Array.from({ length: weeks }, (_, i) => { const a = start + i * 7 * 86400, b = a + 7 * 86400; const inWeek = (t) => t >= a && t < b;
    return [`${day(a)}`, joins.filter((j) => j.c === 'strength' && inWeek(j.at)).length, joins.filter((j) => j.c === 'wealth' && inWeek(j.at)).length, apps.filter((x) => inWeek(Date.parse(x.first_applied) / 1000)).length, sold.filter((x) => inWeek(x.created_at)).length, subs.filter((x) => inWeek(x.created_at)).length, money(sold.filter((x) => inWeek(x.created_at)).reduce((t, x) => t + x.amount, 0))]; }).reverse();
  const from = {}; for (const j of joins) (from[j.from] ??= { strength: 0, wealth: 0, mastery: 0, sold: 0 })[j.c]++;
  for (const a of apps) (from[a.source?.utm_source || 'No tag'] ??= { strength: 0, wealth: 0, mastery: 0, sold: 0 }).mastery++;
  for (const x of sold) (from[x.source || 'No tag'] ??= { strength: 0, wealth: 0, mastery: 0, sold: 0 }).sold++;
  return { rows, from, visits };
}
const table = (head, rows) => `<div class="scroll" tabindex="0" role="region" aria-label="Table: ${head.slice(0, 2).join(', ')}"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${typeof c === 'object' && c ? c.html : esc(c ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

export async function adminRoutes(env, request, url, form, user) {
  const path = url.pathname;
  if (path !== '/admin' && !path.startsWith('/admin/')) return null;
  const open = await staffRoutes(env, request, url, form); if (open) return open;
  if (!isAdmin(env, user)) return redirect('/admin/login');
  const post = request.method === 'POST'; const owner = isOwner(env, user); const S = env.settings;
  const at = path.match(/^\/admin(\/\w+)?/)[1] ?? ''; const here = { '/customers': '/people', '/numbers': '/more', '/history': '/more', '/access': '/more', '/launch': '/more', '/email': '/more' }[at] ?? at;
  const show = (t, b, script) => page(t, `<nav class="tabs" aria-label="Admin">${tabs.filter(([p]) => owner || p === '/lessons').map(([p, n]) => `<a href="/admin${p}"${p === here ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>${testMode(env) ? '<p class="error">Stripe is in test mode. No real money is taken.</p>' : ''}${b}`, { script, nav: '<a href="/">Website</a><form method="post" action="/admin/logout"><button class="link">Log out</button></form>' });

  if (path === '/admin/upload' && ['POST', 'PUT'].includes(request.method)) return uploadMedia(request, url, form);

  const les = path.match(/^\/admin\/lessons(?:\/([0-9a-f-]{36})(\/delete)?)?$/);
  if (les) {
    const id = les[1]; const old = id ? await env.DB.prepare('SELECT * FROM lessons WHERE id = ?').bind(id).first() : null; if (id && !old) return null;
    if (!post) {
      if (les[2]) return null;
      if (old) return show('Edit lesson', `<h1>${esc(old.title)}</h1><p><a href="/lesson/${id}">See it as a member</a></p>${lessonForm(old)}${button(`/admin/lessons/${id}/delete`, 'Delete this lesson and its files')}`, 'admin');
      const { results } = await env.DB.prepare('SELECT * FROM lessons ORDER BY product, position, title').all();
      return show('Lessons', `<h1>Lessons</h1>${results.length ? table(['Course', 'Module', 'Order', 'Lesson', ''], results.map((l) => [names(l.product), l.module, l.position, { html: `<a href="/admin/lessons/${l.id}">${esc(l.title)}</a>` }, `${l.published ? 'Live' : 'Hidden'}${l.sample ? ', free sample' : ''}${l.video ? '' : ', no video'}${l.video && !l.captions ? ', no captions' : ''}`])) : '<p>No lessons yet. Add the first one below.</p>'}<h2>Add a lesson</h2>${lessonForm()}`, 'admin');
    }
    if (les[2]) { await env.DB.prepare('DELETE FROM lessons WHERE id = ?').bind(id).run(); await log(env, user, `Deleted the lesson "${old.title}"`); for (const f of [old.video, old.captions, old.file]) if (f) await removeMedia(f).catch((e) => console.error('file not removed', e?.name)); return redirect('/admin/lessons'); }
    const v = { product: String(form.get('product')), title: String(form.get('title') ?? '').trim().slice(0, 200) }; const f = {};
    for (const k of ['video', 'captions', 'file']) { f[k] = form.get(`${k}_clear`) ? '' : String(form.get(k) ?? ''); if (f[k] && !isPath(f[k])) throw new HttpError(400, 'One of the files didn\'t upload properly. Please upload it again.'); }
    if (!PRODUCTS[v.product] || !v.title) throw new HttpError(400, 'Choose a course and give the lesson a title.');
    await env.DB.prepare(`INSERT INTO lessons (id, product, module, position, title, notes, video, captions, file, sample, published) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET product = excluded.product, module = excluded.module, position = excluded.position, title = excluded.title, notes = excluded.notes, video = excluded.video, captions = excluded.captions, file = excluded.file, sample = excluded.sample, published = excluded.published`)
      .bind(id ?? newId(), v.product, String(form.get('module') ?? '').trim().slice(0, 100), Number.parseInt(form.get('position'), 10) || 0, v.title, String(form.get('notes') ?? '').slice(0, 20000), f.video, f.captions, f.file, form.get('sample') ? 1 : 0, form.get('published') ? 1 : 0).run();
    await log(env, user, `${id ? 'Changed' : 'Added'} the lesson "${v.title}"`);
    return redirect('/admin/lessons');
  }
  if (!owner) return path === '/admin' ? redirect('/admin/lessons') : null;

  const tools = { show, log, button, post,
    /** Accepting someone emails them a private link to pay, which lasts 14 days */
    async approve(a, file) {
      if (!onSale(env, S, 'mastery')) throw new HttpError(400, "Mastery isn't on sale yet, so there is no payment link to send.");
      const secret = newToken(); const token = `${idFor(a.email)}.${secret}`;
      await update(file, (x) => x && { ...x, status: 'approved', link: sha(token), link_expires: now() + 14 * 86400 });
      await send(env, a.email, "You're approved for Mastery", [{ title: "You've been accepted. Now the work starts." }, `Hi ${a.name.split(' ')[0]},`, "I've read your application, and I want to work with you.", "You showed me where you want to go. Now we build the plan to get you there, one on one.", `Mastery is ${priceOf(S, 'mastery')}, charged every month until you cancel. Use the button below to see everything and join. The link lasts 14 days.`, 'PS: Got a question first? Reply to this email.', 'Anton'], { label: 'See Mastery and join', url: `${env.SITE_URL}/mastery/join?t=${token}` });
    },
    async decline(a, file) {
      await send(env, a.email, 'Your Mastery application', [`Hi ${a.name.split(' ')[0]},`, "Thanks for applying for Mastery and telling me about your goals.", "I've read your application, and I can't offer you a place right now. I know that's not the answer you wanted, and I appreciate the time you put into it.", 'Anton']);
      await update(file, (x) => x && { ...x, status: 'declined', link: undefined });
    } };
  const handled = (await peopleRoutes(env, url, form, user, tools)) ?? (await accessRoutes(env, url, form, user, tools)); if (handled) return handled;

  if (path === '/admin') {
    const people = await everyone(env); const n = (g) => countOf(people, g); const fresh = n('new');
    const failed = await emailsFailed(env); const views = (await readCounts(today(new Date(Date.now() - 6 * 864e5)))).filter((c) => c.what === 'view').reduce((t, c) => t + c.n, 0);
    const big = (v, label, href) => `<a class="card big" href="${href}"><strong>${v}</strong><span>${label}</span></a>`;
    return show('Admin', `<h1>Hi ${esc(user.name)}</h1><p>${fresh ? `You have ${fresh} new ${fresh === 1 ? 'application' : 'applications'} to read.` : "You're up to date. No new applications."}</p>
<div class="grid">${big(fresh, 'New applications', '/admin/people?show=new')}${big(n('strength'), 'Waiting for Strength', '/admin/people?show=strength')}${big(n('wealth'), 'Waiting for Wealth', '/admin/people?show=wealth')}${big(views, 'Page views, last 7 days', '/admin/numbers')}</div>
${n('erase') ? `<p class="error">${n('erase')} ${n('erase') === 1 ? 'person has' : 'people have'} asked to be deleted. <a href="/admin/people?show=erase">See who</a></p>` : ''}
${failed ? `<p class="error">${failed} ${failed === 1 ? "email didn't" : "emails didn't"} send in the last 7 days. <a href="/admin/email">See which</a></p>` : ''}
<h2>Latest people</h2>${people.length ? `<ul class="people">${people.slice(0, 6).map(personRow).join('')}</ul><p><a class="button quiet" href="/admin/people">See everyone</a></p>` : '<p class="empty">Nobody yet. New sign-ups and applications show up here straight away.</p>'}`);
  }
  if (path === '/admin/numbers') {
    const r = await report(env);
    return show('Numbers', `<a class="back" href="/admin/more">&larr; More</a><h1>Numbers</h1><h2>Last eight weeks</h2>${table(['Week from', 'Strength sign-ups', 'Wealth sign-ups', 'Mastery applications', 'Courses sold', 'New members', 'Course sales'], r.rows)}
<h2>Where sign-ups came from</h2>${table(['Source', 'Strength', 'Wealth', 'Mastery', 'Bought a course'], Object.entries(r.from).map(([k, v]) => [k, v.strength, v.wealth, v.mastery, v.sold]))}
<p class="small">To see which post works best, add a tag to the link you share, such as ${esc(env.SITE_URL)}/?utm_source=tiktok. Mastery payments are in Stripe.</p>
<h2>Visits, last 30 days</h2>${table(['Page', 'From', 'Page views', 'Course clicks'], r.visits)}`);
  }
  if (path === '/admin/email') {
    let said = '';
    if (post && env.mail) try { await send(env, user.email, ...(form.get('which') === 'application' ? applicationEmail(env.SITE_URL, user.name) : PRODUCTS[form.get('which')] ? boughtEmail(form.get('which'), { name: user.name, price: priceOf(S, form.get('which')), fresh: true, booking: S.booking_url }, { label: 'Choose a password', url: env.SITE_URL }) : waitlistEmail(env.SITE_URL, user.name, ['strength']))); said = `<p role="status"><strong>Sent to ${esc(user.email)}.</strong> Check your inbox, and your junk folder if it isn't there in a few minutes.</p>`; } catch (e) {
      console.error(JSON.stringify({ at: 'email test', step: e?.step, code: e?.code }));
      said = `<p class="error" role="alert">${{ login: "The inbox didn't accept the password. In Cloudflare, replace SMTP_PASSWORD with the one you use to open the inbox.", to: "Your login's email address wasn't accepted.", from: 'The inbox refused to send. Check that it is active in Spaceship.' }[e?.step] ?? "The email didn't go. Wait a minute and try again."}</p>`;
    }
    const sent = await emailsSent(env); const known = new Set((await everyone(env)).map((p) => p.id));
    return show('Emails', `<a class="back" href="/admin/more">&larr; More</a><h1>Emails</h1>${said}${env.mail ? `<p>Emails come from ${esc(env.EMAIL_FROM.match(/<(.+)>/)?.[1] ?? env.EMAIL_FROM)}.</p><p>Send yourself the same email your customers get:</p><div class="row">${button('/admin/email', 'Waitlist email', { which: 'waitlist' }, false)}${button('/admin/email', 'Application email', { which: 'application' })}${Object.keys(PRODUCTS).map((k) => button('/admin/email', `Bought ${names(k)}`, { which: k })).join('')}</div>` : '<p>The inbox isn\'t connected yet. In Cloudflare, add a secret called SMTP_PASSWORD with the password for the inbox.</p>'}<h2>Sent by the website</h2><p class="small">The latest 100. Emails you write yourself are in your Spacemail Sent folder.</p>${sent.length ? `<ul class="people">${sent.map((m) => emailRow(m, known.has(m.person) ? `<a href="/admin/people/${m.person}">${esc(m.address)}</a>` : `<span>${esc(m.address)}</span>`)).join('')}</ul>` : '<p class="empty">Nothing yet.</p>'}`);
  }
  if (path === '/admin/more') return show('More', `<h1>More</h1><ul class="people">${[['/admin/numbers', 'Numbers', 'Visits, sign-ups and sales'], ['/admin/access', 'Who can log in', 'Add or remove people from this admin'], ['/admin/email', 'Emails', env.mail ? 'What the website sent, and a test button' : 'Not connected yet'], ['/admin/launch', 'Email the waitlist', "Tell people their course is open"], ['/admin/customers/give', 'Give someone a course', 'Free access to Strength or Wealth'], ['/admin/history', 'History', 'Every change made here'], ['/admin/backup', 'Download everything', 'A full copy, to keep somewhere safe']].map(([h, t, d]) => `<li><a href="${h}"><strong>${t}</strong><span class="small">${d}</span></a></li>`).join('')}</ul>`);
  if (path === '/admin/sale' && post) {
    const k = String(form.get('product')); if (!PRODUCTS[k]) return null; const on = form.get('on') === '1';
    if (on && missing(env, S, k).length) throw new HttpError(400, `${names(k)} isn't ready to sell yet.`);
    await save(env, { [`sale_${k}`]: on ? '1' : '' }); await log(env, user, `${on ? 'Started' : 'Stopped'} selling ${names(k)}`); return redirect('/admin/settings');
  }

  if (path === '/admin/settings') {
    if (!post) { const box = (k, label, rows) => `<label>${label}${rows ? `<textarea name="${k}" rows="${rows}" maxlength="40000">${esc(S[k])}</textarea>` : `<input name="${k}" value="${esc(S[k])}" maxlength="500">`}</label>`;
      const shop = Object.keys(PRODUCTS).map((k) => { const m = missing(env, S, k); return `<section class="card"><h2>${names(k)}, ${priceOf(S, k)}</h2>${onSale(env, S, k) ? `<p>On sale now.</p>${button('/admin/sale', `Stop selling ${names(k)}`, { product: k, on: '' })}` : m.length ? `<p>Before you can sell this:</p><ul>${m.map((x) => `<li>${x}</li>`).join('')}</ul>` : `<p>Ready. Buyers ${testMode(env) ? 'will use test cards' : 'will be charged real money'}.</p>${button('/admin/sale', `Start selling ${names(k)}`, { product: k, on: '1' }, false)}`}</section>`; }).join('');
      return show('Selling', `<h1>Selling</h1><div class="grid">${shop}</div><h2>Prices and policies</h2><form method="post" action="/admin/settings"><section class="card"><h2>Prices in AUD</h2>${Object.keys(PRODUCTS).map((k) => `<label>${names(k)}${k === 'mastery' ? ', each month' : ''}<input name="amount_${k}" inputmode="decimal" value="${Number(S[`amount_${k}`]) / 100}" required></label>`).join('')}<p class="small">New prices apply to new buyers only. Current Mastery members keep paying what they agreed to.</p></section>
<section class="card"><h2>What buyers get</h2><p class="small">Shown before they pay. Say how many lessons, how long access lasts, what support they get and who it suits.</p>${Object.keys(PRODUCTS).map((k) => box(`access_${k}`, names(k), 4)).join('')}</section>
<section class="card"><h2>Contact and Mastery</h2>${box('support_email', 'Contact email shown to customers')}${box('booking_url', 'Link to book calls')}${box('contact_url', 'Link to message you')}${box('onboarding', 'First steps for new Mastery members', 5)}</section>
<section class="card"><h2>Policies</h2><p class="small">Start a line with # for a heading. Anything still in [square brackets] stops you selling, so blanks can't go out by mistake.</p>${box('terms', 'Terms', 16)}${box('refunds', 'Refunds and cancelling', 12)}</section><button>Save everything</button></form>`); }
    const next = {};
    for (const k of Object.keys(DEFAULTS)) { if (k.startsWith('sale_') || !form.has(k)) continue; let v = String(form.get(k)).replace(/\r\n/g, '\n').trim().slice(0, 40000);
      if (k.startsWith('amount_')) { if (!/^\d{1,5}(\.\d{1,2})?$/.test(v) || Number(v) < 1) throw new HttpError(400, 'Prices need to be a number of dollars, like 200.'); v = String(Math.round(Number(v) * 100)); }
      if (k.endsWith('_url') && v && !/^https:\/\/\S+$/.test(v)) throw new HttpError(400, 'Links need to start with https://');
      if (k === 'support_email' && v && !cleanEmail(v)) throw new HttpError(400, "That contact email doesn't look right.");
      if (v !== S[k]) next[k] = v; }
    await save(env, next); for (const k of Object.keys(next)) await log(env, user, `Changed ${k.replace('_', ' ')}${k.startsWith('amount_') ? ` from ${money(S[k])} to ${money(next[k])}` : ''}`);
    return redirect('/admin/settings');
  }

  if (['/admin/applications', '/admin/waitlist', '/admin/customers'].includes(path) && !post) return redirect('/admin/people');
  if (path === '/admin/launch' && !post) return show('Email the waitlist', `<a class="back" href="/admin/more">&larr; More</a><h1>Email the waitlist</h1><p>Each person gets one email per course. People who unsubscribed are skipped. It sends 50 at a time.</p>${url.searchParams.has('sent') ? `<p role="status"><strong>${Number(url.searchParams.get('sent'))} sent.</strong> ${Number(url.searchParams.get('left')) ? `${Number(url.searchParams.get('left'))} to go, so press it again.` : 'Everyone has it.'}</p>` : ''}${['strength', 'wealth'].map((k) => `<section class="card"><h2>${names(k)}</h2>${onSale(env, S, k) ? button('/admin/launch', `Email the ${names(k)} waitlist`, { product: k }, false) : "<p>Not on sale yet, so there's nothing to tell them.</p>"}</section>`).join('')}`);
  if (path === '/admin/launch' && post) {
    const k = String(form.get('product')); if (!['strength', 'wealth'].includes(k) || !onSale(env, S, k)) throw new HttpError(400, "That course isn't on sale.");
    const { results } = await env.DB.prepare("SELECT id FROM done WHERE id LIKE ?").bind(`launch:${k}:%`).all(); const had = new Set(results.map((r) => r.id));
    const due = (await readAll('people/')).filter((p) => p.courses?.[k] && !p.unsubscribed && !p.erase_requested && !had.has(`launch:${k}:${idFor(p.email)}`)); let sent = 0;
    for (const p of due.slice(0, 50)) {
      const key = `launch:${k}:${idFor(p.email)}`; const mine = await env.DB.prepare('INSERT INTO done (id, at) VALUES (?, ?) ON CONFLICT DO NOTHING').bind(key, now()).run(); if (!mine.meta.changes) continue;
      try { await send(env, p.email, `${names(k)} is open`, [{ title: `${names(k)} is open.` }, `${p.name ? `Hi ${p.name},` : 'Hi there,'}`, 'You put your name down early. This is the moment you were waiting for.', `${names(k)} is open now, for ${priceOf(S, k)}. You pay once.`, "Look at what's inside. If you're ready to do the work, I'll see you in there.", 'PS: Got a question? Reply to this email.', 'Anton'], { label: `See ${names(k)}`, url: `${env.SITE_URL}/${k}` }, `${env.SITE_URL}/unsubscribe`); sent++; } catch (e) { await env.DB.prepare('DELETE FROM done WHERE id = ?').bind(key).run(); console.error('launch email stopped', e?.message); break; }
    }
    await log(env, user, `Emailed ${sent} people that ${names(k)} is open`); return redirect(`/admin/launch?sent=${sent}&left=${due.length - sent}`);
  }

  if (path === '/admin/customers' && post) return giveAccess(env, user, form);
  if (path === '/admin/customers/give' && !post) return show('Give someone a course', `<a class="back" href="/admin/more">&larr; More</a><h1>Give someone a course</h1>${env.open ? `<p>They get an email with a link to open it.</p><form method="post" action="/admin/customers" class="card"><label>Their email <input name="email" type="email" required></label><label>Course <select name="product"><option value="strength">Strength</option><option value="wealth">Wealth</option></select></label><button>Give access</button></form>` : '<p>This works once customer logins are on.</p>'}`);
  const c = path.match(/^\/admin\/customers\/([0-9a-f-]{36})(?:\/(plan|remove|age))?$/);
  if (c) {
    const p = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(c[1]).first(); if (!p) return null;
    if (!post) { if (c[2]) return null; const plan = await env.DB.prepare('SELECT * FROM plans WHERE user_id = ?').bind(p.id).first(); const { results: bought } = await env.DB.prepare('SELECT * FROM purchases WHERE user_id = ? ORDER BY created_at DESC').bind(p.id).all();
      return show(p.email, `<a class="back" href="/admin/people/${idFor(p.email)}">&larr; Back</a><h1>${esc(p.name || p.email)}</h1><p>${esc(p.email)}</p><p class="small">${p.adult_at ? `Confirmed 18+ on ${day(p.adult_at)}.` : p.adult_blocked ? 'Entered a date of birth under 18.' : 'Age not confirmed yet.'}</p>${p.adult_blocked && !p.adult_at ? button(`/admin/customers/${p.id}/age`, 'Let them enter their age again') : ''}
<h2>Courses</h2>${bought.length ? table(['Course', 'Status', 'Paid', 'Date', ''], bought.map((b) => [names(b.product), b.status, b.amount ? money(b.amount) : 'Free', day(b.created_at), { html: b.status === 'paid' ? button(`/admin/customers/${p.id}/remove`, 'Close access', { purchase: b.id }) : '' }])) : '<p>None.</p>'}
<h2>Mastery plan</h2><p class="small">They see this in their Mastery area. Nobody else can.</p><form method="post" action="/admin/customers/${p.id}/plan" class="card"><label>Plan <textarea name="body" rows="12" maxlength="20000">${esc(plan?.body)}</textarea></label><button>Save plan</button></form>`); }
    if (c[2] === 'plan') { await env.DB.prepare('INSERT INTO plans (user_id, body, updated_at) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at').bind(p.id, String(form.get('body') ?? '').slice(0, 20000), now()).run(); await log(env, user, `Updated ${p.email}'s plan`); }
    else if (c[2] === 'remove') { await env.DB.prepare("UPDATE purchases SET status = 'removed' WHERE id = ? AND user_id = ?").bind(String(form.get('purchase')), p.id).run(); await log(env, user, `Closed a course for ${p.email}`); }
    else if (c[2] === 'age') { await env.DB.prepare('UPDATE users SET adult_blocked = NULL WHERE id = ?').bind(p.id).run(); await log(env, user, `Let ${p.email} enter their age again`); } else return null;
    return redirect(`/admin/customers/${p.id}`);
  }

  if (path === '/admin/history') { const { results } = await env.DB.prepare('SELECT * FROM audit ORDER BY at DESC LIMIT 300').all(); return show('History', `<a class="back" href="/admin/more">&larr; More</a><h1>History</h1><p>Every change made in this admin area.</p>${table(['When', 'Who', 'What'], results.map((a) => [new Date(a.at * 1000).toLocaleString('en-AU', { timeZone: 'Australia/Melbourne' }), a.who, a.what]))}`); }
  if (path === '/admin/backup') {
    const out = { made: new Date().toISOString(), waitlist: await readAll('people/'), notes: await readAll('notes/'), applications: (await readAll('applications/')).map(({ link, ...a }) => a) };
    for (const t of ['users', 'purchases', 'subscriptions', 'lessons', 'progress', 'plans', 'settings', 'audit', 'emails']) out[t] = (await env.DB.prepare(`SELECT * FROM ${t}`).all()).results.map(({ password, ...r }) => r);
    await log(env, user, 'Downloaded a backup'); return new Response(JSON.stringify(out, null, 1), { headers: { 'content-type': 'application/json', 'content-disposition': `attachment; filename="vantor-backup-${out.made.slice(0, 10)}.json"` } });
  }
  return null;
}
const save = (env, values) => Promise.all(Object.entries(values).map(([k, v]) => env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').bind(k, v).run()));
async function giveAccess(env, user, form) {
  if (!env.open) throw new HttpError(400, 'Turn on customer logins first.');
  const email = cleanEmail(form.get('email')); const product = String(form.get('product')); if (!email || !['strength', 'wealth'].includes(product)) throw new HttpError(400, 'Check the email and course.');
  const u = await accountFor(env, email); await env.DB.prepare('INSERT INTO purchases (id, user_id, product, created_at) VALUES (?, ?, ?, ?)').bind(`gift_${newId()}`, u.id, product, now()).run(); await log(env, user, `Gave ${email} ${names(product)}`);
  await send(env, email, `${names(product)} is open for you`, [`You've been given ${names(product)}.`, 'Use this link and enter your email to choose a password.'], { label: 'Open your account', url: `${env.SITE_URL}/forgot` });
  return redirect(`/admin/customers/${u.id}`);
}
