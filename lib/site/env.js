import { DB } from './db.js';
let d1;
export const useDatabase = (b) => { d1 = b; };
/** Settings come from Cloudflare. `mail` means emails can go out. `open` means customers can make accounts, which also needs ACCOUNTS=on. The admin works without either. */
export function environment() {
  const e = process.env;
  return { ...Object.fromEntries(['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'PORTAL_CONFIG', 'STRIPE_URL'].map((k) => [k, e[k]])), EMAIL_FROM: e.MAIL_FROM, SITE_URL: e.SITE_URL || 'https://vantormastery.com', DB: new DB(d1), mail: Boolean(e.SMTP_PASSWORD && e.MAIL_FROM), open: Boolean(e.SMTP_PASSWORD && e.MAIL_FROM && e.ACCOUNTS === 'on') };
}
