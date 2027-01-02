// Simple visit counts: a page, a day and where the visit came from. Nothing about the person.
let db;
export const useCounts = (d1) => { db = d1; };
const PAGES = ['/', '/strength', '/wealth', '/mastery', '/waitlist', '/apply', '/privacy', '/unsubscribe'];
export const today = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: 'Australia/Melbourne' });
export async function addCount(what, page, source) {
  if (!['view', 'course click'].includes(what) || !PAGES.includes(page)) return false;
  const from = String(source ?? '').toLowerCase().replace(/^www\./, '').match(/^[\w.-]{1,40}$/)?.[0] ?? 'direct';
  await db.prepare('INSERT INTO counts (day, what, page, source, n) VALUES (?, ?, ?, ?, 1) ON CONFLICT (day, what, page, source) DO UPDATE SET n = n + 1').bind(today(), what, page, from).run();
  return true;
}
export const readCounts = async (since) => (await db.prepare('SELECT day, what, page, source, n FROM counts WHERE day >= ? ORDER BY day DESC, n DESC LIMIT 20000').bind(since).all()).results;
