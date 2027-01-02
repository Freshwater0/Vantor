import { REFUNDS, TERMS } from '../policies.js';
// What people see before they pay
const LIFETIME = "You pay once and keep lifetime access to everything in this course on the day you buy it.\n\nNew courses and extra content I make later aren't included, and may be sold separately.";
// Everything Anton can change himself without touching code
export const DEFAULTS = { amount_strength: '20000', amount_wealth: '25000', amount_mastery: '100000', sale_strength: '', sale_wealth: '', sale_mastery: '', access_strength: LIFETIME, access_wealth: LIFETIME, access_mastery: '', terms: TERMS, refunds: REFUNDS, support_email: 'contact@vantormastery.com', booking_url: '', contact_url: '', onboarding: '' };
export async function settingsOf(env) {
  const s = { ...DEFAULTS };
  if (env.DB) for (const r of (await env.DB.prepare('SELECT key, value FROM settings').all()).results) if (r.key in s) s[r.key] = r.value;
  s.ready = Object.fromEntries(env.DB ? (await env.DB.prepare('SELECT product, COUNT(*) AS n FROM lessons WHERE published = 1 GROUP BY product').all()).results.map((r) => [r.product, r.n]) : []);
  return s;
}
export const money = (cents) => `$${(Number(cents) / 100).toLocaleString('en-AU', { minimumFractionDigits: cents % 100 ? 2 : 0 })} AUD`;
export const priceOf = (s, product) => money(s[`amount_${product}`]) + (product === 'mastery' ? ' a month' : '');
export const finished = (t) => t.trim().length > 80 && !/\[[^\]]*\]/.test(t); // no blanks left in square brackets

/** What still has to happen before a product can be sold. Empty means it can go on sale. */
export function missing(env, s, product) {
  const out = [];
  if (!env.STRIPE_SECRET_KEY || !env.STRIPE_WEBHOOK_SECRET) out.push('Connect Stripe');
  if (!env.mail) out.push('Connect the email inbox');
  if (!env.open) out.push('Turn on customer logins');
  if (!finished(s.terms)) out.push('Finish the terms, with no blanks left in [square brackets]');
  if (!finished(s.refunds)) out.push('Finish the refund policy, with no blanks left in [square brackets]');
  if (!s.support_email) out.push('Add a contact email');
  if (!s[`access_${product}`]) out.push('Say what they get and for how long');
  for (const k of product === 'mastery' ? ['strength', 'wealth'] : [product]) if (!s.ready?.[k]) out.push(`Add the ${k === 'strength' ? 'Strength' : 'Wealth'} lessons and show them to members`); // nobody pays for an empty course
  return out;
}
export const onSale = (env, s, product) => s[`sale_${product}`] === '1' && !missing(env, s, product).length;
export const testMode = (env) => /^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY ?? '');
