// Lessons live in a private Cloudflare R2 bucket. Nobody gets a file without first passing the access check, every time.
import { randomBytes } from 'node:crypto';
import { HttpError } from './core.js';
const TYPES = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', vtt: 'text/vtt; charset=utf-8', pdf: 'application/pdf' };
export const isPath = (p) => /^lessons\/[\w.-]{1,180}$/.test(p);
let bucket;
export const useBucket = (b) => { bucket = b; };
const ready = () => { if (!bucket) throw new HttpError(503, 'Lesson storage is not switched on yet. Turn on R2 in Cloudflare first.'); return bucket; };
const ending = (name) => String(name).match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();

/** Sends the part of the file the player asked for, so skipping ahead works */
export async function sendMedia(request, path, download) {
  const wants = request.headers.get('range'); let o;
  try { o = await ready().get(path, wants ? { range: request.headers } : {}); } catch (e) { if (e instanceof HttpError || !wants) throw e; return new Response(null, { status: 416 }); }
  if (!o) return null;
  if (wants && Number(wants.match(/^bytes=(\d+)-/)?.[1]) >= o.size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${o.size}` } });
  const h = new Headers({ 'content-type': TYPES[ending(path)] ?? 'application/octet-stream', 'accept-ranges': 'bytes', etag: o.httpEtag, 'cache-control': 'private, no-store' });
  if (download) h.set('content-disposition', 'attachment; filename="vantor-lesson.pdf"');
  const { offset = 0, length = o.size - offset } = o.range?.suffix ? { offset: Math.max(o.size - o.range.suffix, 0) } : o.range ?? {};
  h.set('content-length', String(wants ? length : o.size));
  if (wants) h.set('content-range', `bytes ${offset}-${offset + length - 1}/${o.size}`);
  return new Response(request.method === 'HEAD' ? null : o.body, { status: wants ? 206 : 200, headers: h });
}
export const removeMedia = (path) => ready().delete(path);

/** Big videos arrive in pieces. Only Anton and his editors can reach this. */
export async function uploadMedia(request, url, body) {
  if (request.method === 'PUT') {
    const q = url.searchParams; const part = Number(q.get('part'));
    if (!isPath(q.get('path') ?? '') || !(part >= 1 && part <= 250) || !request.body) throw new HttpError(400, 'Bad upload.');
    const done = await ready().resumeMultipartUpload(q.get('path'), q.get('id')).uploadPart(part, request.body);
    return Response.json({ partNumber: done.partNumber, etag: done.etag });
  }
  if (body?.step === 'start') {
    const ext = ending(body.name); if (!TYPES[ext]) throw new HttpError(400, "That type of file won't work here.");
    const path = `lessons/${randomBytes(16).toString('hex')}.${ext}`;
    const up = await ready().createMultipartUpload(path, { httpMetadata: { contentType: TYPES[ext] } });
    return Response.json({ path, id: up.uploadId });
  }
  if (!isPath(body?.path ?? '')) throw new HttpError(400, 'Bad upload.');
  const up = ready().resumeMultipartUpload(body.path, String(body.id));
  if (body.step === 'finish') { await up.complete(body.parts); return Response.json({ ok: true }); }
  await up.abort(); return Response.json({ ok: true });
}
