import { DB } from './db.js';
let d1;
export const useDatabase = (b) => { d1 = b; };
/** Settings come from Cloudflare. Until email and an admin are set, the member side stays closed: nobody could log in anyway. */
export function environment() {
  const e = process.env; const on = d1 && e.RESEND_API_KEY && e.MAIL_FROM && e.ADMIN_EMAILS;
  return { ...Object.fromEntries(['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'PORTAL_CONFIG', 'RESEND_API_KEY', 'ADMIN_EMAILS', 'EDITOR_EMAILS', 'STRIPE_URL', 'RESEND_URL'].map((k) => [k, e[k]])), EMAIL_FROM: e.MAIL_FROM, SITE_URL: e.SITE_URL || 'https://vantormastery.com', DB: on ? new DB(d1) : null };
}
