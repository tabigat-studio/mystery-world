# Transactional email setup (Mystery World 3.0.1)

The Worker supports **Mailjet** and Resend. Mailjet is prepared as the preferred option for this project; no provider account or sender is configured by this change.

## Mailjet
1. Create a Mailjet account and validate one sender email address in Mailjet. A custom sending domain may not be required if Mailjet accepts and validates that individual sender; approval and deliverability are provider-controlled.
2. In Cloudflare Workers, add secrets:
   - `mailjet_api_key`
   - `mailjet_secret_key`
   - `MAIL_FROM` — `Mystery World <malyuskinyt@gmail.com>` (must be validated as an active sender in Mailjet)
3. When both Mailjet secrets are present, the Worker selects Mailjet automatically; `MAIL_PROVIDER=mailjet` may also be set explicitly.
4. Deploy only after the backend and schema preflight pass.

The credentials are sent only in the HTTP Basic Authorization header to Mailjet's v3.1 API. They are never written to D1, client code, or logs. A Mailjet HTTP 200 response is treated as success only when the message-level status is `success`.

## Resend compatibility
The existing `RESEND_API_KEY` + `MAIL_FROM` configuration remains supported when `MAIL_PROVIDER=resend` (or unset). The special `resend.dev` sender remains restricted to explicit test mode.

## Important
- Do not set `email_verified=1` manually. The owner email is verified only after a successful 2FA sign-in.
- The OWNER email remains locked against self-service changes.
- Do not paste API keys into chat, GitHub source files, or this document. Use Cloudflare Worker Secrets.
- Provider free tiers, sender validation, and anti-abuse approval can change; confirm them in the provider dashboard.
- No live email is sent by unit tests.
