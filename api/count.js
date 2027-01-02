import { addCount } from '../lib/count.js';
import { tooMany } from '../lib/form.js';
export async function POST(request) {
  const quiet = new Response(null, { status: 204 });
  if (request.headers.get('origin') !== new URL(request.url).origin || tooMany(request, 200, 10, 'count')) return quiet;
  const raw = await request.text(); if (raw.length > 500) return quiet;
  try { const c = JSON.parse(raw); await addCount(c.what, c.page, c.source); } catch (e) { console.error('count not saved', e?.name); }
  return quiet;
}
