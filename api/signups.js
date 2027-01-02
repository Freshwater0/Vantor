// Anton's private download. Works only after ADMIN_PASSWORD (16+ characters) is set in Cloudflare.
import { createHash, timingSafeEqual } from 'node:crypto';
import { readAll } from '../lib/store.js';
import { readCounts } from '../lib/count.js';
import { tooMany } from '../lib/form.js';

const hash = (v) => createHash('sha256').update(v).digest();
const cell = (v) => { let s = String(v ?? ''); if (/^[\s]*[=+\-@]/.test(s)) s = `'${s}`; return `"${s.replaceAll('"', '""')}"`; };
const say = (status, body, headers = {}) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...headers } });

export async function GET(request) {
  const password = process.env.ADMIN_PASSWORD ?? '';
  if (password.length < 16) return say(503, 'This page is not switched on yet. Add ADMIN_PASSWORD in Cloudflare (16 or more characters).');
  const given = Buffer.from((request.headers.get('authorization') ?? '').replace(/^Basic /, ''), 'base64').toString().split(':').slice(1).join(':');
  if (!given || !timingSafeEqual(hash(given), hash(password))) {
    if (given && tooMany(request, 10, 15)) return say(429, 'Too many tries. Wait 15 minutes.');
    return say(401, 'Password needed.', { 'www-authenticate': 'Basic realm="VANTOR sign-ups", charset="UTF-8"' });
  }
  const want = new URL(request.url).searchParams.get('list'); const apps = want === 'mastery', visits = want === 'visits'; const src = (s) => [s?.utm_source, s?.utm_medium, s?.utm_campaign];
  const rows = visits ? [['day', 'what', 'page', 'from', 'times'], ...(await readCounts('2000-01-01')).map((c) => [c.day, c.what, c.page, c.source, c.n])] : apps
    ? [['applied', 'name', 'email', 'other contact', 'help with', 'goals', 'experience', 'availability', '18+ confirmed', 'source', 'medium', 'campaign', 'asked to be deleted'], ...(await readAll('applications/')).sort((a, b) => (a.first_applied < b.first_applied ? 1 : -1)).map((a) => [a.first_applied, a.name, a.email, a.contact, a.help, a.goals, a.experience, a.availability, a.adult_confirmed, ...src(a.source), a.erase_requested])]
    : [['joined', 'name', 'email', 'strength', 'wealth', '18+ confirmed', 'tips and offers agreed', 'source', 'medium', 'campaign', 'unsubscribed', 'asked to be deleted'], ...(await readAll('people/')).sort((a, b) => (a.first_joined < b.first_joined ? 1 : -1)).map((p) => [p.first_joined, p.name, p.email, p.courses.strength ? 'yes' : '', p.courses.wealth ? 'yes' : '', p.courses.wealth?.adult_confirmed, p.marketing?.agreed, ...src((p.courses.strength ?? p.courses.wealth)?.source), p.unsubscribed, p.erase_requested])];
  return new Response('\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n'), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="vantor-${visits ? 'visits' : apps ? 'mastery-applications' : 'waitlist'}.csv"`, 'cache-control': 'no-store' } });
}
