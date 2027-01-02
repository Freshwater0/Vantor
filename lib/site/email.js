import { esc } from './core.js';
import { deliver } from '../smtp.js';

/** Sends one email in VANTOR's look. Throws if it isn't accepted, so callers can retry. */
export async function send(env, to, subject, lines, button, unsubscribe) {
  const text = [...lines, button && `${button.label}: ${button.url}`, unsubscribe && `Don't want these emails? Unsubscribe: ${unsubscribe}`].filter(Boolean).join('\n\n');
  const html = `<div style="background:#141210;color:#F1E9DC;font-family:Montserrat,Arial,sans-serif;font-size:16px;line-height:1.6;padding:32px">
<p style="font-family:Georgia,serif;font-size:24px;letter-spacing:6px;color:#E7D6BE;margin:0 0 24px">VANTOR</p>
${lines.map((l) => `<p>${esc(l)}</p>`).join('')}
${button ? `<p><a href="${esc(button.url)}" style="display:inline-block;background:#E7D6BE;color:#141210;padding:14px 26px;font-weight:600;text-decoration:none">${esc(button.label)}</a></p>` : ''}
${unsubscribe ? `<p style="font-size:13px;color:#bdb1a0">Don't want these emails? <a href="${esc(unsubscribe)}" style="color:#bdb1a0">Unsubscribe</a></p>` : ''}</div>`;
  await deliver({ from: env.EMAIL_FROM, to, subject, text, html, unsubscribe });
}

/** Everyone with full admin access hears about it */
export const tellAdmin = async (env, subject, lines, button) => {
  for (const { email } of (await env.DB.prepare("SELECT email FROM staff WHERE role = 'owner'").all()).results) await send(env, email, subject, lines, button);
};
