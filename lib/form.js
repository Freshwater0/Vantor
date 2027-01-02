const hits = new Map();
/** Slows down repeat senders. Each server keeps its own count, so this is a speed bump and not a wall. */
export function tooMany(request, max = 8, minutes = 10, name = '') {
  const key = name + ((request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'none'); const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < minutes * 60000); recent.push(now);
  if (hits.size > 5000) hits.clear();
  hits.set(key, recent); return recent.length > max;
}
export const reply = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
export const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');
export const email = (v) => { const e = text(v, 255).toLowerCase(); return e.length <= 254 && /^[^\s@<>"',;:()]+@[^\s@<>"',;:()]+\.[a-z0-9-]{2,}$/.test(e) ? e : ''; };

/** Returns the form, or a ready-made refusal. */
export async function readForm(request) {
  const origin = request.headers.get('origin'); const host = request.headers.get('host') ?? new URL(request.url).host;
  let from; try { from = new URL(origin).host; } catch { from = null; }
  if (from !== host) return { stop: reply(403, { error: 'Please send this from the VANTOR website.' }) };
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return { stop: reply(415, { error: 'Please use the form on the website.' }) };
  const raw = await request.text();
  let form; try { form = raw.length <= 20000 ? JSON.parse(raw) : null; } catch { form = null; }
  if (!form || typeof form !== 'object' || Array.isArray(form)) return { stop: reply(400, { error: 'Something went wrong. Please try again.' }) };
  // Hidden box that people never see, and a form sent faster than anyone can type: quietly pretend it worked
  if (form.website || !(Number(form.took) > 1500)) return { stop: reply(200, { ok: true }) };
  if (tooMany(request)) return { stop: reply(429, { error: 'Too many tries. Please wait ten minutes and try again.' }) };
  return { form };
}
export const sourceOf = (form) => { const s = {}; for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) { const v = text(form.source?.[k], 80); if (v) s[k] = v; } return s; };
