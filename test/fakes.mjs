// Stand-ins for Stripe and the mail server, so tests never touch real money or real inboxes
import { createServer } from 'node:http'; import { createServer as tcp } from 'node:net';
import { createHmac, randomBytes } from 'node:crypto';
export const db = { sessions: {}, subs: {}, mail: [], failMail: false, portal: [] };
const id = (p) => `${p}_${randomBytes(8).toString('hex')}`;
export const stripeServer = createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  const p = Object.fromEntries(new URLSearchParams(body)); const url = new URL(req.url, 'http://x'); const path = url.pathname;
  const out = (o, s = 200) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.headers.authorization !== 'Bearer sk_test_fake') return out({ error: { message: 'bad key' } }, 401);
  if (path === '/v1/checkout/sessions') {
    const s = { id: id('cs_test'), mode: p.mode, status: 'open', payment_status: 'unpaid', params: p, customer: p.customer ?? null, customer_email: p.customer_email ?? null,
      metadata: Object.fromEntries(Object.entries(p).filter(([k]) => k.startsWith('metadata[')).map(([k, v]) => [k.slice(9, -1), v])) };
    s.url = `https://checkout.stripe.com/c/${s.id}`; db.sessions[s.id] = s; return out(s);
  }
  let m;
  if ((m = path.match(/^\/v1\/checkout\/sessions\/(.+)$/))) return db.sessions[m[1]] ? out(db.sessions[m[1]]) : out({ error: { message: 'No such session' } }, 404);
  if ((m = path.match(/^\/v1\/subscriptions\/(.+)$/))) return db.subs[m[1]] ? out(db.subs[m[1]]) : out({ error: { message: 'No such sub' } }, 404);
  if (path === '/v1/billing_portal/sessions') { db.portal.push(p); return out({ url: 'https://billing.stripe.com/p/x' }); }
  out({ error: { message: `unexpected ${path}` } }, 404);
});
/** Pretends the customer paid */
export function pay(sid, email) {
  const s = db.sessions[sid];
  Object.assign(s, { status: 'complete', payment_status: 'paid', customer: s.customer ?? id('cus'), customer_details: { email: email ?? s.customer_email, name: 'Test Buyer' } });
  if (s.mode === 'subscription') { s.subscription = id('sub'); db.subs[s.subscription] = { id: s.subscription, customer: s.customer, status: 'active', cancel_at_period_end: false, items: { data: [{ current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400 }] } }; }
  else { s.payment_intent = id('pi'); s.amount_total = Number(s.params['line_items[0][price_data][unit_amount]']); }
  return s;
}
export function signed(type, object, { secret = 'whsec_test', t = Math.floor(Date.now() / 1000), eventId = id('evt') } = {}) {
  const body = JSON.stringify({ id: eventId, type, data: { object } });
  return { body, headers: { 'stripe-signature': `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}` } };
}

/** A small mail server. It reads the email back apart, so tests see what a person would */
export const mailServer = tcp((c) => {
  let buf = '', to = '', data = false; const say = (l) => c.write(`${l}\r\n`); say('220 ready'); c.on('error', () => {});
  const keep = (raw) => { const [head, ...rest] = raw.split('\r\n\r\n'); const h = Object.fromEntries(head.replace(/\r\n /g, '').split('\r\n').map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 2)])); const body = rest.join('\r\n\r\n'); const part = (t) => Buffer.from(body.match(new RegExp(`text/${t};[^]*?\\r\\n\\r\\n([^]*?)\\r\\n--`))[1], 'base64').toString();
    db.mail.push({ from: h.From, to: [to], header_to: h.To, subject: h.Subject.replace(/=\?UTF-8\?B\?(.*?)\?=/g, (_, b) => Buffer.from(b, 'base64').toString()), text: part('plain'), html: part('html'), headers: h }); };
  c.on('data', (d) => { buf += d; for (;;) {
    if (data) { const end = buf.indexOf('\r\n.\r\n'); if (end < 0) return; keep(buf.slice(0, end)); buf = buf.slice(end + 5); data = false; say('250 kept'); continue; }
    const i = buf.indexOf('\r\n'); if (i < 0) return; const l = buf.slice(0, i); buf = buf.slice(i + 2);
    if (l.startsWith('EHLO')) c.write('250-hi\r\n250-SIZE 1000\r\n250 AUTH PLAIN\r\n'); else if (l.startsWith('AUTH')) say(Buffer.from(l.split(' ')[2], 'base64').toString() === '\0hi@example.com\0inbox pass' ? '235 ok' : '535 no');
    else if (l.startsWith('MAIL')) say(db.failMail ? '451 later' : '250 ok'); else if (l.startsWith('RCPT')) { to = l.match(/<(.+)>/)[1]; say('250 ok'); } else if (l === 'DATA') { data = true; say('354 go'); } else if (l === 'QUIT') { say('221 bye'); c.end(); } else say('500 what');
  } });
});
