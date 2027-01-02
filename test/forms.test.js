import test from 'node:test'; import assert from 'node:assert/strict';
import { useStore } from '../lib/store.js';
import { POST as join } from '../api/waitlist.js'; import { POST as apply } from '../api/apply.js'; import { POST as leave } from '../api/unsubscribe.js';
const db = new Map(); let v = 0, down = false, ip = 0;
useStore({ read: async (p) => { if (down) throw new Error('down'); await 0; return db.has(p) ? structuredClone(db.get(p)) : null; }, write: async (p, data, etag) => { await 0; if ((db.get(p)?.etag) !== etag) throw new Error('changed'); db.set(p, { data: structuredClone(data), etag: String(++v) }); }, every: async (x) => [...db].filter(([k]) => k.startsWith(x)).map(([, r]) => structuredClone(r)) });
const call = async (fn, body, h = {}) => { const r = await fn(new Request('https://v.test/api', { method: 'POST', headers: { origin: 'https://v.test', host: 'v.test', 'content-type': 'application/json', 'x-forwarded-for': h.ip ?? String(++ip), ...h }, body: JSON.stringify({ took: 5000, ...body }) })); return [r.status, await r.json()]; };
const people = () => [...db].filter(([k]) => k.startsWith('people/')).map(([, r]) => r.data);
const app = { name: 'Test', email: 'a@b.com', phone: '+61 400 000 000', country: 'Australia', age: '27', about: 'g', help: 'both', consent: true };

test('joining saves the right course, source and consent', async () => {
  assert.equal((await call(join, { email: ' Me@Example.com ', course: 'strength', source: { utm_source: 'tiktok', utm_content: 'reel-1', junk: 'x' } }))[0], 200);
  const [p] = people(); assert.equal(p.email, 'me@example.com'); assert.deepEqual(Object.keys(p.courses), ['strength']); assert.deepEqual(p.courses.strength.source, { utm_source: 'tiktok', utm_content: 'reel-1' }); assert.equal(p.marketing, undefined);
});
test('the same email is never listed twice and courses add up', async () => {
  await call(join, { email: 'me@example.com', course: 'wealth', adult: true, marketing: true }); await call(join, { email: 'ME@example.com', course: 'strength' });
  assert.equal(people().length, 1); const [p] = people(); assert.deepEqual(Object.keys(p.courses), ['strength', 'wealth']); assert.ok(p.courses.wealth.adult_confirmed); assert.ok(p.marketing.agreed);
});
test('two sign-ups at once both count', async () => { await Promise.all([call(join, { email: 'x@y.com', course: 'strength' }), call(join, { email: 'x@y.com', course: 'wealth', adult: true })]); assert.deepEqual(Object.keys(people().find((p) => p.email === 'x@y.com').courses).sort(), ['strength', 'wealth']); });
test('wrong details are refused with the field named', async () => {
  for (const [b, f] of [[{ email: 'nope', course: 'strength' }, 'email'], [{ email: 'a@b', course: 'strength' }, 'email'], [{ email: 'a@b.com', course: 'constructor' }, 'course'], [{ email: 'a@b.com', course: 'wealth' }, 'adult'], [{ email: 'a@b.com', course: 'both', adult: 'yes' }, 'adult']]) { const [s, r] = await call(join, b); assert.equal(s, 400); assert.equal(r.field, f); }
  for (const k of ['name', 'email', 'phone', 'country', 'age', 'help', 'about', 'consent']) { const [s, r] = await call(apply, { ...app, [k]: '' }); assert.equal(s, 400); assert.equal(r.field, k); }
});
test('spam and other websites save nothing', async () => {
  const n = db.size; await call(join, { email: 's@p.am.com', course: 'strength', website: 'x' }); await call(join, { email: 's@p.am.com', course: 'strength', took: 20 });
  assert.equal((await call(join, { email: 's@p.am.com', course: 'strength' }, { origin: 'https://evil.test' }))[0], 403); assert.equal(db.size, n);
  let last; for (let i = 0; i < 10; i++) last = await call(join, { email: 'bad', course: 'strength' }, { ip: 'same' }); assert.equal(last[0], 429);
});
test('a storage failure says so', async () => { down = true; assert.equal((await call(join, { email: 'q@q.com', course: 'strength' }))[0], 503); assert.equal((await call(apply, app))[0], 503); down = false; });
test('applications are saved and can be sent again', async () => { assert.equal((await call(apply, app))[0], 200); await call(apply, { ...app, about: 'new' }); const a = [...db].filter(([k]) => k.startsWith('applications/')); assert.equal(a.length, 1); assert.equal(a[0][1].data.about, 'new'); assert.ok(a[0][1].data.consent.agreed); });
test('unsubscribing works and gives nothing away', async () => { const known = await call(leave, { email: 'me@example.com' }); assert.deepEqual(known, await call(leave, { email: 'nobody@example.com' })); const p = people().find((x) => x.email === 'me@example.com'); assert.ok(p.unsubscribed); assert.equal(p.marketing, undefined); });
test('the application refuses under 18s and nonsense, and keeps nothing from them', async () => {
  const before = db.size; for (const [k, v] of [['age', '17'], ['age', '0'], ['age', '999'], ['age', 'abc'], ['age', '-20'], ['phone', '123'], ['phone', 'call me'], ['phone', '+61 400 000 000 000 000 00'], ['country', 'Narnia']]) { const [s, r] = await call(apply, { ...app, email: 'kid@example.com', [k]: v }); assert.equal(s, 400, v); assert.equal(r.field, k); }
  assert.equal(db.size, before); for (const [k, v] of [['phone', '0400 000 000'], ['phone', '+1 (415) 555-0100'], ['age', 18], ['age', ' 64 ']]) assert.equal((await call(apply, { ...app, email: 'ok@example.com', [k]: String(v) }))[0], 200, v);
});
