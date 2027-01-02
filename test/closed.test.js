// Before customer logins are on: the admin works, and everything for customers stays shut
import test from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto'; import { start } from './server.mjs';
const SITE = 'http://127.0.0.1:8811'; const s = await start(8811, { SITE_URL: SITE, MAIL_FROM: 'VANTOR <hi@example.com>', SMTP_HOST: '127.0.0.1', SMTP_PORT: '8813', SMTP_TLS: 'off', SMTP_USER: 'hi@example.com', ACCOUNTS: 'off' }); test.after(() => s.close()); let jar = '';
const go = async (path, form) => { const r = await fetch(SITE + path, { redirect: 'manual', method: form ? 'POST' : 'GET', body: form && (typeof form === 'string' ? form : new URLSearchParams(form)), headers: { cookie: jar, ...(form && { origin: SITE }), ...(typeof form === 'string' && { 'content-type': 'application/json' }) } }); const c = r.headers.getSetCookie()[0]; if (c) jar = c.split(';')[0]; return { status: r.status, to: r.headers.get('location'), text: await r.text() }; };
test('customer pages are shut', async () => { for (const p of ['/login', '/signup', '/account', '/buy/strength', '/course/strength', '/sample/' + 'a'.repeat(36)]) assert.equal((await go(p)).status, 503, p); assert.equal((await go('/terms')).status, 200); assert.equal(JSON.parse((await go('/offers')).text).accounts, false); });
test('the admin opens, shows applications and every page loads', async () => {
  await s.sql('INSERT INTO invites (hash, role, expires_at) VALUES (?, ?, ?)', [createHash('sha256').update('tok').digest('hex'), 'owner', 4e9]);
  const password = (await go('/admin/invite?t=tok')).text.match(/value="([a-z2-9-]{23})"/)[1]; assert.equal((await go('/admin/invite', { t: 'tok', name: 'K', email: 'k@example.com', password })).to, '/admin');
  assert.match((await go('/admin')).text, /Nobody yet/); for (const p of ['/admin/people', '/admin/lessons', '/admin/settings', '/admin/more', '/admin/numbers', '/admin/access', '/admin/email', '/admin/launch', '/admin/customers/give', '/admin/history', '/admin/backup', '/admin/people.csv']) assert.equal((await go(p)).status, 200, p);
  assert.equal((await go('/api/apply', JSON.stringify({ took: 5000, name: 'Jo', email: 'jo@example.com', contact: '0400 000 000', goals: 'g', experience: 'e', availability: 'a', help: 'both', adult: true, consent: true }))).status, 200);
  assert.match((await go('/admin')).text, /1 new application to read/); const id = (await go('/admin/people?show=new')).text.match(/people\/([0-9a-f]{64})/)[1]; const p = (await go(`/admin/people/${id}`)).text; assert.match(p, /tel:0400000000/); assert.doesNotMatch(p, /email them|payment link/);
  for (const [to, g] of [['talking', 'talking'], ['approved', 'accepted'], ['declined', 'declined']]) { assert.equal((await go(`/admin/people/${id}/move`, { to })).status, 303); assert.match((await go(`/admin/people?show=${g}`)).text, new RegExp(id)); }
  assert.equal((await go('/admin/nothing')).status, 404); assert.equal((await go(`/admin/people/${id}/approve`, {})).status, 400);
});
test('a wrong inbox password is explained, and customer pages still stay shut', async () => {
  const { mailServer } = await import('./fakes.mjs'); await new Promise((r) => mailServer.listen(8823, '127.0.0.1', r)); const S = 'http://127.0.0.1:8821';
  const two = await start(8821, { SITE_URL: S, MAIL_FROM: 'VANTOR <hi@example.com>', SMTP_HOST: '127.0.0.1', SMTP_PORT: '8823', SMTP_TLS: 'off', SMTP_USER: 'hi@example.com', SMTP_PASSWORD: 'wrong', ACCOUNTS: 'off' });
  try {
    await two.sql('INSERT INTO invites (hash, role, expires_at) VALUES (?, ?, ?)', [createHash('sha256').update('tok').digest('hex'), 'owner', 4e9]); let c = '';
    const g = async (p, f) => { const r = await fetch(S + p, { redirect: 'manual', method: f ? 'POST' : 'GET', body: f && new URLSearchParams(f), headers: { cookie: c, ...(f && { origin: S }) } }); c = r.headers.getSetCookie()[0]?.split(';')[0] ?? c; return { status: r.status, text: await r.text() }; };
    const password = (await g('/admin/invite?t=tok')).text.match(/value="([a-z2-9-]{23})"/)[1]; await g('/admin/invite', { t: 'tok', name: 'K', email: 'k@example.com', password });
    assert.match((await g('/admin/email', {})).text, /accept the password/); assert.equal((await g('/login')).status, 503); assert.equal((await g('/signup')).status, 503);
  } finally { await two.close(); mailServer.close(); }
});
