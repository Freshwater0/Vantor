# VANTOR website
Pre-launch site: home, course pages, waitlist, Mastery applications. Hosted on Cloudflare Workers; every push to `main` goes live.

- **Change wording or prices:** edit `tools/build.py`, run `npm run pages`, push.
- **Run it on your computer:** `npm install`, then `npm run dev`.
- **Tests:** `npm test`. They run the real code in Cloudflare's own engine with a throwaway database, stand-in Stripe and stand-in email.
- **Settings:** in Cloudflare, open Workers > vantor > Settings > Variables and Secrets. Add passwords and keys as Secrets.
- **Admin:** `/admin`. Everyone who signs up or applies is under People, sorted into groups. It works without email connected.
- **Who can log in:** admins invite each other under More > Who can log in. Invite links work once. If everybody is locked out, add a row to `invites` in the D1 database: `hash` is the SHA-256 of a long random code, `role` is `owner`, `expires_at` is a Unix time. Then open `/admin/invite?t=THE-CODE`.
- **Emails** go through the Spacemail inbox `contact@vantormastery.com`. Add its password as a secret called `SMTP_PASSWORD`. The other mail settings are in `wrangler.jsonc`. To check it, and see what was sent: admin > More > Emails. Until then sign-ups are saved but no email is sent. Spacemail allows 500 emails an hour, or 20 on a free or trial inbox.
- **Where sign-ups live:** the private D1 database `vantor`, in the `records` table.
- **Hide from Google:** set `LIVE = False` in `tools/build.py`, run `npm run pages`, push.
- **Visits:** counted in the database by day, page and source, with no cookies or personal details. Shown in the admin under More > Numbers.
- **Old address:** `vantor-anton.vercel.app` only forwards to the new one. `vercel.json` does that.

## Accounts, payments and lessons
Needs the Workers Paid plan (US$5 a month): checking passwords safely takes more computing time than the free plan allows. The member area stays off until email works and `ACCOUNTS` is `on` in `wrangler.jsonc`. Also add:

| Name | What it is |
|---|---|
| `STRIPE_SECRET_KEY` | Start with the test key, `sk_test_...` |
| `STRIPE_WEBHOOK_SECRET` | From the Stripe webhook below |

**Stripe webhook:** address `https://YOUR-SITE/webhooks/stripe`, events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`, `invoice.upcoming`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed`. Turn on the customer portal in Stripe so members can cancel and change cards. Under Billing > Subscriptions and emails, set the upcoming renewal event to 7 days so members get a renewal notice before each charge.

**Going on sale:** prices, policies and the on-sale switches are under Selling in the admin. Nothing can be sold until it says Ready.

**Lesson videos:** turn on R2 in Cloudflare, make a bucket called `vantor-lessons`, then uncomment the `r2_buckets` line in `wrangler.jsonc` and push.

**Backups:** More > Download everything in the admin. Cloudflare can also rewind the database to any minute in the last 7 days (30 on the paid plan): `npx wrangler d1 time-travel restore vantor`.


## Who can open what
| Person | Strength | Wealth | Mastery |
|---|---|---|---|
| Bought Strength | Yes | No | No |
| Bought Wealth | No | Yes, once their date of birth shows 18+ | No |
| Active Mastery member, 18+ | Yes | Yes | Yes |
| Full refund, dispute, or access closed in admin | That course closes | That course closes | |
| Mastery cancelled | Bought courses stay | Bought courses stay | Until the paid month ends |

Every lesson, video, caption and file is checked on the server each time it is opened.

## Handover
The owner should hold the main login, with two-step login on, for each of these: GitHub (code), Cloudflare (hosting, database, videos), Stripe (payments) and Spaceship (domain and inbox). Invite the developer as a member, so they can be removed without breaking anything.

**If something goes wrong**
- **A bad change went live:** Cloudflare > Workers > vantor > Deployments > roll back to the last good one.
- **Lost admin login:** ask another admin for a new password link, or see "Who can log in" above.
- **Database problem:** rewind it with Time Travel (see Backups). Download a backup from `/admin` every week and before big changes.
- **A key leaked:** make a new one in Stripe or Spaceship, replace it in Cloudflare, then delete the old one.
