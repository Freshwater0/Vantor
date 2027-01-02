// The real site code running in Cloudflare's own engine on this computer, with a fresh database and storage each time
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { build } from 'esbuild'; import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export async function start(port, env) {
  const out = await build({ entryPoints: [`${R}/worker/index.js`], bundle: true, format: 'esm', platform: 'node', write: false, external: ['node:*', 'cloudflare:*'] });
  const mf = new Miniflare(convertV4MiniflareOptions({ host: '127.0.0.1', port, modules: [{ type: 'ESModule', path: 'index.js', contents: out.outputFiles[0].text }], compatibilityDate: '2026-12-01', compatibilityFlags: ['nodejs_compat'], bindings: env, d1Databases: ['DB'], r2Buckets: ['LESSONS'],
    serviceBindings: { ASSETS: () => new Response('not here', { status: 404 }) } }));
  await mf.ready; const d1 = await mf.getD1Database('DB');
  for (const f of fs.readdirSync(`${R}/migrations`).sort()) for (const s of fs.readFileSync(`${R}/migrations/${f}`, 'utf8').replace(/^--.*$/gm, '').split(';')) if (s.trim()) await d1.prepare(s).run();
  return { close: () => mf.dispose(), bucket: await mf.getR2Bucket('LESSONS'), sql: async (s, a = []) => (await (a.length ? d1.prepare(s).bind(...a) : d1.prepare(s)).all()).results };
}
