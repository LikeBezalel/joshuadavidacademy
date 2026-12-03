# PART 8 — Official documentation and integration assumptions

The plan relies on the pages below.
- **Supabase rows:** checked on Dec 3, 2026 through Supabase's official doc search.
- **Stripe and Bunny rows:** checked through web search results quoting the official pages, because direct fetches to docs hosts were blocked in the development environment.
- **All other rows:** from the developer's knowledge, still to be verified.

URLs may have moved. Please verify the claims, not just the links.

| Area | Assumption the plan makes | Documentation |
|---|---|---|
| Supabase SSR | Next.js App Router uses `@supabase/ssr` cookie clients. Session refresh happens in `proxy.ts`. Server code uses `auth.getClaims()`. | https://supabase.com/docs/guides/auth/server-side/nextjs |
| Supabase API keys | `sb_publishable_…`/`sb_secret_…` replace legacy `anon`/`service_role` keys, which are being deprecated (no firm date found in the docs). The secret key bypasses RLS (role `service_role`). | https://supabase.com/docs/guides/api/api-keys |
| Supabase email OTP | `signInWithOtp` + `verifyOtp({type:'email'})`. A 6-digit code comes from `{{ .Token }}` in the email template. The default send interval and expiry are configurable, with a maximum of 1 day. New users are created unless `shouldCreateUser:false`. | https://supabase.com/docs/guides/auth/auth-email-passwordless |
| Supabase email templates | "Magic Link", "Confirm signup", "Change Email Address" and "Reauthentication" all need the code-only body. Secure email change sends a code to both the old and the new address. | https://supabase.com/docs/guides/auth/auth-email-templates |
| Supabase custom SMTP | Auth emails go through Resend SMTP. | https://supabase.com/docs/guides/auth/auth-smtp |
| Supabase Send Email Hook (alternative, Q1) | | https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook |
| Supabase Auth rate limits / CAPTCHA | OTP send and verify are limited per IP. Auth emails are limited per project per hour (adjustable; low by default with custom SMTP). `Sb-Forwarded-For` is honored only for secret-key requests, once enabled. So OTP calls run in the browser. | https://supabase.com/docs/guides/auth/rate-limits · https://supabase.com/docs/guides/auth/auth-captcha |
| Supabase default grants | New tables get no automatic grants for API roles, so the migration grants explicitly. | https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically · https://supabase.com/docs/guides/database/postgres/roles |
| Supabase JWT signing keys | `getClaims()` verifies locally with asymmetric signing keys. | https://supabase.com/docs/guides/auth/signing-keys |
| Supabase RLS & `SECURITY DEFINER` helpers | Policies call helper functions in a non-exposed `private` schema. Policy subqueries are themselves subject to RLS. Column-level `GRANT`s restrict readable and updatable columns. | https://supabase.com/docs/guides/database/postgres/row-level-security · https://supabase.com/docs/guides/database/database-advisors |
| Supabase Storage | Private buckets, signed URLs, signed upload URLs, per-bucket MIME and size limits. Free-plan upload limit is 50 MB. | https://supabase.com/docs/guides/storage/security/access-control · https://supabase.com/docs/guides/storage/uploads/file-limits |
| Supabase backups | Pro has daily backups. PITR is an add-on. | https://supabase.com/docs/guides/platform/backups |
| Next.js 16 | `middleware.ts` is renamed `proxy.ts`. | https://nextjs.org/docs/app/api-reference/file-conventions/proxy |
| Bunny TUS upload | Endpoint `https://video.bunnycdn.com/tusupload`. Headers `AuthorizationSignature = SHA256(library_id + api_key + expiration_time + video_id)`, `AuthorizationExpire`, `VideoId`, `LibraryId`. | https://docs.bunny.net/reference/tus-resumable-uploads |
| Bunny embed token auth | `token = SHA256_HEX(token_security_key + video_id + expiration)`. The iframe URL is `…/embed/{library}/{video}?token=…&expires=…`. An SDK page mentions HMAC instead (conflict; to be tested). | https://docs.bunny.net/docs/stream-embed-token-authentication |
| Bunny CDN token auth | Separate pull-zone token auth protects direct HLS/MP4/caption URLs. Use **Advanced** (SHA256) with `token_path=/{videoId}/` for HLS. Apple devices send no `Referer` on direct media. | https://docs.bunny.net/docs/cdn-token-authentication · https://bunny.net/docs/cdn/security/token-authentication/advanced.md |
| Bunny webhooks | HMAC-SHA256 of the raw body, keyed with the library's Read-Only API key, sent in `X-BunnyStream-Signature`. The handler re-fetches the video. | https://docs.bunny.net/docs/stream-webhook |
| Bunny player events | player.js for time updates, pause and ended. | https://docs.bunny.net/docs/playback-control-api |
| Bunny storage layout | Captions at `{pullzone}/{videoId}/captions/{lang}.vtt`. MP4 fallback at `play_{height}p.mp4`. No audio-only rendition for normal uploads. | https://docs.bunny.net/docs/stream-video-storage-structure |
| Stripe fulfillment | Handle `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Fulfill when `payment_status` is `paid` (or `no_payment_required`). Fulfillment must be idempotent. | https://docs.stripe.com/checkout/fulfillment |
| Stripe webhooks | Signature verification on the raw body. Retries for up to 3 days in live mode. Events can be duplicated and arrive out of order. | https://docs.stripe.com/webhooks |
| Stripe idempotency | Idempotency keys on create requests. A repeated key with different parameters is an error, so parameters (including `expires_at`) must be identical within a window. | https://docs.stripe.com/api/idempotent_requests |
| Stripe disputes | `status` ∈ warning_needs_response, warning_under_review, warning_closed, needs_response, under_review, won, lost, prevented, appeal_needs_response, appeal_under_review. Events are `charge.dispute.created`/`updated`/`closed`. | https://docs.stripe.com/api/disputes/object |
| Stripe refunds | `charge.refunded`, `charge.amount_refunded`, `charge.refund.updated` (failed refunds). | https://docs.stripe.com/refunds · https://docs.stripe.com/api/charges/object |
| Stripe Checkout options | `allow_promotion_codes`, `client_reference_id`, `expires_at` (30 min to 24 h), Apple Pay and Google Pay through Checkout. | https://docs.stripe.com/api/checkout/sessions/create · https://docs.stripe.com/payments/checkout/discounts |
| Resend | 10 requests/s per team; the free tier has a daily cap (reviewer-cited: 100/day). `Idempotency-Key` header on send (24 h). Webhooks are signed with Svix headers. Custom SMTP works for Supabase. | https://resend.com/docs/dashboard/emails/idempotency-keys · https://resend.com/docs/dashboard/webhooks/verify-webhooks-requests |
| React Email | Components render to HTML, which can be exported to static HTML for the Supabase template. | https://react.email/docs |
| Vercel Cron | Secured with `Authorization: Bearer CRON_SECRET`. Plan limits on frequency. | https://vercel.com/docs/cron-jobs |
| Vercel plans | Hobby is non-commercial only, so Pro is required. | https://vercel.com/docs/limits/fair-use-guidelines |
| Media Session API | Lock-screen and car controls. Browser and OS support varies (iOS background limits). | https://developer.mozilla.org/en-US/docs/Web/API/Media_Session_API |
| WCAG 2.2 | 4.5:1 contrast, target size, focus visible, reduced motion. | https://www.w3.org/TR/WCAG22/ |
