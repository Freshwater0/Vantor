import { readForm, reply, text, email, sourceOf } from '../lib/form.js';
import { update, idFor } from '../lib/store.js';
import { send } from '../lib/mail.js';

const COURSES = { strength: ['strength'], wealth: ['wealth'], both: ['strength', 'wealth'] };
export const MARKETING = 'Also send me training and business tips and offers from VANTOR.';

export async function POST(request) {
  const { form, stop } = await readForm(request); if (stop) return stop;
  const to = email(form.email); const courses = Object.hasOwn(COURSES, form.course) ? COURSES[form.course] : null;
  if (!to) return reply(400, { field: 'email', error: 'Enter a full email address, like name@example.com.' });
  if (!courses) return reply(400, { field: 'course', error: 'Choose a course.' });
  if (courses.includes('wealth') && form.adult !== true) return reply(400, { field: 'adult', error: 'Wealth is for adults only. Tick the box to confirm you are 18 or over.' });
  const at = new Date().toISOString(); const source = sourceOf(form); const name = text(form.name, 80);
  try {
    let added = [];
    await update(`people/${idFor(to)}.json`, (old) => {
      const r = old ?? { email: to, first_joined: at, courses: {} }; added = courses.filter((c) => !r.courses[c]);
      for (const c of courses) r.courses[c] ??= { joined: at, source, ...(c === 'wealth' ? { adult_confirmed: at } : {}) };
      if (name) r.name = name;
      if (form.marketing === true && !r.marketing) r.marketing = { agreed: at, wording: MARKETING };
      delete r.unsubscribed; r.updated = at; return r;
    });
    if (added.length) await send(to, "You're on the VANTOR waitlist", [`Hi${name ? ` ${name}` : ''},`, `Thanks for joining the waitlist for ${courses.map((c) => c[0].toUpperCase() + c.slice(1)).join(' and ')}.`, "I'll email you when it opens. There's nothing to pay and nothing else to do.", 'Anton'], null, `https://${request.headers.get('host')}/unsubscribe`);
  } catch (e) { console.error('waitlist save failed', e?.name); return reply(503, { error: "That didn't save. Please try again in a minute." }); }
  return reply(200, { ok: true });
}
