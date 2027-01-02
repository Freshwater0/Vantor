// Emails stay off until RESEND_API_KEY and MAIL_FROM are set in Cloudflare. OWNER_EMAIL gets a nudge for each Mastery application.
export async function send(to, subject, body) {
  const { RESEND_API_KEY: key, MAIL_FROM: from } = process.env;
  if (!key || !from || !to) return false;
  try {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ from, to, subject, text: body }), signal: AbortSignal.timeout(6000) });
    if (!r.ok) console.error('email failed', r.status);
    return r.ok;
  } catch { console.error('email failed'); return false; }
}
