// Sends one email through the VANTOR inbox (Spacemail), the same way a mail app does
import { randomUUID } from 'node:crypto';
let open = null;
/** The worker hands over Cloudflare's connect() here, so this file also loads in plain tests */
export const useConnect = (connect) => { open = connect; };
export class MailError extends Error { constructor(code, step) { super(`Email stopped at ${step} (${code})`); this.code = code; this.step = step; } }

const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
const wrap = (s) => b64(s).replace(/.{76}/g, '$&\r\n');
const clean = (s) => String(s).replace(/[\r\n]+/g, ' ').trim();
const word = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : Array.from(s).reduce((out, c) => { if (Buffer.byteLength(out.at(-1) + c) > 42) out.push(''); out[out.length - 1] += c; return out; }, ['']).map((p) => `=?UTF-8?B?${b64(p)}?=`).join('\r\n '));

export function message({ from, to, subject, text, html, unsubscribe }) {
  const edge = `v${randomUUID().replaceAll('-', '')}`; const site = from.match(/@([\w.-]+)/)[1];
  const part = (type, body) => `--${edge}\r\nContent-Type: text/${type}; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(body)}\r\n`;
  return [`From: ${clean(from)}`, `To: ${clean(to)}`, `Subject: ${word(clean(subject))}`, `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`, `Message-ID: <${randomUUID()}@${site}>`, 'MIME-Version: 1.0', ...(unsubscribe ? [`List-Unsubscribe: <${clean(unsubscribe)}>`] : []), `Content-Type: multipart/alternative; boundary="${edge}"`, '', part('plain', text) + part('html', html) + `--${edge}--`].join('\r\n');
}
const talk = async (socket, mail, { user, password }) => {
  const reader = socket.readable.getReader(), writer = socket.writable.getWriter(); const decode = new TextDecoder(), encode = new TextEncoder(); let rest = '';
  const answer = async (step, want) => {
    for (;;) {
      const done = rest.match(/^(?:\d{3}-.*\r?\n)*(\d{3})(?: .*)?\r?\n/); // a reply can run over several lines
      if (done) { rest = rest.slice(done[0].length); if (!done[1].startsWith(want)) throw new MailError(Number(done[1]), step); return; }
      const { value, done: over } = await reader.read(); if (over) throw new MailError(0, step); rest += decode.decode(value, { stream: true });
    }
  };
  const say = async (line, step, want) => { await writer.write(encode.encode(`${line}\r\n`)); await answer(step, want); };
  await answer('hello', '2'); await say('EHLO vantormastery.com', 'hello', '2');
  await say(`AUTH PLAIN ${b64(`\0${user}\0${password}`)}`, 'login', '2');
  await say(`MAIL FROM:<${mail.from.match(/<([^>]+)>/)?.[1] ?? mail.from}>`, 'from', '2'); await say(`RCPT TO:<${clean(mail.to)}>`, 'to', '2');
  await say('DATA', 'data', '3'); await say(`${message(mail)}\r\n.`, 'message', '2');
  await writer.write(encode.encode('QUIT\r\n')).catch(() => {});
};
/** Throws a MailError if the email isn't accepted, so callers can say so or try again */
export async function deliver(mail, e = process.env) {
  if (!open || !e.SMTP_PASSWORD) throw new MailError(0, 'setup');
  if (!/^[^\s@<>"',;:()]+@[^\s@<>"',;:()]+$/.test(mail.to)) throw new MailError(0, 'to');
  const socket = open({ hostname: e.SMTP_HOST, port: Number(e.SMTP_PORT || 465) }, { secureTransport: e.SMTP_TLS === 'off' ? 'off' : 'on' }); let timer;
  socket.closed?.catch(() => {});
  try { await Promise.race([talk(socket, mail, { user: e.SMTP_USER, password: e.SMTP_PASSWORD }), new Promise((_, no) => { timer = setTimeout(() => no(new MailError(0, 'time')), 12000); })]); }
  catch (err) { throw err instanceof MailError ? err : new MailError(0, 'connection'); } finally { clearTimeout(timer); Promise.resolve(socket.close()).catch(() => {}); }
}
