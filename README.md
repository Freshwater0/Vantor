# VANTOR website
Pre-launch site: home, course pages, waitlist, Mastery applications. Hosted on Vercel; every push to `main` goes live.

- **Change wording or prices:** edit `tools/build.py`, run `npm run pages`, push.
- **Test the forms:** `npm install`, then `npm test`.
- **See sign-ups:** in Vercel, add `ADMIN_PASSWORD` (16+ characters) under Settings > Environment Variables, redeploy, then open `/api/signups` (waitlist) or `/api/signups?list=mastery` (applications). Any username works. It downloads a spreadsheet.
- **Turn on emails:** add `RESEND_API_KEY`, `MAIL_FROM` and `OWNER_EMAIL`, then redeploy. Until then sign-ups are saved but no email is sent.
- **Where sign-ups live:** the private Blob store `vantor-signups` (Sydney).
- **At launch:** change `SITE` in `tools/build.py` to the real domain. Remove `noindex` from `tools/build.py` and `vercel.json`.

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

**Stripe webhook:** address `https://YOUR-SITE/webhooks/stripe`, events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed`. Turn on the customer portal in Stripe so members can cancel and change cards.

**First login:** open `/signup` with the address in `ADMIN_EMAILS`, then `/admin`. Prices, policies, lessons, applications, the waitlist and the on-sale switches are all there. Nothing can be sold until the overview page says Ready.

**Backups:** the overview page has a download. Neon also keeps its own history. To restore, use Neon's restore for the database; the download is a readable copy of the records.

**Tests:** `npm test`, and `TEST_DATABASE_URL=postgres://... npm run test:members` with a throwaway database.
