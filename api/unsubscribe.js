import { readForm, reply, email } from '../lib/form.js';
import { update, idFor } from '../lib/store.js';

export async function POST(request) {
  const { form, stop } = await readForm(request); if (stop) return stop;
  const to = email(form.email); if (!to) return reply(400, { field: 'email', error: 'Enter the email address you signed up with.' });
  const at = new Date().toISOString(); const flag = (old) => { if (!old) return null; old.unsubscribed = at; delete old.marketing; if (form.erase === true) old.erase_requested = at; return old; };
  try { await update(`people/${idFor(to)}.json`, flag); if (form.erase === true) await update(`applications/${idFor(to)}.json`, flag); } catch (e) { console.error('unsubscribe failed', e?.name); return reply(503, { error: "That didn't save. Please try again in a minute." }); }
  return reply(200, { ok: true }); // The same answer whether or not the address was on the list
}
