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
| Video | Bunny Stream library "Joshua David Academy" (ID `832625`, no geo-replication) | Settings below. Bunny is **prepaid**: trial credit expires with the trial, so add funds (or turn on Automatic Recharge) before it ends or playback stops. |

## Bunny Stream library (set 2026-12-05 via the API, read back to confirm)

- Embed view token authentication **on** (`PlayerTokenAuthenticationEnabled`).
- Allowed referrers: `www.joshuadavidacademy.com`, `joshuadavidacademy.com`,
  `joshuadavidacademy.vercel.app`; requests with no referrer blocked.
- MP4 fallback **off**, direct play **off**.
- Webhook URL `https://www.joshuadavidacademy.com/api/webhooks/bunny`, signed with
  the library's Read-Only API key (the API also returns it as
  `WebhookSigningSecret`; same value).
- Player position memory off (our database owns resume position; the embed
  also passes `autoplay=false`, `rememberPosition=false`).
- MediaCage basic DRM **off** (free; not part of the approved plan).

### Video security test (2026-12-05, live library, 3 s test clip, since deleted)

| Request | Result |
| - | - |
| Embed, no token (referrer = our site) | 403 |
| Embed, forged token (future / past expiry) | 403 / 403 |
| Embed, no token, no referrer | 403 |
| MP4 `play_360p.mp4` (no referrer / our referrer) | 403 / 404 (no MP4s generated) |
| Original upload file | 403 |
| HLS playlist, no referrer / other site's referrer | 403 / 403 |
| HLS playlist and segment list, **spoofed** `Referer` of our site or the player | **200** |
| Bunny status webhooks → `/api/webhooks/bunny` (production) | Delivered (3) |

Not tested here: a correctly signed embed (the token key is write-only in
Vercel); confirm by playing the first real lesson. Webhook signature acceptance
is confirmed when an uploaded lesson turns Ready without "Check status".

**Known gap:** the referrer allow-list is only a header check, so someone who
holds a video's ID (visible in the embed URL to any student with access) can
fetch the HLS stream with a spoofed `Referer` and save it. Embed token auth
stops strangers from playing videos on other sites; it does not stop a paying
student from downloading. Options: MediaCage basic DRM (free) and/or CDN token
authentication on the files. Awaiting the owner's decision.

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
| `BUNNY_STREAM_LIBRARY_ID`, `BUNNY_STREAM_API_KEY`, `BUNNY_STREAM_READONLY_API_KEY` | From the library (API); production + preview |
| `BUNNY_STREAM_TOKEN_AUTH_KEY` | Library → Security → "Token authentication key" (added by the owner; a library-scoped API key can't read it) |
| `STRIPE_SECRET_KEY` (+ publishable) | Added by a Stripe integration. **No `STRIPE_WEBHOOK_SECRET` yet**, so `canSell()` keeps Enroll hidden. |

Environment changes only take effect after a redeploy.

## Still to do

- Stripe: confirm the account and mode of the integration's key; create the
  webhook endpoint and set `STRIPE_WEBHOOK_SECRET`; later, live keys.
- Bunny Stream: decide on MediaCage DRM / CDN token auth (known gap above);
  confirm signed playback and webhook with the first real lesson; add funds or
  Automatic Recharge before the trial ends.
- Sentry DSN and auth token.
- Resend Pro before the conference; raise Supabase email/sign-in limits.
- At launch: remove `PRELAUNCH_ACCESS_CODE` and redeploy.
- Revoke the temporary setup tokens (Supabase "JDA setup", Vercel "JDA setup",
  Resend "JDA setup", Bunny scoped key "JDA setup") once setup is finished.
