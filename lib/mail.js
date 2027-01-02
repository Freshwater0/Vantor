// Emails sent after someone fills in a form. The form is already saved by then, so a failed email never loses anyone.
import { environment } from './site/env.js';
import { send as post } from './site/email.js';
let later = (p) => p;
/** The worker uses this to send in the background, so nobody waits on a slow mail server */
export const useLater = (f) => { later = f; };
export async function send(to, subject, lines, button, unsubscribe) {
  const env = environment(); if (!env.mail || !to) return;
  await later(post(env, to, subject, lines, button, unsubscribe).catch((e) => console.error(JSON.stringify({ at: 'email', step: e?.step, code: e?.code }))));
}
