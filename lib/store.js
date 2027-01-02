// Every waitlist sign-up and application is one private record, named by a scrambled version of the email so one person can never be listed twice.
import { createHash, randomUUID } from 'node:crypto';

export const idFor = (email) => createHash('sha256').update(email).digest('hex');

let db;
export const useRecords = (d1) => { db = d1; };
const row = (r) => ({ data: JSON.parse(r.data), etag: r.etag });
const table = {
  async read(path) { const r = await db.prepare('SELECT data, etag FROM records WHERE path = ?').bind(path).first(); return r ? row(r) : null; },
  /** Saves only if nobody else changed the record since it was read */
  async write(path, data, etag) {
    const body = JSON.stringify(data), next = randomUUID();
    const r = await (etag ? db.prepare('UPDATE records SET data = ?, etag = ? WHERE path = ? AND etag = ?').bind(body, next, path, etag) : db.prepare('INSERT INTO records (data, etag, path) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(body, next, path)).run();
    if (!r.meta.changes) throw new Error('changed');
  },
  remove: (path) => db.prepare('DELETE FROM records WHERE path = ?').bind(path).run(),
  async every(prefix) { return (await db.prepare('SELECT data, etag FROM records WHERE path >= ? AND path < ?').bind(prefix, `${prefix}~`).all()).results.map(row); },
};
let store = table;
export const useStore = (s) => { store = s; };

/** Read, change and save one record. If two requests land together, the loser reads again and retries. */
export async function update(path, change) {
  for (let n = 0; ; n++) {
    const now = await store.read(path);
    const next = change(now?.data ?? null);
    if (!next) return { record: now?.data ?? null, isNew: false };
    try { await store.write(path, next, now?.etag); return { record: next, isNew: !now }; } catch (e) { if (n >= 4) throw e; await new Promise((r) => setTimeout(r, 60 * (n + 1))); }
  }
}
export const readAll = async (prefix) => (await store.every(prefix)).map((r) => r.data);
export const one = async (path) => (await store.read(path))?.data ?? null;
export const remove = (path) => store.remove(path);
