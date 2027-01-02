import { day, esc, newId, now, sha } from './core.js';
import { deliver } from '../smtp.js';

const INK = '#2b2620', SOFT = '#6f6457', DARK = '#141210', SANS = "Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif", SERIF = "'Bodoni Moda',Didot,'Bodoni MT','Times New Roman',serif";
/**
 * The email itself, as plain text and as a designed page. Lines are paragraphs. { title } is the headline and { steps: [...] } a numbered list.
 * End the lines with 'Anton' to add his photo and sign-off. Emails about logins and payments go without it.
 */
export function compose(site, lines, button, unsubscribe) {
  const signed = lines.at(-1) === 'Anton'; const body = signed ? lines.slice(0, -1) : lines; const last = body.at(-1); const ps = typeof last === 'string' && last.startsWith('PS: ') ? last.slice(4) : ''; const main = ps ? body.slice(0, -1) : body;
  const text = [...main.map((l) => (l.title ?? (l.steps ? l.steps.map((t, i) => `${i + 1}. ${t}`).join('\n') : l))), button && `${button.label}: ${button.url}`, ps, signed && 'Anton Boonaragorn\nFounder, VANTOR', unsubscribe && `Don't want these emails? Unsubscribe: ${unsubscribe}`].filter(Boolean).join('\n\n');
  const p = (t) => `<p style="margin:0 0 18px">${esc(t)}</p>`;
  const steps = (list) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px">${list.map((t, i) => `<tr><td width="40" valign="top" style="padding:12px 0;border-top:1px solid #e0d5c3;font:400 24px/26px ${SERIF};color:#8a6a3f">${i + 1}</td><td valign="top" style="padding:12px 0;border-top:1px solid #e0d5c3;font:400 16px/26px ${SANS};color:${INK}">${esc(t)}</td></tr>`).join('')}</table>`;
  const hint = main.filter((l) => typeof l === 'string' && !/^Hi\b/.test(l))[0] ?? '';
  const html = `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>VANTOR</title></head>
<body style="margin:0;padding:0;background:#efe7da"><div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(hint)}${'&#8199;&#847; '.repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#efe7da" style="background:#efe7da"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td align="center" bgcolor="${DARK}" style="background:${DARK};padding:30px 24px"><a href="${esc(site)}" style="text-decoration:none;color:#E7D6BE;font:400 28px/40px ${SERIF};letter-spacing:7px"><img src="${esc(site)}/img/email-logo-2.png" width="200" height="107" alt="VANTOR" style="display:block;border:0;margin:0 auto"></a></td></tr>
<tr><td bgcolor="#fffdf9" style="background:#fffdf9;padding:36px 30px 32px;font:400 16px/26px ${SANS};color:${INK}">
${main.map((l) => (l.title ? `<h1 style="margin:0 0 24px;font:400 32px/38px ${SERIF};color:${INK}">${esc(l.title)}</h1>` : l.steps ? steps(l.steps) : p(l))).join('')}
${button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 26px"><tr><td bgcolor="${DARK}" style="background:${DARK}"><a href="${esc(button.url)}" style="display:inline-block;padding:15px 28px;font:600 15px/20px ${SANS};color:#F1E9DC;text-decoration:none">${esc(button.label)}</a></td></tr></table>` : ''}${ps ? p(ps) : ''}
${signed ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:28px"><tr><td valign="middle" style="padding-right:16px"><img src="${esc(site)}/img/email-anton-2.jpg" width="64" height="64" alt="" style="display:block;border:0;border-radius:32px"></td><td valign="middle" style="font:400 14px/21px ${SANS};color:${SOFT}"><span style="font:400 23px/28px ${SERIF};color:${INK}">Anton Boonaragorn</span><br>Founder, VANTOR</td></tr></table>` : ''}
</td></tr>
<tr><td align="center" style="padding:24px 24px 8px;font:400 13px/21px ${SANS};color:${SOFT}"><a href="${esc(site)}" style="color:${SOFT}">${esc(new URL(site).host)}</a> &nbsp;|&nbsp; <a href="https://www.instagram.com/anton_boona" style="color:${SOFT}">Instagram</a>${unsubscribe ? `<br>You're getting this because you joined the waitlist. <a href="${esc(unsubscribe)}" style="color:${SOFT}">Unsubscribe</a>` : ''}</td></tr>
</table></td></tr></table></body></html>`;
  return { text, html };
}
/** Sends one email in VANTOR's look. Throws if it isn't accepted, so callers can retry. */
export async function send(env, to, subject, lines, button, unsubscribe) {
  const { text, html } = compose(env.SITE_URL, lines, button, unsubscribe);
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
