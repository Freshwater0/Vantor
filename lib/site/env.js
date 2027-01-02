import { DB } from './db.js';
let d1;
export const useDatabase = (b) => { d1 = b; };
/** Settings come from Cloudflare. `open` means customers can make accounts, which needs email. The admin works without it. */
export function environment() {
  const e = process.env;
  return { ...Object.fromEntries(['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'PORTAL_CONFIG', 'RESEND_API_KEY', 'STRIPE_URL', 'RESEND_URL'].map((k) => [k, e[k]])), EMAIL_FROM: e.MAIL_FROM, SITE_URL: e.SITE_URL || 'https://vantormastery.com', DB: new DB(d1), open: Boolean(e.RESEND_API_KEY && e.MAIL_FROM) };
}
