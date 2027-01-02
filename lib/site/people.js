// Everyone in one place: waitlist, Mastery applications and customers, joined up by email and sorted into plain groups
import { day, esc, HttpError, PRODUCTS, redirect } from './core.js';
import { onSale } from './settings.js';
import { emailRow, emailsTo } from './email.js';
import { idFor, one, readAll, remove, update } from '../store.js';

export const GROUPS = {
  new: ['New applications', 'They applied for Mastery and nobody has replied yet.', 'Mastery'],
  talking: ['Talking', "You've been in touch and haven't decided yet.", 'Mastery'],
  accepted: ['Accepted', "You said yes. They haven't paid yet.", 'Mastery'],
  member: ['Members', 'They pay for Mastery every month.', 'Mastery'],
  declined: ['Not a fit', 'You decided not to take them on.', 'Mastery'],
  strength: ['Waiting for Strength', 'They want an email when Strength opens.', 'Courses'],
  wealth: ['Waiting for Wealth', 'They want an email when Wealth opens. They ticked 18 or over.', 'Courses'],
  customer: ['Bought a course', 'They have Strength, Wealth or both.', 'Courses'],
  left: ['Unsubscribed', "They asked for no more emails. Don't email them offers.", 'Other'],
  erase: ['Asked to be deleted', 'Open each one and delete their details.', 'Other'],
};
const STAGE = { new: 'new', talking: 'talking', approved: 'accepted', member: 'member', declined: 'declined' };
const TAG = { new: 'New application', accepted: 'Accepted', member: 'Mastery member', customer: 'Bought a course' };
const LIVE = ['active', 'trialing', 'past_due'];

export async function everyone(env) {
  const [list, apps, { results: users }] = await Promise.all([readAll('people/'), readAll('applications/'),
    env.DB.prepare("SELECT u.id, u.email, u.name, u.created_at, (SELECT group_concat(DISTINCT product) FROM purchases WHERE user_id = u.id AND status = 'paid') AS bought, (SELECT status FROM subscriptions WHERE user_id = u.id ORDER BY updated_at DESC LIMIT 1) AS mastery FROM users u").all()]);
  const all = new Map(); const at = (email) => { if (!all.has(email)) all.set(email, { email, id: idFor(email) }); return all.get(email); };
  for (const w of list) at(w.email).wait = w;
  for (const a of apps) at(a.email).app = a;
  for (const u of users) at(u.email).user = u;
  for (const p of all.values()) {
    const { wait, app, user } = p; const bought = user?.bought?.split(',') ?? []; const g = new Set();
    p.name = app?.name || wait?.name || user?.name || '';
    p.latest = [app?.updated, wait?.updated, user && new Date(user.created_at * 1000).toISOString()].filter(Boolean).sort().at(-1) ?? '';
    p.from = app?.source?.utm_source || Object.values(wait?.courses ?? {})[0]?.source?.utm_source || '';
    const member = LIVE.includes(user?.mastery);
    if (member) g.add('member'); else if (app && app.status !== 'member') g.add(STAGE[app.status] ?? 'new');
    if (wait?.unsubscribed || app?.unsubscribed) g.add('left');
    if (!wait?.unsubscribed && !member) for (const c of ['strength', 'wealth']) if (wait?.courses?.[c] && !bought.includes(c)) g.add(c);
    if (bought.length) g.add('customer');
    if (wait?.erase_requested || app?.erase_requested) g.add('erase');
    p.groups = [...g];
  }
  return [...all.values()].sort((a, b) => b.groups.includes('new') - a.groups.includes('new') || (a.latest < b.latest ? 1 : -1));
}
export const countOf = (people, g) => people.filter((p) => p.groups.includes(g)).length;
const when = (iso) => (iso ? day(Date.parse(iso) / 1000) : '');
const tags = (p) => `<span class="tags">${p.groups.map((g) => `<span class="tag${['new', 'erase'].includes(g) ? ' hot' : ''}">${TAG[g] ?? GROUPS[g][0]}</span>`).join('') || '<span class="tag">Has an account</span>'}</span>`;
export const personRow = (p) => `<li><a href="/admin/people/${p.id}"><strong>${esc(p.name || p.email)}</strong>${p.name ? `<span class="small">${esc(p.email)}</span>` : ''}${tags(p)}<span class="small">${p.app?.country ? `${esc(p.app.country)}, ` : ''}${when(p.latest)}${p.from ? `, from ${esc(p.from[0].toUpperCase() + p.from.slice(1))}` : ''}</span></a></li>`;
const cell = (v) => { let s = String(v ?? ''); if (/^\s*[=+\-@]/.test(s)) s = `'${s}`; return `"${s.replaceAll('"', '""')}"`; };
const chosen = (people, url) => { const g = Object.hasOwn(GROUPS, url.searchParams.get('show') ?? '') ? url.searchParams.get('show') : ''; const q = (url.searchParams.get('q') ?? '').trim().slice(0, 100); const find = q.toLowerCase();
  return { g, q, rows: people.filter((p) => (!g || p.groups.includes(g)) && (!find || `${p.name} ${p.email} ${p.app?.phone ?? p.app?.contact ?? ''} ${p.app?.country ?? ''}`.toLowerCase().includes(find))) }; };

