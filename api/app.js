// Every page that needs an account: login, buying, lessons, Anton's admin. Public pages are plain files in public/.
import { esc, HttpError, page, prose } from '../lib/site/core.js';
import { authRoutes, currentUser, isAdmin } from '../lib/site/auth.js';
import { paymentRoutes, webhook } from '../lib/site/payments.js';
import { memberRoutes, sampleRoutes } from '../lib/site/members.js';
import { adminRoutes } from '../lib/site/admin.js';
import { adultRoutes } from '../lib/site/adult.js';
import { onSale, priceOf, settingsOf } from '../lib/site/settings.js';
import { environment } from '../lib/site/env.js';

const quiet = (r, extra = {}) => { const h = new Headers(r.headers); if (!h.has('cache-control')) h.set('cache-control', 'no-store'); for (const [k, v] of Object.entries(extra)) h.set(k, v); return new Response(r.body, { status: r.status, headers: h }); };

async function offers(env) {
  const s = await settingsOf(env).catch((e) => { console.error('settings unavailable', e?.code); return null; });
  if (!s) return Response.json({}, { status: 503 });
  const samples = env.DB ? (await env.DB.prepare('SELECT id, product, title FROM lessons WHERE sample = 1 AND published = 1 ORDER BY position').all()).results : [];
  const keys = ['strength', 'wealth', 'mastery'];
  return Response.json({ accounts: Boolean(env.DB && env.RESEND_API_KEY), prices: Object.fromEntries(keys.map((k) => [k, priceOf(s, k).replace(' a month', '')])), on: Object.fromEntries(keys.map((k) => [k, onSale(env, s, k)])), samples, policies: Boolean(s.terms && s.refunds) }, { headers: { 'cache-control': 'public, s-maxage=30' } });
}

async function handle(request) {
  const env = environment(); const url = new URL(request.url);
  if (url.pathname === '/api/app') url.pathname = url.searchParams.get('__p') || '/';
  url.searchParams.delete('__p'); const path = url.pathname; const post = request.method === 'POST';
  if (path === '/offers') return offers(env);
  if (path === '/webhooks/stripe') {
    if (!post || !env.DB) return new Response('Not ready', { status: 503 });
    env.settings = await settingsOf(env);
    try { return await webhook(env, request); } catch (e) { console.error('webhook failed', e?.message); return new Response('Try again', { status: 500 }); } // Stripe sends it again
  }
  if (!env.DB) return page('Opening soon', '<h1>Accounts open at launch</h1><p>Join the waitlist and I\'ll email you when your course is ready.</p><a class="button" href="/waitlist">Join the waitlist</a>', { status: 503, photo: 'mastery', back: '/' });
  let user = null;
  try {
    if (post && request.headers.get('origin') !== new URL(env.SITE_URL).origin) throw new HttpError(403, "That request didn't come from this website.");
    env.settings = await settingsOf(env);
    if ((path === '/terms' || path === '/refunds') && !post) { const t = env.settings[path.slice(1)]; const title = path === '/terms' ? 'Terms' : 'Refunds and cancelling'; return page(title, `<h1>${title}</h1>${t && !/\[[^\]]*\]/.test(t) ? prose(t) : '<p>I\'ll publish this in full before anything goes on sale. Your rights under Australian Consumer Law always apply.</p>'}`, { back: '/' }); }
    user = await currentUser(env, request);
    let form = null;
    if (post) try { form = path === '/admin/upload' ? await request.json() : await request.formData(); } catch { throw new HttpError(400, "That form couldn't be read."); }
    for (const routes of [authRoutes, adultRoutes, paymentRoutes, sampleRoutes, memberRoutes, adminRoutes]) { const r = await routes(env, request, url, form, user); if (r) return r; }
    return page('Not found', '<h1>Page not found</h1><p><a href="/">Back to the home page</a></p>', { user, admin: isAdmin(env, user), status: 404 });
  } catch (e) {
    const known = e instanceof HttpError; if (!known) console.error('page failed', path.replace(/[0-9a-f-]{20,}/g, ':id'), e?.message);
    const from = request.headers.get('referer') ?? ''; const back = from.startsWith(`${env.SITE_URL}/`) ? `<a class="button" href="${esc(from.slice(env.SITE_URL.length))}">Go back</a> &nbsp; ` : '';
    return page('Something went wrong', `<h1>${known ? 'Check that and try again' : 'Something went wrong'}</h1><p>${known ? esc(e.message) : "It's our end, not yours. Please try again in a minute."}</p><p>${back}<a href="/">Home page</a></p>`, { user, status: known ? e.status : 500 });
  }
}
export const GET = async (request) => quiet(await handle(request));
export const POST = GET;
export const HEAD = GET;
