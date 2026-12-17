# Transactional email setup (Mystery World 3.0.1)

The Worker supports **Mailjet** and Resend. Mailjet is prepared as the preferred option for this project; no provider account or sender is configured by this change.

## Mailjet (recommended)
1. Create a Mailjet account and validate one sender email address in Mailjet. A custom sending domain is not required if Mailjet accepts and validates that individual sender, but delivery and account approval are provider-controlled.
2. In Cloudflare Workers, add secrets:
   - `MAILJET_API_KEY`
   - `MAILJET_SECRET_KEY`
   - `MAIL_FROM` — e.g. `Mystery World <verified-sender@example.com>`
3. Add a plain-text Worker variable `MAIL_PROVIDER=mailjet`.
4. Deploy the Worker only after the backend files and schema preflight pass.

The credentials are sent only in the HTTP Basic Authorization header to Mailjet's v3.1 API. They are never written to D1, client code, or logs.

## Resend compatibility
The existing `RESEND_API_KEY` + `MAIL_FROM` configuration remains supported when `MAIL_PROVIDER=resend` (or unset). The special `resend.dev` sender remains restricted to the explicit test mode.

## Important
- Do not set `email_verified=1` manually. The owner email is verified only after a successful 2FA sign-in.
- The OWNER email remains locked against self-service changes.
- Do not paste API keys into chat, GitHub source files, or this document. Use Cloudflare Worker Secrets.
- The provider's free tier, sender validation, and anti-abuse approval are subject to change; confirm them in the provider dashboard.
- No live email was sent by the unit tests.