const facts = (p) => `<dl class="facts">${[['Email', p.email], [p.app?.phone ? 'Phone' : 'Also gave', p.app?.phone ?? p.app?.contact], ['Country', p.app?.country], ['Age', p.app?.age]].filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
function reach(p) {
  const c = p.app?.phone ?? p.app?.contact ?? ''; const hi = encodeURIComponent(`Hi ${(p.name || '').split(' ')[0] || 'there'},\n\n`); const out = [`<a class="button" href="mailto:${encodeURIComponent(p.email).replace('%40', '@')}?subject=${encodeURIComponent(p.app ? 'Your Mastery application' : 'VANTOR')}&amp;body=${hi}">Email</a>`];
  const phone = c.replace(/[\s().-]/g, '');
  if (/^\+?\d{8,15}$/.test(phone)) out.push(`<a class="button quiet" href="tel:${phone}">Call</a>`, `<a class="button quiet" href="sms:${phone}">Text</a>`, ...(phone.startsWith('+') ? [`<a class="button quiet" href="https://wa.me/${phone.slice(1)}" target="_blank" rel="noopener">WhatsApp</a>`] : []));
  else if (/^@?(?=.*[a-z_])[\w.]{2,30}$/i.test(c)) out.push(`<a class="button quiet" href="https://www.instagram.com/${encodeURIComponent(c.replace('@', ''))}" target="_blank" rel="noopener">Instagram</a>`);
  return `<div class="row">${out.join('')}</div>`;
}

export async function peopleRoutes(env, url, form, user, { show, log, button, post, approve, decline }) {
  const path = url.pathname, S = env.settings;
  if (path === '/admin/people' && !post) {
    const people = await everyone(env); const { g, q, rows } = chosen(people, url);
    const chip = (key, label, n) => `<a class="chip" href="/admin/people${key ? `?show=${key}` : ''}"${g === key ? ' aria-current="true"' : ''}>${label} <b>${n}</b></a>`;
    const sets = ['Mastery', 'Courses', 'Other'].map((set) => { const inside = Object.entries(GROUPS).filter(([k, v]) => v[2] === set && (['new', 'strength', 'wealth', g].includes(k) || countOf(people, k))); return inside.length ? `<div class="chips"><span class="small">${set}</span>${inside.map(([k, v]) => chip(k, v[0], countOf(people, k))).join('')}</div>` : ''; }).join('');
    return show('People', `<h1>People</h1><div class="chips"><span class="small">All</span>${chip('', 'Everyone', people.length)}</div>${sets}
