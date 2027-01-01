// Stand-ins for Stripe and Resend, so tests never touch real money or real inboxes
import { createServer } from 'node:http';
import { createHmac, randomBytes } from 'node:crypto';
export const db = { sessions: {}, subs: {}, mail: [], failMail: false, portal: [] };
const id = (p) => `${p}_${randomBytes(8).toString('hex')}`;
export const stripeServer = createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  const p = Object.fromEntries(new URLSearchParams(body)); const url = new URL(req.url, 'http://x'); const path = url.pathname;
  const out = (o, s = 200) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (path === '/emails') { if (db.failMail) return out({}, 500); db.mail.push(JSON.parse(body)); return out({ id: 'm' }); }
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
