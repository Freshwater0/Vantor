# VANTOR website
Pre-launch site: home, course pages, waitlist, Mastery applications. Hosted on Vercel; every push to `main` goes live.

- **Change wording or prices:** edit `tools/build.py`, run `npm run pages`, push.
- **Test the forms:** `npm install`, then `npm test`.
- **See sign-ups:** in Vercel, add `ADMIN_PASSWORD` (16+ characters) under Settings > Environment Variables, redeploy, then open `/api/signups` (waitlist) or `/api/signups?list=mastery` (applications). Any username works. It downloads a spreadsheet.
- **Turn on emails:** add `RESEND_API_KEY`, `MAIL_FROM` and `OWNER_EMAIL`, then redeploy. Until then sign-ups are saved but no email is sent.
- **Where sign-ups live:** the private Blob store `vantor-signups` (Sydney).
- **At launch:** in `tools/build.py`, change `SITE` to the real domain and `LIVE` to `True` (lets Google list the public pages), then run `npm run pages` and push.
- **Counting results:** Vercel Analytics shows page views. A finished waitlist or application form is counted once as `/done/waitlist_joined/<course>` or `/done/application_sent/mastery`. The post or ad someone came from is saved with their sign-up.

## Accounts, payments and lessons
Off until these are added in Vercel (Settings > Environment Variables), then redeploy:

| Name | What it is |
|---|---|
| `DATABASE_URL` | Added by itself when you connect a Neon database under Storage |
| `ADMIN_EMAILS` | Anton's email. Commas between more than one |
| `EDITOR_EMAILS` | Optional. People who may only add lessons |
| `RESEND_API_KEY`, `MAIL_FROM` | From Resend, such as `VANTOR <hello@yourdomain.com>` |
| `STRIPE_SECRET_KEY` | Start with the test key, `sk_test_...` |
| `STRIPE_WEBHOOK_SECRET` | From the Stripe webhook below |
| `SITE_URL` | Only once the real domain is connected |

**Stripe webhook:** address `https://YOUR-SITE/webhooks/stripe`, events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`, `invoice.upcoming`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed`. Turn on the customer portal in Stripe so members can cancel and change cards. Under Billing > Subscriptions and emails, set the upcoming renewal event to 7 days so members get a renewal notice before each charge.

**First login:** open `/signup` with the address in `ADMIN_EMAILS`, then `/admin`. Prices, policies, lessons, applications, the waitlist and the on-sale switches are all there. Nothing can be sold until the overview page says Ready.

**Backups:** the overview page has a download. Neon also keeps its own history. To restore, use Neon's restore for the database; the download is a readable copy of the records.

**Tests:** `npm test`, and `TEST_DATABASE_URL=postgres://... npm run test:members` with a throwaway database.

## Who can open what
| Person | Strength | Wealth | Mastery |
|---|---|---|---|
| Bought Strength | Yes | No | No |
| Bought Wealth | No | Yes, once their date of birth shows 18+ | No |
| Active Mastery member, 18+ | Yes | Yes | Yes |
| Full refund, dispute, or access closed in admin | That course closes | That course closes | |
| Mastery cancelled | Bought courses stay | Bought courses stay | Until the paid month ends |

Every lesson, video, caption and file is checked on the server each time it is opened. Video links expire.

## Handover
The owner should hold the main login, with two-step login on, for each of these: GitHub (code), Vercel (hosting, sign-up files), Neon (accounts database), Resend (email), Stripe (payments) and the domain registrar. Invite the developer as a member, so they can be removed without breaking anything.

**If something goes wrong**
- **A bad change went live:** Vercel > Deployments > open the last good one > Promote to Production.
- **Lost admin login:** use `/forgot` with the address in `ADMIN_EMAILS`. To change who the admin is, change `ADMIN_EMAILS` in Vercel and redeploy.
- **Database problem:** use Neon's point in time restore. Download a backup from `/admin` every week and before big changes.
- **A key leaked:** make a new one in Stripe, Resend or Neon, replace it in Vercel, redeploy, then delete the old one.
