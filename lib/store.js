// Every sign-up is one private file, named by a scrambled version of the email so one person can never be listed twice.
import { createHash } from 'node:crypto';
import { put, get, list, del } from '@vercel/blob';

export const idFor = (email) => createHash('sha256').update(email).digest('hex');

const blob = {
  async read(path) {
    const r = await get(path, { access: 'private', useCache: false });
    return r?.statusCode === 200 ? { data: JSON.parse(await new Response(r.stream).text()), etag: r.blob.etag } : null;
  },
  write: (path, data, etag) => put(path, JSON.stringify(data), { access: 'private', contentType: 'application/json', cacheControlMaxAge: 60, ...(etag ? { allowOverwrite: true, ifMatch: etag } : {}) }),
  remove: (path) => del(path),
  async all(prefix) {
    const out = []; let cursor;
    do { const p = await list({ prefix, cursor, limit: 500 }); out.push(...p.blobs.map((b) => b.pathname)); cursor = p.hasMore ? p.cursor : undefined; } while (cursor);
    return out;
  },
};
let store = blob;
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
export async function readAll(prefix) {
  const paths = await store.all(prefix); const out = [];
  for (let i = 0; i < paths.length; i += 20) out.push(...(await Promise.all(paths.slice(i, i + 20).map((p) => store.read(p)))).filter(Boolean).map((r) => r.data));
  return out;
}
export const one = async (path) => (await store.read(path))?.data ?? null;
export const remove = (path) => store.remove(path);
