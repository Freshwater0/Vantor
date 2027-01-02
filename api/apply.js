import { readForm, reply, text, email, sourceOf } from '../lib/form.js';
import { update, idFor } from '../lib/store.js';
import { send } from '../lib/mail.js';
import { applicationEmail, unpaidEmail } from '../lib/emails.js';
import { environment } from '../lib/site/env.js';
import { onSale, priceOf, settingsOf } from '../lib/site/settings.js';
import { newToken, now, sha } from '../lib/site/core.js';
import COUNTRIES from '../lib/countries.json' with { type: 'json' };

export const CONSENT = 'You can use these details to read my application, and call, message or email me about it.';
const HELP = ['training', 'business', 'both'];

export async function POST(request) {
  const { form, stop } = await readForm(request); if (stop) return stop;
  const no = (field, error) => reply(400, { field, error });
  const name = text(form.name, 80); if (!name) return no('name', 'Enter your name.');
  const to = email(form.email); if (!to) return no('email', 'Enter a full email address, like name@example.com.');
  const phone = text(form.phone, 30); if (!/^\+?[\d\s().-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ''))) return no('phone', 'Enter your phone number with its country code, like +61 400 000 000.');
  const country = COUNTRIES.includes(form.country) ? form.country : ''; if (!country) return no('country', 'Choose your country.');
  const age = /^\d{1,3}$/.test(text(form.age, 3)) ? Number(text(form.age, 3)) : 0; if (!age || age > 110) return no('age', 'Enter your age in years, like 27.');
  if (age < 18) return no('age', 'Mastery is for adults aged 18 and over.');
  if (!HELP.includes(form.help)) return no('help', 'Choose what you want help with.');
  const about = text(form.about, 3000); if (!about) return no('about', 'Tell us about you and what you want to achieve.');
  if (form.consent !== true) return no('consent', 'Tick the box so we can read your application and contact you.');
  const at = new Date().toISOString();
  // Once Mastery is on sale they go straight from this form to payment. Anyone Anton has turned down goes back to him first
  const secret = `${idFor(to)}.${newToken()}`; let pay = '', price = '';
  let open = false; // If settings can't be read, the application is still saved
  try { const site = environment(); const s = await settingsOf(site); open = onSale(site, s, 'mastery'); price = priceOf(s, 'mastery'); } catch (e) { console.error('settings unavailable', e?.message); }
  try {
    await update(`applications/${idFor(to)}.json`, (old) => { pay = open && old?.status !== 'declined' ? `/mastery/join?t=${secret}` : ''; return { name, email: to, phone, country, age, help: form.help, about, adult_confirmed: at, consent: { agreed: at, wording: CONSENT }, source: old?.source ?? sourceOf(form), ...(['approved', 'member'].includes(old?.status) ? { status: old.status, link: old.link, link_expires: old.link_expires } : { status: 'new' }), first_applied: old?.first_applied ?? at, updated: at, ...(pay && { pay: sha(secret), pay_expires: now() + 14 * 86400 }) }; });
  } catch (e) { console.error('application save failed', e?.name); return reply(503, { error: "That didn't save. Your answers are still here, so please try again in a minute." }); }
  await Promise.all([
    send(to, ...(pay ? unpaidEmail(name, price, `https://vantormastery.com${pay}`) : applicationEmail('https://vantormastery.com', name))),
    send(process.env.OWNER_EMAIL, 'New Mastery application', [pay ? "Someone has filled in the Mastery form and gone to payment. You'll get another email if they pay." : 'Someone has applied for Mastery. Open the admin to read it and reply.'], { label: 'Read it', url: 'https://vantormastery.com/admin/people?show=new' }),
  ]);
  return reply(200, { ok: true, ...(pay && { pay }) });
}