<form class="find" action="/admin/people">${g ? `<input type="hidden" name="show" value="${g}">` : ''}<label for="q">Find someone</label><div><input id="q" name="q" type="search" value="${esc(q)}" placeholder="Name, email, phone or country"><button class="quiet">Find</button></div></form>
<h2>${g ? GROUPS[g][0] : 'Everyone'}</h2><p>${g ? GROUPS[g][1] : 'Each person is listed once, even if they joined the waitlist and applied.'}</p>
${rows.length ? `<ul class="people">${rows.slice(0, 200).map(personRow).join('')}</ul>${rows.length > 200 ? `<p class="small">Showing the first 200 of ${rows.length}. Use the search to find someone.</p>` : ''}<p><a class="button quiet" href="/admin/people.csv${g || q ? `?${esc(new URLSearchParams({ ...(g && { show: g }), ...(q && { q }) }))}` : ''}">Download as a spreadsheet</a></p>` : `<p class="empty">${q ? 'Nobody matches that.' : 'Nobody here yet.'}</p>`}`);
  }
  if (path === '/admin/people.csv' && !post) {
    const { rows } = chosen(await everyone(env), url);
    const out = [['Name', 'Email', 'Phone', 'Country', 'Age', 'Groups', 'Latest activity', 'Came from', 'Wants help with', 'About them', 'Agreed to tips and offers'], ...rows.map((p) => [p.name, p.email, p.app?.phone ?? p.app?.contact, p.app?.country, p.app?.age, p.groups.map((g) => GROUPS[g][0]).join('; '), when(p.latest), p.from, p.app?.help, p.app?.about ?? [p.app?.goals, p.app?.experience, p.app?.availability].filter(Boolean).join(' / '), p.wait?.marketing && !p.wait.unsubscribed ? 'Yes' : 'No'])];
    await log(env, user, 'Downloaded a list of people');
    return new Response(`\ufeff${out.map((r) => r.map(cell).join(',')).join('\r\n')}`, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="vantor-people.csv"' } });
  }
  const m = path.match(/^\/admin\/people\/([0-9a-f]{64})(?:\/(move|approve|decline|note|delete))?$/); if (!m) return null;
  const id = m[1], file = `applications/${id}.json`, here = `/admin/people/${id}`;
  if (!post) {
    if (m[2]) return null;
    const p = (await everyone(env)).find((x) => x.id === id); if (!p) return null;
    const a = p.app, w = p.wait, pays = onSale(env, S, 'mastery'); const note = await one(`notes/${id}.json`); const sent = await emailsTo(env, id);
    const move = (to, label, quiet = true) => button(`${here}/move`, label, { to }, quiet);
    const yes = pays ? button(`${here}/approve`, a?.status === 'approved' ? 'Send a new payment link' : 'Accept and email a payment link', {}, a?.status === 'new') : a?.status === 'approved' ? '' : move('approved', 'Accept', a?.status === 'new');
    const no = env.mail ? button(`${here}/decline`, 'Not a fit, and email them') : move('declined', 'Not a fit');
    const next = !a || p.groups.includes('member') ? '' : `<section class="card"><h2>${{ new: 'New application', talking: "You're talking", approved: 'Accepted', declined: 'Not a fit', member: 'Was a member' }[a.status] ?? 'New application'}</h2><p>${{ new: pays ? "They can pay without waiting for you, but they haven't yet. A call or message could help." : 'Read it, get in touch, then choose what happens next.', talking: 'Decide when you are ready.', approved: pays ? "They haven't paid yet." : "Payments aren't switched on yet, so agree the next step with them yourself.", declined: 'You can change your mind at any time.', member: 'Their membership has ended.' }[a.status] ?? ''}</p><div class="row">${a.status === 'new' ? move('talking', "I've contacted them", false) : a.status === 'talking' ? '' : move('talking', 'Move to Talking')}${yes}${a.status === 'declined' ? '' : no}</div></section>`;
    return show(p.name || p.email, `<a class="back" href="/admin/people">&larr; People</a><h1 class="who">${esc(p.name || p.email)}</h1>${tags(p)}${facts(p)}${reach(p)}${p.groups.includes('left') ? '<p class="error">They unsubscribed. Only email them about something they asked for.</p>' : ''}${next}
