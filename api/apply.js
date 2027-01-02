import { readForm, reply, text, email, sourceOf } from '../lib/form.js';
import { update, idFor } from '../lib/store.js';
import { send } from '../lib/mail.js';

export const CONSENT = 'You can use these details to read my application and get back to me.';
const HELP = ['training', 'business', 'both'];
const NEED = { name: ['Enter your name.', 80], goals: ['Tell me what you want to achieve.', 1500], experience: ['Tell me where you are now.', 1500], availability: ['Tell me when you are usually free.', 400] };

export async function POST(request) {
  const { form, stop } = await readForm(request); if (stop) return stop;
  const to = email(form.email); const a = {};
  if (!to) return reply(400, { field: 'email', error: 'Enter a full email address, like name@example.com.' });
  for (const [k, [error, max]] of Object.entries(NEED)) { a[k] = text(form[k], max); if (!a[k]) return reply(400, { field: k, error }); }
  if (!HELP.includes(form.help)) return reply(400, { field: 'help', error: 'Choose what you want help with.' });
  if (form.adult !== true) return reply(400, { field: 'adult', error: 'Mastery is for adults only. Tick the box to confirm you are 18 or over.' });
  if (form.consent !== true) return reply(400, { field: 'consent', error: 'Tick the box so I can read your application and get back to you.' });
  const at = new Date().toISOString();
  try {
    await update(`applications/${idFor(to)}.json`, (old) => ({ ...a, email: to, help: form.help, contact: text(form.contact, 120), adult_confirmed: at, consent: { agreed: at, wording: CONSENT }, source: old?.source ?? sourceOf(form), ...(['approved', 'member'].includes(old?.status) ? { status: old.status, link: old.link, link_expires: old.link_expires } : { status: 'new' }), first_applied: old?.first_applied ?? at, updated: at }));
  } catch (e) { console.error('application save failed', e?.name); return reply(503, { error: "That didn't save. Your answers are still here, so please try again in a minute." }); }
  await Promise.all([
    send(to, 'I have your Mastery application', [`Hi ${a.name},`, 'Thanks for applying. I read every application myself. This means I have it, not that you have been accepted, and there is nothing to pay.', "If it looks like a fit, I'll get in touch to set up a call.", 'Anton']),
    send(process.env.OWNER_EMAIL, 'New Mastery application', ['Someone has applied for Mastery. Open the admin to read it and reply.'], { label: 'Read it', url: 'https://vantormastery.com/admin/people?show=new' }),
  ]);
  return reply(200, { ok: true });
}
