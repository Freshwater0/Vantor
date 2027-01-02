import { day, esc, newId, now, sha } from './core.js';
import { deliver } from '../smtp.js';

/** Sends one email in VANTOR's look. Throws if it isn't accepted, so callers can retry. */
export async function send(env, to, subject, lines, button, unsubscribe) {
  const text = [...lines, button && `${button.label}: ${button.url}`, unsubscribe && `Don't want these emails? Unsubscribe: ${unsubscribe}`].filter(Boolean).join('\n\n');
  const html = `<div style="background:#141210;color:#F1E9DC;font-family:Montserrat,Arial,sans-serif;font-size:16px;line-height:1.6;padding:32px">
<p style="font-family:Georgia,serif;font-size:24px;letter-spacing:6px;color:#E7D6BE;margin:0 0 24px">VANTOR</p>
${lines.map((l) => `<p>${esc(l)}</p>`).join('')}
${button ? `<p><a href="${esc(button.url)}" style="display:inline-block;background:#E7D6BE;color:#141210;padding:14px 26px;font-weight:600;text-decoration:none">${esc(button.label)}</a></p>` : ''}
${unsubscribe ? `<p style="font-size:13px;color:#bdb1a0">Don't want these emails? <a href="${esc(unsubscribe)}" style="color:#bdb1a0">Unsubscribe</a></p>` : ''}</div>`;
  try { await deliver({ from: env.EMAIL_FROM, to, subject, text, html, unsubscribe }); } catch (e) { await record(env, to, subject, 0); throw e; }
  await record(env, to, subject, 1);
}
/** Keeps a list for the admin. A problem here must never stop or repeat an email */
const record = (env, to, subject, ok) => env.DB.prepare('INSERT INTO emails (id, at, person, address, subject, ok) VALUES (?, ?, ?, ?, ?, ?)').bind(newId(), now(), sha(to), to, subject, ok).run().catch((e) => console.error(JSON.stringify({ at: 'email list', error: e?.message })));
export const emailsTo = async (env, person) => (await env.DB.prepare('SELECT at, subject, ok FROM emails WHERE person = ? ORDER BY at DESC LIMIT 50').bind(person).all()).results;
export const emailsSent = async (env) => (await env.DB.prepare('SELECT at, person, address, subject, ok FROM emails ORDER BY at DESC LIMIT 100').all()).results;
export const emailsFailed = async (env) => (await env.DB.prepare('SELECT count(*) AS n FROM emails WHERE ok = 0 AND at > ?').bind(now() - 7 * 86400).first()).n;
const time = (t) => new Date(t * 1000).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Melbourne' });
export const emailRow = (m, who = '') => `<li><div><strong>${esc(m.subject)}</strong>${who}<span class="small">${day(m.at)}, ${time(m.at)}</span><span class="tags"><span class="tag${m.ok ? '' : ' hot'}">${m.ok ? 'Sent' : "Didn't send"}</span></span></div></li>`;

/** Everyone with full admin access hears about it */
export const tellAdmin = async (env, subject, lines, button) => {
  for (const { email } of (await env.DB.prepare("SELECT email FROM staff WHERE role = 'owner'").all()).results) await send(env, email, subject, lines, button);
};
