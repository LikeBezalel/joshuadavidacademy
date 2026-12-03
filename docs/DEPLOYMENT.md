# Deployment

The production setup as it stands, and what is still to do. No secret values
are recorded here: only names and where each value lives.

## Hosting

| Piece | Where | Notes |
| - | - | - |
| App | Vercel project `joshuadavidacademy` (Pro) | Production deploys from `claude/gracious-darwin-2zgbrs`. Crons in `vercel.json` need Pro. |
| Domain | `www.joshuadavidacademy.com` (primary); apex 308-redirects to www | Bought through Vercel; DNS on Vercel nameservers. `.vercel.app` URLs sit behind Vercel Authentication; the custom domain is public, so the pre-launch gate is on. |
| Database / Auth / Storage | Supabase project `joshuadavidacademy` (ref `fivkyoeobqqzcfspthub`, us-east-2, Pro org) | All migrations in `supabase/migrations/` applied and recorded in `supabase_migrations.schema_migrations`. `supabase/seed.sql` is local test data and is **not** applied. |
| Email | Resend, domain `joshuadavidacademy.com` (us-east-1), verified | DNS: `resend._domainkey` TXT (DKIM), `send` and `rsend` CNAMEs (SPF/bounce), `_dmarc` TXT `v=DMARC1; p=none;`. |

## Supabase Auth (hosted)

Matches `supabase/config.toml` except where noted:

- Site URL `https://www.joshuadavidacademy.com`; redirect allow-list includes the
  custom domain (apex and www), `joshuadavidacademy.vercel.app` and the team's
  preview URLs.
- Email OTP: 6 digits, 10-minute expiry; confirmations on; secure email change
  (old and new address) on; anonymous, phone and manual linking off.
- Templates and subjects: the four files in `supabase/templates/`.
- Custom SMTP: `smtp.resend.com:465`, user `resend`, sender
  "Joshua David Academy" `<hello@joshuadavidacademy.com>`, password = a
  sending-only Resend key named `supabase-auth-smtp`.
- Email send limit: 30/hour (raise before the conference, together with the
  sign-in limits; see PLAN §12).

## Vercel environment variables (Production)

| Name | Source |
| - | - |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (+ others) | Added by the Supabase ↔ Vercel integration |
| `NEXT_PUBLIC_SITE_URL` | `https://www.joshuadavidacademy.com` |
| `ADMIN_BOOTSTRAP_EMAILS` | The owner's sign-in address (set by the owner) |
| `CRON_SECRET`, `EMAIL_LINK_SIGNING_SECRET` | Generated (random 256-bit) |
| `PRELAUNCH_ACCESS_CODE` | Pre-launch gate; remove at launch |
| `RESEND_API_KEY` | Sending-only Resend key `joshuadavidacademy-site` |
| `RESEND_WEBHOOK_SECRET` | Signing secret of the Resend webhook → `/api/webhooks/resend` (delivered, delayed, bounced, complained) |
| `EMAIL_FROM` | `Joshua David Academy <hello@joshuadavidacademy.com>` |
| `STRIPE_SECRET_KEY` (+ publishable) | Added by a Stripe integration. **No `STRIPE_WEBHOOK_SECRET` yet**, so `canSell()` keeps Enroll hidden. |

Environment changes only take effect after a redeploy.

## Still to do

- Stripe: confirm the account and mode of the integration's key; create the
  webhook endpoint and set `STRIPE_WEBHOOK_SECRET`; later, live keys.
- Bunny Stream: library, keys and token auth; then the video security test.
- Sentry DSN and auth token.
- Resend Pro before the conference; raise Supabase email/sign-in limits.
- At launch: remove `PRELAUNCH_ACCESS_CODE` and redeploy.
- Revoke the temporary setup tokens (Supabase "JDA setup", Vercel "JDA setup",
  Resend "JDA setup") once setup is finished.