${a ? `<h2>Their application</h2><section class="card answers"><h3>Wants help with</h3><p>${{ training: 'Training', business: 'Business', both: 'Training and business' }[a.help] ?? ''}</p>${[['About them', a.about], ['What they want to achieve', a.goals], ['Where they are now', a.experience], ["When they're free", a.availability]].filter(([, v]) => v).map(([h, v]) => `<h3>${h}</h3><p>${esc(v)}</p>`).join('')}<p class="small">Applied ${when(a.first_applied)}. Confirmed 18 or over.</p></section>` : ''}
${w ? `<h2>Waitlist</h2><section class="card"><p>${Object.entries(w.courses ?? {}).map(([c, j]) => `${PRODUCTS[c].name}, joined ${when(j.joined)}`).join('<br>')}</p><p class="small">${w.marketing ? 'Agreed to get tips and offers too.' : 'Only wants to hear when it opens.'}</p></section>` : ''}
${p.user ? `<h2>Account</h2><section class="card"><p>${p.user.bought ? `Bought ${p.user.bought.split(',').map((c) => PRODUCTS[c].name).join(' and ')}.` : 'No courses bought.'}</p><a class="button quiet" href="/admin/customers/${p.user.id}">Courses, payments and plan</a></section>` : ''}
<h2>Emails from the website</h2>${sent.length ? `<ul class="people">${sent.map((m) => emailRow(m)).join('')}</ul>` : '<p class="empty">None sent yet.</p>'}<p class="small">Emails you write yourself are in your Spacemail Sent folder.</p>
<h2>Your notes</h2><form method="post" action="${here}/note" class="card"><label for="note">Only people with admin access can see these</label><textarea id="note" name="note" rows="5" maxlength="5000">${esc(note?.body)}</textarea><button>Save notes</button></form>
<details class="danger"><summary>Delete this person</summary><p>This removes their application, waitlist sign-up, email list and your notes for good.${p.user ? ' Their account and payment records stay.' : ''}</p>${button(`${here}/delete`, 'Yes, delete them')}</details>`);
  }
  if (m[2] === 'delete') { for (const f of [file, `people/${id}.json`, `notes/${id}.json`]) await remove(f); await env.DB.prepare('DELETE FROM emails WHERE person = ?').bind(id).run(); await log(env, user, "Deleted someone's details"); return redirect('/admin/people'); }
  if (m[2] === 'note') {
    const email = (await one(file))?.email ?? (await one(`people/${id}.json`))?.email ?? (await everyone(env)).find((x) => x.id === id)?.email; if (!email) return null;
    const body = String(form.get('note') ?? '').replace(/\r\n/g, '\n').trim().slice(0, 5000); if (body) await update(`notes/${id}.json`, () => ({ email, body, updated: new Date().toISOString() })); else await remove(`notes/${id}.json`); return redirect(here);
  }
  const a = await one(file); if (!a) return null;
  if (a.status === 'member') throw new HttpError(400, 'They are already a member.');
  if (m[2] === 'approve') await approve(a, file); else if (m[2] === 'decline') await decline(a, file);
  else { const to = String(form.get('to')); if (!['talking', 'approved', 'declined'].includes(to)) throw new HttpError(400, 'Choose where to move them.'); await update(file, (x) => x && { ...x, status: to, link: undefined, link_expires: undefined }); }
  await log(env, user, `${{ approve: 'Accepted', decline: 'Declined' }[m[2]] ?? { talking: 'Started talking to', approved: 'Accepted', declined: 'Declined' }[form.get('to')]} a Mastery applicant`); return redirect(here);
}
