// Runs the forms and the member area. Plain pages, pictures and videos are served straight from public/.
import * as app from '../api/app.js';
import * as apply from '../api/apply.js';
import * as count from '../api/count.js';
import * as unsubscribe from '../api/unsubscribe.js';
import * as waitlist from '../api/waitlist.js';
import { useRecords } from '../lib/store.js';
import { useCounts } from '../lib/count.js';
import { useDatabase } from '../lib/site/env.js';
import { useBucket } from '../lib/site/media.js';
import { connect } from 'cloudflare:sockets';
import { waitUntil } from 'cloudflare:workers';
import { useConnect } from '../lib/smtp.js';
import { useLater } from '../lib/mail.js';
import HEADERS from './headers.json';

useConnect(connect); useLater((p) => { waitUntil(p); });
const api = { apply, count, unsubscribe, waitlist };
const member = /^\/(login|logout|signup|forgot|password|adult|welcome|account|admin|terms|refunds|offers|mastery\/join|(account|admin|buy|course|lesson|sample|webhooks)\/.+)$/;

export default {
  async fetch(request, env) {
    useRecords(env.DB); useCounts(env.DB); useDatabase(env.DB); useBucket(env.LESSONS);
    // Cloudflare knows the real address. Never trust one the visitor typed in themselves
    const headers = new Headers(request.headers); headers.set('x-forwarded-for', request.headers.get('cf-connecting-ip') ?? '');
    const q = new Request(request, { headers }); const { pathname } = new URL(request.url);
    const name = pathname.match(/^\/api\/(\w+)$/)?.[1];
    const from = name ? (Object.hasOwn(api, name) ? api[name] : null) : member.test(pathname) ? app : null;
    if (!from) return env.ASSETS.fetch(request);
    const run = from[q.method]; if (!run) return secure(new Response('Not allowed', { status: 405 }));
    try { return secure(await run(q)); } catch (e) { console.error(JSON.stringify({ at: name ?? 'member', error: e?.message })); return secure(new Response('Something went wrong. Please try again in a minute.', { status: 500, headers: { 'content-type': 'text/plain' } })); }
  },
};
function secure(r) { const out = new Response(r.body, r); for (const [k, v] of Object.entries(HEADERS)) out.headers.set(k, v); out.headers.set('X-Robots-Tag', 'noindex'); return out; }
