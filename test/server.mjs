// The whole site on this computer: real pages, real database, stand-in payments, email and storage
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'); const conf = JSON.parse(fs.readFileSync(`${R}/vercel.json`));
export const store = new Map(); let n = 0;
export async function start(port, env) {
  Object.assign(process.env, env);
  const { useStore } = await import('../lib/store.js'); const { useMedia } = await import('../lib/site/media.js');
  useStore({ read: async (p) => (store.has(p) ? structuredClone(store.get(p)) : null), write: async (p, data, e) => { if (store.get(p)?.etag !== e) throw new Error('changed'); store.set(p, { data: JSON.parse(JSON.stringify(data)), etag: String(++n) }); }, all: async (x) => [...store.keys()].filter((k) => k.startsWith(x)), remove: async (p) => store.delete(p) });
  useMedia({ link: async (p, s, d) => `https://x.private.blob.vercel-storage.com/${p}?signed=${s}${d ? '&download=1' : ''}`, text: async () => 'WEBVTT\n\n00:00.000 --> 00:02.000\nHello', remove: async (p) => { removed.push(p); }, upload: async (r, b) => ({ type: b.type, clientToken: 't' }) });
  const head = Object.fromEntries(conf.headers[0].headers.map((h) => [h.key, h.value])); const T = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', webp: 'image/webp', jpg: 'image/jpeg', woff2: 'font/woff2', mp4: 'video/mp4', txt: 'text/plain' };
  const rules = conf.rewrites.map((r) => ({ re: new RegExp(`^${r.source.replace(/:p\(([^)]+)\)/, '(?<p>$1)').replace(/\/:rest\*/, '/(?<rest>.+)')}$`), to: r.destination }));
  const s = http.createServer(async (q, a) => {
    const u = new URL(q.url, process.env.SITE_URL); const out = (c, b, h = {}) => { a.writeHead(c, { ...head, ...h }); a.end(b); };
    try {
      let file = u.pathname === '/' ? '/index.html' : u.pathname; if (!path.extname(file) && fs.existsSync(`${R}/public${file}.html`)) file += '.html';
      if (q.method === 'GET' && path.extname(file) && fs.existsSync(`${R}/public${file}`)) return out(200, fs.readFileSync(`${R}/public${file}`), { 'content-type': T[path.extname(file).slice(1)] });
      let api = u.pathname.match(/^\/api\/(\w+)$/)?.[1]; const hit = rules.find((r) => r.re.test(u.pathname));
      if (hit) { const g = u.pathname.match(hit.re).groups ?? {}; const p = new URL(hit.to, u).searchParams.get('__p').replace(':p', g.p).replace(':rest*', g.rest); u.pathname = '/api/app'; u.searchParams.set('__p', p); api = 'app'; }
      if (!api || !fs.existsSync(`${R}/api/${api}.js`)) return out(404, fs.readFileSync(`${R}/public/404.html`), { 'content-type': T.html });
      const body = []; for await (const c of q) body.push(c); const fn = (await import(`../api/${api}.js`))[q.method]; if (!fn) return out(405, '');
      const r = await fn(new Request(u, { method: q.method, headers: q.headers, body: body.length ? Buffer.concat(body) : undefined })); const h = Object.fromEntries(r.headers); const c = r.headers.getSetCookie(); if (c.length) h['set-cookie'] = c;
      out(r.status, Buffer.from(await r.arrayBuffer()), h);
    } catch (e) { console.error('server', e); out(500, 'broken'); }
  });
  await new Promise((r) => s.listen(port, '127.0.0.1', r)); return s;
}
export const removed = [];
