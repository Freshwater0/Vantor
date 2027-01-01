/** Everything this person may open right now. This is the only place access is decided. */
export async function accessOf(env, user) {
  const open = new Set();
  if (!user) return open;
  const { results } = await env.DB.prepare("SELECT DISTINCT product FROM purchases WHERE user_id = ? AND status = 'paid'").bind(user.id).all();
  for (const r of results) open.add(r.product);
  // past_due keeps access while Stripe retries the card. When retries run out the status changes and access ends
  const member = await env.DB.prepare("SELECT 1 FROM subscriptions WHERE user_id = ? AND status IN ('active', 'trialing', 'past_due')").bind(user.id).first();
  if (member) for (const p of ['mastery', 'strength', 'wealth']) open.add(p); // Mastery includes both courses
  return open;
}
