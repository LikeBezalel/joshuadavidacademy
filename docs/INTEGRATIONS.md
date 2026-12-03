# Integrations — verified facts

Each third-party behaviour the code relies on, checked against the provider's
official documentation on the date shown. **Verified** = read in current docs.
**Live-tested** = exercised against the real service (needs accounts/keys;
pending until the ministry's accounts exist). Anything not verified is marked
**assumption** and must be checked before launch.

## Bunny Stream (verified 2026-12-03)

| Topic | What the docs say | Used in | Status |
| - | - | - | - |
| Embed URL | `https://player.mediadelivery.net/embed/{libraryId}/{videoId}` (the older `iframe.mediadelivery.net` host is not used in current docs) | `lib/bunny.ts` `signEmbedUrl` | Verified |
| Embed token | `token = SHA256_HEX(token_security_key + video_id + expires)`, `expires` = UNIX **seconds**; query params `token`, `expires`. The token key is the **Token authentication key** on the library's Security page (labelled "API key" but different from the library API key). Sign on the server only. | `signEmbedUrl` | Verified |
| Embed params | `autoplay` (default **true** — we pass `false`), `preload`, `t` (start time, seconds), `captions`, `rememberPosition` (we pass `false`: our DB owns position), `rememberSettings` | lesson player | Verified |
| Player events | Iframe speaks **player.js**. Events: `ready`, `play`, `pause`, `ended`, `seeked`, `timeupdate` `{seconds, duration}`, `progress`, `playbackratechange`, `error`. Methods: `play`, `pause`, `getCurrentTime`, `setCurrentTime`, `getDuration`, `setPlaybackRate` (npm build: `player.send({method:"setPlaybackRate", value})`). npm package `player.js` 0.1.0, no types. player.js never removes its window `message` listener — the docs' React component captures it via `playerjs.addEvent` and removes it on cleanup; we do the same. | `components/lesson/bunny-player.tsx` | Verified |
| Create video | `POST https://video.bunnycdn.com/library/{libraryId}/videos`, header `AccessKey: <library API key>`, JSON `{title, collectionId?, thumbnailTime?}` → video object with `guid` | admin upload | Verified |
| TUS upload | Endpoint `https://video.bunnycdn.com/tusupload`. Headers `AuthorizationSignature`, `AuthorizationExpire` (UNIX s), `LibraryId`, `VideoId`. Signature `SHA256_HEX(library_id + api_key + expiration + video_id)`, server-side. Metadata `filetype` (required), `title` (required). 401 = signature/header mismatch; 400 = expired or bad LibraryId. Docs warn to put the create+sign route behind auth and check the caller owns the video ID before re-signing. | `lib/bunny.ts` `signTusUpload`, admin upload action | Verified |
| Get video | `GET /library/{libraryId}/videos/{videoId}` → `length` (int, seconds), `status`, `encodeProgress`, `availableResolutions`, `hasMP4Fallback`, `thumbnailFileName`. **`status` here is VideoModelStatus, a different enum from webhooks:** 0 Created, 1 Uploaded, 2 Processing, 3 Transcoding, **4 Finished**, 5 Error, 6 UploadFailed, 7 JitSegmenting, 8 JitPlaylistsCreated. | webhook handler, admin "Check status" (`statusFromVideo`) | Verified |
| Delete video | `DELETE /library/{libraryId}/videos/{videoId}` | replacing a lesson video | Verified |
| Webhook payload | POST JSON `{IsLiveStreamWebhook, VideoLibraryId, VideoGuid, Status, EventId, Timestamp, Reason?}`. Switch on numeric `Status`: 0 Queued, 1 Processing, 2 Encoding, **3 Finished**, **4 Resolution finished (first one = playable)**, **5 Failed**, 6–8 presigned upload started/finished/failed, 9–13 AI features, 32 VideoDeleted, 33 SmartGenerationFailed. | `app/api/webhooks/bunny/route.ts` | Verified |
| Webhook delivery | Retries on network error/timeout/408/429/5xx at 30 s, 2 m, 10 m, 30 m, 1 h, 2 h; other 4xx not retried. Same body (same `EventId`/`Timestamp`) on retries. **Deliveries can arrive out of order — order by `Timestamp`.** Respond 2xx quickly. | webhook handler (ignores events older than `lesson_media.video_event_at`) | Verified |
| Webhook signature | Headers `X-BunnyStream-Signature-Version: v1`, `X-BunnyStream-Signature-Algorithm: hmac-sha256`, `X-BunnyStream-Signature: <lowercase hex>`. `HMAC-SHA256(raw body, library Read-Only API key)`; constant-time compare; never re-serialize the body. | `verifyBunnyWebhook` | Verified |
| MP4 fallback | `https://{pull_zone}.b-cdn.net/{videoId}/play_{height}p.mp4`; only for videos uploaded after enabling; 403s when token auth / direct-URL protection is on, "common on Apple devices". | — | Verified → **video-based listening fallback not built** (Q3: only if reliable without new infrastructure; it is not) |

Sources: bunny.net/docs/stream/token-authentication, /stream/embedding,
/stream/playback-api, /stream/player/react, /stream/player/signed-embeds,
/stream/tus-resumable-uploads, /stream/http-api, /stream/webhooks,
/stream/mp4-downloads, /api-reference/stream/manage-videos/{get,create,delete}-video.

**Bunny library settings to apply at setup** (ministry account): enable
Embed view token authentication; set Allowed referrers to the site domains;
disable "Direct URL file access"/MP4 fallback (not used); set the webhook URL
to `https://<site>/api/webhooks/bunny`; Player tab: autoplay off.

## Supabase Auth: email change (verified + live-tested 2026-12-03)

| Topic | What the docs / source say | Used in | Status |
| - | - | - | - |
| Secure Email Change | With it on, `updateUser({ email })` sends **two** codes: one to the current address, one to the new one (Send Email Hook docs). Each is verified with `verifyOtp({ email, token, type: "email_change" })` using the address it was sent to. | `components/account/account-forms.tsx` | Verified |
| Both codes required — **only with email confirmations on** | Auth v2.193.0 `internal/api/verify.go` `emailChangeVerify`: the two-step check runs only when `!Mailer.Autoconfirm && SecureEmailChangeEnabled`. With **Confirm email off** (autoconfirm), *either* code alone completes the change. Live-tested both ways on the local stack: off → one code changed the email; on → first code returns no session and leaves the email unchanged, second completes it (either order). | `supabase/config.toml` `enable_confirmations = true` | Verified in source + live-tested; E2E `tests/e2e/account.spec.ts` asserts one code is not enough |
| Effect on sign-in | With confirmations on, a brand-new user's first code arrives in the **Confirm signup** template; `verifyOtp({ type: "email" })` accepts it. Our template is code-only like the sign-in one. | `components/auth/code-sign-in.tsx` | Live-tested (auth E2E passes) |

Sources: supabase.com/docs/guides/auth/auth-hooks/send-email-hook (email
change token mapping), /docs/guides/auth/auth-email-templates,
github.com/supabase/auth v2.193.0 internal/api/verify.go.

**Supabase project setup (each environment):** Authentication → Sign In /
Providers → Email: **Confirm email ON** and **Secure email change ON** (both
required for Q9), OTP length 6, expiry 600 s; paste the code-only templates
from `supabase/templates/` (Magic Link, Confirm signup, Change email,
Reauthentication).

## Supabase Storage uploads (verified 2026-12-03)

| Topic | What the docs say | Used in | Status |
| - | - | - | - |
| Standard vs resumable | Standard uploads work up to 5 GB but TUS resumable is recommended above 6 MB. | audio (≤500 MB) and PDFs (≤50 MB) use TUS; covers (≤10 MB) use `uploadToSignedUrl` | Verified |
| TUS settings | `chunkSize` must be exactly 6 MB; metadata `bucketName`, `objectName`, `contentType`, `cacheControl`; upload URLs valid up to 24 h; use the direct `<ref>.storage.supabase.co` host for large files in production. | `lib/upload-client.ts` | Verified |
| Presigned resumable | Server calls `createSignedUploadUrl(path)`; browser sends the token in `x-signature` (plus `apikey`) to `<project>/storage/v1/upload/resumable/sign` (official signed-Uppy example). No user JWT or secret key reaches the browser. | `app/admin/lessons/actions.ts` `signedStorageUpload` | Verified + **live-tested on local stack**: 13 MB file in 6 MB chunks; the token was rejected (400) for any other object path |
| Revocation | Individual signed URLs can't be revoked; rotating the URL signing key revokes all. | — | Verified |

Sources: supabase.com/docs/guides/storage/uploads/resumable-uploads,
/standard-uploads; github.com/supabase/supabase examples/storage/resumable-upload-signed-uppy.

## Stripe (verified 2026-12-03)

SDK `stripe` 23.2.0 pins API version **2026-11-18.endive**. "Validated" below =
our real request code was run against the official `stripe/stripe-mock`
image (validates requests against Stripe's OpenAPI spec for that version):
`tests/integration/stripe-requests.test.ts`.

| Topic | What the docs say | Used in | Status |
| - | - | - | - |
| Card-only Checkout | **`payment_method_types` no longer exists on Checkout Session create** in this API version; use `allowed_payment_method_types: ['card']` (a filter on the dynamically eligible methods). stripe-mock rejects `payment_method_types`. Apple Pay / Google Pay are card wallets. | `lib/payments/checkout.ts` | Verified + validated (this corrects PLAN §4.3, which named the old parameter) |
| Session create params | `mode`, `line_items`, `client_reference_id` (≤200 chars), `metadata`, `customer_email`, `allow_promotion_codes`, `expires_at` (**30 min–24 h** after creation), `success_url` with `{CHECKOUT_SESSION_ID}`, `cancel_url`, `payment_intent_data.metadata` | checkout | Verified + validated |
| Idempotency | v1 POSTs accept keys ≤255 chars; the saved response (even a 500) is replayed; keys pruned after ≥24 h; **parameters must match** or Stripe errors; concurrent-conflict and validation failures aren't saved and can be retried; **don't put personal identifiers in keys**. | checkout key = SHA-256 of user+course+price+10-min window; `expires_at` derived from the window | Verified + validated |
| Fulfilment | Retrieve the session with `line_items` expanded; fulfil when `payment_status` ≠ `unpaid` (`paid` / `no_payment_required`); fulfilment may run multiple times **concurrently** for one session; handle `checkout.session.async_payment_succeeded`/`_failed`. Stripe also suggests fulfilling from the landing page — **not done**: by our rule only webhooks (and reconciliation) grant access; the success page only polls. Checkout waits up to 10 s for the `checkout.session.completed` webhook before redirecting. | `lib/payments/webhook.ts`, success page | Verified |
| Adaptive Pricing | Session and PaymentIntent amounts/currency stay in the **integration currency**; the customer's local currency is in `presentment_details`. So the price-mismatch check is unaffected. | webhook mismatch check | Verified |
| Event payloads | `charge.refunded` → Charge; **`charge.refund.updated`, `refund.updated`, `refund.failed` → Refund** (resolve via `refund.charge`); `charge.dispute.*` → Dispute. | `handleEvent` | Verified |
| Dispute statuses | `warning_needs_response`, `warning_under_review`, `warning_closed`, `needs_response`, `under_review`, `appeal_needs_response`, `appeal_under_review`, `won`, `lost`, `prevented` — matches `apply_dispute_state` | DB | Verified |
| Webhook signature | `stripe.webhooks.constructEvent(rawBody, Stripe-Signature, endpointSecret)` on the raw text body | `app/api/stripe/webhook/route.ts` | Verified (SDK) |
| Promotion code lookup | `promotionCodes.list({ code, limit, expand: ['data.promotion.coupon'] })`; in this API version the coupon sits under `promotion.coupon` (not top-level `coupon`). Used only to check the admin's conference code exists and is active before saving it. | `lib/payments/promo.ts`, admin settings | Verified (SDK types) + validated |
| Other payments on the account | Not from docs — design choice: academy sessions and PaymentIntents carry `metadata.course_id`; events without it (e.g. donations) are acknowledged and ignored instead of retried for 3 days. | webhook, reconcile | Design |

Sources: docs.stripe.com/checkout/fulfillment?ui=full-page,
/api/checkout/sessions/create, /api/checkout/sessions/object,
/api/idempotent_requests, /api/disputes/object, /api/events/types,
/payments/currencies/localize-prices/adaptive-pricing.

**Stripe account setup** (ministry account, per mode): webhook endpoint
`https://<site>/api/stripe/webhook` subscribed to exactly
`checkout.session.completed`, `checkout.session.async_payment_succeeded`,
`checkout.session.async_payment_failed`, `charge.refunded`,
`charge.refund.updated`, `refund.updated`, `refund.failed`,
`charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed`;
turn **off** Stripe's automatic customer receipts (we send one combined
receipt, Q8); create promotion codes in the Dashboard; set the statement
descriptor.

## Vercel Cron (verified 2026-12-03)

| Topic | What the docs say | Used in | Status |
| - | - | - | - |
| Auth | Set `CRON_SECRET` (≥16 random letters/digits); Vercel sends `Authorization: Bearer <CRON_SECRET>`. | `lib/cron-auth.ts` | Verified |
| Schedules | `vercel.json` `crons: [{path, schedule}]`, UTC. **Hobby: once per day only; Pro: per minute.** Crons run only on **production** deployments, not previews. | `vercel.json`: reconcile `*/15 * * * *`, emails `* * * * *`, study reminders `7 15 * * *` (10:07 a.m. Eastern in winter, 11:07 in summer, since cron is UTC) | Verified — needs Vercel Pro (already in the approved budget); staging (preview) won't run crons |

Sources: vercel.com/docs/cron-jobs/manage-cron-jobs, /cron-jobs/usage-and-pricing, /cron-jobs/quickstart.

## Resend (verified 2026-12-03)

SDK `resend` 6.41.0 (exact pin). Email is sent only by the outbox worker
(`lib/email/outbox.ts`); database triggers queue rows in `email_outbox`, so a
send failure never rolls back a purchase, grant or answer.

| Topic | What the docs say | Used in | Status |
| - | - | - | - |
| Send | `resend.emails.send({from, to, subject, html, text, headers, tags}, { idempotencyKey })` | `resendSender()` | Verified |
| Idempotency | Keys ≤256 chars, honoured for **24 h**; same key + same payload returns the original result; `409 concurrent_idempotent_requests` while the first is in flight. | key `jda-email/<outbox id>` (no personal data) | Verified + unit-checked (`tests/integration/email-outbox.test.ts`) |
| Rate limit | **10 requests/second per team** (default); `429 rate_limit_exceeded`; daily/monthly quota also returns 429. | worker paces sends at 125 ms (8/s); 429/409/5xx re-queue with backoff, other 4xx fail permanently | Verified |
| Webhooks | Svix-signed: headers `svix-id`, `svix-timestamp`, `svix-signature`; verify with `resend.webhooks.verify({payload: rawBody, headers: {id, timestamp, signature}, webhookSecret})` on the **raw** body. Events used: `email.delivered`, `email.delivery_delayed`, `email.bounced`, `email.complained`; `data.email_id` = the id returned by send. | `app/api/webhooks/resend/route.ts` → `record_email_delivery` | Verified |
| One-click unsubscribe | RFC 8058: `List-Unsubscribe: <https://…>` + `List-Unsubscribe-Post: List-Unsubscribe=One-Click`; the POST must work without a session. GET only shows a confirm page (link scanners prefetch). | announcements + study reminders; `app/api/unsubscribe/route.ts` | Verified |

Local development: with no `RESEND_API_KEY`, the worker delivers to the local
Mailpit (`http://127.0.0.1:54324`) instead — live-tested in the integration
suite (render → send → Mailpit search → status `sent`).

Sources: resend.com/docs/api-reference/emails/send-email,
/dashboard/emails/idempotency-keys, /api-reference/rate-limit,
/api-reference/errors, /dashboard/webhooks/verify-webhooks-requests,
/dashboard/webhooks/event-types.

**Resend account setup** (ministry account, Pro $20/mo — approved): verify the
sending domain (SPF/DKIM DNS records on joshuadavidacademy.com, and a DMARC
record); set `EMAIL_FROM`; create an API key with **sending access only**;
add a webhook to `https://<site>/api/webhooks/resend` for the four events
above and put its signing secret in `RESEND_WEBHOOK_SECRET`. Set
`EMAIL_LINK_SIGNING_SECRET` (random, ≥32 chars) so unsubscribe links survive a
Supabase key rotation. On **staging**, set `EMAIL_ALLOWLIST` (addresses or
`@domain`s): mail to anyone else is marked `suppressed` and never sent. Vercel cron `/api/cron/emails` runs every minute
(Pro) as the safety net; requests that queue mail also kick the worker
immediately via `after()`.

## Certificate PDF (pdf-lib, tested 2026-12-03)

| Topic | Finding | Used in | Status |
| - | - | - | - |
| Custom fonts | pdf-lib 1.17.1 embeds TTF/OTF only through `@pdf-lib/fontkit` 1.1.1 (`doc.registerFontkit`). | `lib/certificate/pdf.ts` | Tested |
| Subsetting bug | `embedFont(bytes, { subset: true })` **drops most glyphs** from the Inter Tight static instances (rendered "Cert   te C   et"). Atkinson subsets correctly. Fix: Inter Tight is embedded whole, after trimming the font files themselves with fontTools to Latin, Latin Extended, Vietnamese, Greek, Cyrillic and punctuation (PDF ≈ 190 KB). | same | Tested (rendered to PNG and inspected) |
| Script coverage | Names in other scripts (e.g. Korean, Arabic) have no glyphs in these fonts. The HTML certificate (browser font fallback) is always correct; `unsupported()` reports missing characters. | — | Known limit; revisit if the ministry serves such students |
| Deployment | Fonts are read from disk at runtime; `outputFileTracingIncludes` adds `lib/certificate/fonts/**` to the `/certificates/*/pdf` trace. | `next.config.ts` | Verified in `next build` output (`route.js.nft.json`) |

## Sentry (verified 2026-12-03)

`@sentry/nextjs` **11.14.0** (pinned; released 2026-11-17, peer range includes Next 16).
Sources: docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup,
/configuration/build, /configuration/options, /session-replay/privacy, and the
SDK's own type definitions.

| Topic | What the docs / SDK say | Used in | Status |
| - | - | - | - |
| Files (App Router, Turbopack) | `instrumentation-client.ts` (exports `onRouterTransitionStart = captureRouterTransitionStart`), `sentry.server.config.ts`, `sentry.edge.config.ts`, `instrumentation.ts` (`register()` imports by `NEXT_RUNTIME`; `onRequestError = captureRequestError`, Next 15+), `app/global-error.tsx` | repo root, `app/global-error.tsx` | Verified |
| **Default data collection (v11)** | `dataCollection` defaults to **collecting** user info, cookies, request/response headers, HTTP bodies and query parameters (`sendDefaultPii` is deprecated). | `lib/sentry-options.ts` turns every one off and `beforeSend` strips request data, cookies, headers, query strings, user and console/input breadcrumbs | Verified (types) + **live-tested**: a production build sending to a local capture server; the event had no query, cookie, header, user, IP or email |
| Session Replay | Opt-in (`replayIntegration`), masks text/inputs/media by default | **Not enabled**: students' screens are never recorded | Verified |
| Tracing | `tracesSampleRate` | `0`: errors only (URLs carry search queries; also saves quota) | Design |
| Source maps | Uploaded automatically during a production build **only if an auth token is detected**; `deleteSourcemapsAfterUpload` keeps them off the public site. `tunnelRoute` is deprecated. | `next.config.ts` `withSentryConfig` | Verified (SDK types) |
| Caught errors | Errors we catch (webhooks, crons, admin actions, checkout, outbox) never reach `onRequestError` | `lib/observability.ts` `reportError()` (ids only as context) | Design |

**Sentry account setup:** create a Next.js project; set `NEXT_PUBLIC_SENTRY_DSN`
(not secret) in Vercel for Production (and Preview if wanted), plus
`SENTRY_ORG`, `SENTRY_PROJECT` and the secret `SENTRY_AUTH_TOKEN` for source
maps. Alert rule: any new issue, and any event tagged `where:stripe webhook`,
to the owner's phone (Sentry mobile app or email→SMS) before Dec 27. Free
(Developer) tier is the plan (PLAN §9); confirm its current quota when
creating the account. After setup, trigger a test error on staging and check
the event in Sentry shows no cookies, headers or request bodies.

## Share images (Next.js `opengraph-image`, verified 2026-12-03)

Source: the bundled Next 16 docs (`01-app/03-api-reference/03-file-conventions/01-metadata/opengraph-image.md`, `04-functions/image-response.md`, `generate-metadata.md`).

| Topic | What the docs say | Used in | Status |
| - | - | - | - |
| File convention | `opengraph-image.tsx` exports `alt`, `size`, `contentType` and a default function returning `ImageResponse` (`next/og`); `params` is a Promise. Next adds `og:image` (+ width/height/type/alt) and `twitter:image` tags. | `app/opengraph-image.tsx` (site-wide, prerendered), `app/(public)/courses/[slug]/opengraph-image.tsx` (per course, on demand) | Verified (tags checked in `tests/e2e/share-images.spec.ts`) |
| Priority | File-based metadata overrides `openGraph.images` from `generateMetadata`. | the course page no longer sets `images` | Verified |
| Fonts | TTF/OTF/WOFF only (Satori), read with `readFile(join(process.cwd(), …))`. | `lib/og/share-card.tsx` reuses the certificate's Inter Tight and Atkinson | Verified; fonts appear in both routes' `route.js.nft.json` after `next build` |
| Images | Satori decodes PNG/JPEG; SVG via data URL. | Generated covers are drawn as an SVG data URL from the same seeded landscape as on-page art (`components/course/landscape.ts`); an uploaded cover is embedded when it's PNG/JPEG, otherwise the generated art is used | Tested (rendered and inspected) |
| Privacy | Uses `getSalesCourse` (published courses only). Unknown or draft slugs get a plain academy card, so the image never reveals whether a draft exists. | same | Tested |

Social platforms cache previews: after changing a course title or cover, re-scrape with the platform's debugger (e.g. Facebook Sharing Debugger) before sharing widely.
