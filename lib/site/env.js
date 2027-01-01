import { DB } from './db.js';
let db;
/** Settings come from Vercel. Without a database the member side stays closed. */
export function environment() {
  const e = process.env; const url = e.DATABASE_URL || e.POSTGRES_URL;
  return { ...Object.fromEntries(['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'PORTAL_CONFIG', 'RESEND_API_KEY', 'ADMIN_EMAILS', 'EDITOR_EMAILS', 'STRIPE_URL', 'RESEND_URL'].map((k) => [k, e[k]])), EMAIL_FROM: e.MAIL_FROM, SITE_URL: e.SITE_URL || 'https://vantor-anton.vercel.app', DB: url ? (db ??= new DB(url)) : null };
}
