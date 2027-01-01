// Wealth and Mastery are for adults. We ask for a date of birth, work out the answer, and keep only when they passed. Never the date.
import { cookie, now, page, redirect, safeNext, setCookie } from './core.js';
const BLOCK = '__Host-age';
const box = (n, label, size, auto) => `<label>${label}<input name="${n}" inputmode="numeric" maxlength="${size}" pattern="[0-9]*" autocomplete="${auto}" required></label>`;
export const dobBoxes = `<fieldset class="dob"><legend>Your date of birth</legend>${box('bday_d', 'Day', 2, 'bday-day')}${box('bday_m', 'Month', 2, 'bday-month')}${box('bday_y', 'Year', 4, 'bday-year')}</fieldset><p class="small">This is for adults 18 and over. I check your age and don't keep your date of birth.</p>`;
export const blocked = (request, user) => Boolean(user?.adult_blocked) || cookie(request, BLOCK) === 'no';
export const blockCookie = () => setCookie(BLOCK, 'no', 30 * 86400);
/** 'yes', 'no', or 'unclear' if it isn't a real date */
export function ageFrom(form, today = new Date(Date.now() + 10 * 3600e3)) {
  const [d, m, y] = ['bday_d', 'bday_m', 'bday_y'].map((k) => (/^\d{1,4}$/.test(String(form.get(k) ?? '').trim()) ? Number(form.get(k)) : NaN));
  const b = new Date(Date.UTC(y, m - 1, d));
  if (!(y > 1900) || b.getUTCFullYear() !== y || b.getUTCMonth() !== m - 1 || b.getUTCDate() !== d || b > today) return 'unclear';
  return Date.UTC(y + 18, m - 1, d) <= today.getTime() ? 'yes' : 'no';
}
export const notAllowed = (user) => page('Adults only', '<h1>This one is for adults</h1><p>Wealth and Mastery are only for people aged 18 and over. Strength is still open to you.</p><p>If you typed the wrong date, get in touch and I\'ll fix it.</p><a class="button" href="/strength">See Strength</a>', { user, status: 403, photo: 'strength' });
export const needsAge = (user) => !user?.adult_at;
export async function adultRoutes(env, request, url, form, user) {
  if (url.pathname !== '/adult') return null;
  if (!user) return redirect('/login');
  const next = safeNext(request.method === 'POST' ? form.get('next') : url.searchParams.get('next')) || '/account';
  if (!needsAge(user)) return redirect(next);
  if (blocked(request, user)) return notAllowed(user);
  const ask = (error = '') => page('Confirm your age', `<h1>Confirm your age</h1>${error && `<p class="error" role="alert">${error}</p>`}<form method="post" action="/adult" class="card"><input type="hidden" name="next" value="${next}">${dobBoxes}<button>Continue</button></form>`, { user, photo: 'wealth', back: '/account', status: error ? 400 : 200 });
  if (request.method !== 'POST') return ask();
  const age = ageFrom(form); if (age === 'unclear') return ask('Enter a real date, like 7 3 1995.');
  await env.DB.prepare(`UPDATE users SET ${age === 'yes' ? 'adult_at' : 'adult_blocked'} = ? WHERE id = ?`).bind(now(), user.id).run();
  return age === 'yes' ? redirect(next) : new Response((await notAllowed(user)).body, { status: 403, headers: { 'content-type': 'text/html; charset=utf-8', 'set-cookie': blockCookie() } });
}
