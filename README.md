# VANTOR website
Pre-launch site: home, course pages, waitlist, Mastery applications. Hosted on Vercel; every push to `main` goes live.

- **Change wording or prices:** edit `tools/build.py`, run `npm run pages`, push.
- **Test the forms:** `npm install`, then `npm test`.
- **See sign-ups:** in Vercel, add `ADMIN_PASSWORD` (16+ characters) under Settings > Environment Variables, redeploy, then open `/api/signups` (waitlist) or `/api/signups?list=mastery` (applications). Any username works. It downloads a spreadsheet.
- **Turn on emails:** add `RESEND_API_KEY`, `MAIL_FROM` and `OWNER_EMAIL`, then redeploy. Until then sign-ups are saved but no email is sent.
- **Where sign-ups live:** the private Blob store `vantor-signups` (Sydney).
- **At launch:** change `SITE` in `tools/build.py` to the real domain. Remove `noindex` from `tools/build.py` and `vercel.json`.
