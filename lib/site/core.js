import { createHash, randomBytes } from 'node:crypto';

export const now = () => Math.floor(Date.now() / 1000);
export const newId = () => crypto.randomUUID();
export const newToken = () => randomBytes(32).toString('base64url');
export const sha = (s) => createHash('sha256').update(s).digest('hex');
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const cleanEmail = (s) => {
  const e = String(s ?? '').trim().toLowerCase();
  return e.length <= 254 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(e) ? e : null;
};

export const PRODUCTS = {
  strength: { name: 'Strength', about: 'Fitness and Muay Thai', gets: ['My full gym routines', 'How I train Muay Thai, and how to start', 'The coaches and fight gyms I rate', 'My tips and tricks'] },
  wealth: { name: 'Wealth', about: 'Business education (18+)', adult: true, gets: ['What I did, step by step', 'What I still do today', 'My money habits', "What I'd do differently", 'Your own plan'] },
  mastery: { name: 'Mastery', about: 'Private mentorship', adult: true, gets: ['Private 1:1 coaching with me', 'A way to contact me directly', 'Everything in Strength', 'Everything in Wealth'] },
};

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/** Counts attempts per key and throws once there are too many. */
export async function limit(env, key, max, seconds) {
  const t = now();
  const row = await env.DB.prepare(
    `INSERT INTO attempts (key, count, resets_at) VALUES (?1, 1, ?2)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN attempts.resets_at <= ?3 THEN 1 ELSE attempts.count + 1 END,
       resets_at = CASE WHEN attempts.resets_at <= ?3 THEN ?2 ELSE attempts.resets_at END
     RETURNING count`).bind(sha(key), t + seconds, t).first();
  if (row.count > max) throw new HttpError(429, 'Too many tries. Please wait a few minutes and try again.');
}

export function cookie(request, name) {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}
export const setCookie = (name, value, seconds) => `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;

/** Only ever send people back to our own pages after they log in. */
export const safeNext = (s) => (/^\/(buy|course|lesson)\/[a-z0-9-]+$|^\/admin$/.test(s ?? '') ? s : '');

export function redirect(to, cookies = []) {
  const h = new Headers({ location: to });
  for (const c of cookies) h.append('set-cookie', c);
  return new Response(null, { status: 303, headers: h });
}

export function page(title, body, { user = null, admin = false, status = 200, cookies = [], photo = '', back = '', script = '', nav: own = '' } = {}) {
  if (back) body = `<a class="back" href="${esc(back)}">&larr; Back</a>${body}`;
  const nav = own ? own : user?.staff ? '<a href="/admin">Admin</a>' : user
    ? `<a href="/account">My courses</a>${admin ? '<a href="/admin">Admin</a>' : ''}<form method="post" action="/logout"><button class="link">Log out</button></form>`
    : '<a href="/login">Log in</a>';
  const h = new Headers({ 'content-type': 'text/html; charset=utf-8' });
  for (const c of cookies) h.append('set-cookie', c);
  return new Response(`<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)} | VANTOR</title><link rel="icon" href="/img/favicon.svg">
<link rel="stylesheet" href="/app.css"></head><body>
<header><a href="/" class="logo"><img src="/img/wordmark.svg" alt="VANTOR home"></a><nav aria-label="Account">${nav}</nav></header>
${photo ? `<main class="split"><div class="side"><img src="/img/${photo}.webp?v=2" alt=""></div><div class="pane">${body}</div></main>` : `<main>${body}</main>`}<footer><a href="/terms">Terms</a><a href="/refunds">Refunds</a><a href="/privacy">Privacy</a></footer>${script ? `<script src="/${script}.js" defer></script>` : ''}</body></html>`, { status, headers: h });
}

export const ipOf = (request) => (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'local';
export const day = (t) => new Date(t * 1000).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Australia/Melbourne' });
/** Anton's own text, shown safely. Lines starting with # become headings. */
export const prose = (t) => String(t).trim().split(/\n\s*\n/).map((p) => (p.startsWith('# ') ? `<h2>${esc(p.slice(2))}</h2>` : `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)).join('');
