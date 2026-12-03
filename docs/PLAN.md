# Joshua David Academy: build plan

Status: **for review, nothing built yet.** Schema: [`supabase/migrations/20261203000000_initial_schema.sql`](../supabase/migrations/20261203000000_initial_schema.sql). It has been applied to a local Postgres 16 and passes 80 RLS/access tests ([`supabase/tests/rls_test.sql`](../supabase/tests/rls_test.sql); run with `supabase/tests/run.sh`).

---

## 1. Where current docs contradict the spec

| # | Spec says | Current docs say | Change |
|---|---|---|---|
| 1 | `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase's migration guide: *"The legacy `anon` and `service_role` keys keep working until the end of 2026."* New keys are `sb_publishable_…` / `sb_secret_…`. | Use the new keys: `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`. Launching on Dec 29 with keys that stop working days later is not an option. |
| 2 | Next.js middleware | Next.js 16 renamed `middleware.ts` → `proxy.ts`. Supabase's Next.js guide now uses `proxy.ts` and `supabase.auth.getClaims()` for server-side checks. | Follow the current guide. |
| 3 | `BUNNY_WEBHOOK_SECRET` | Bunny Stream signs webhooks with **HMAC-SHA256 of the raw body, keyed with the library's Read-Only API key**, in the `X-BunnyStream-Signature` header (plus version/algorithm headers). There is no separate webhook secret. | Rename to `BUNNY_STREAM_READONLY_API_KEY`. Verify against the raw body before parsing. The handler then **re-fetches the video from Bunny's API** and never trusts the payload, so retries and out-of-order events are harmless. |
| 4 | "Turn on embed token authentication" locks down playback | Embed token auth protects **only the iframe player**. Direct URLs (`{pullzone}/{videoId}/playlist.m3u8`, MP4 fallbacks, captions, thumbnails) are protected by a **separate CDN token authentication** on the pull zone. Without it, anyone holding a video ID can fetch the HLS stream directly. | Enable **both**. A day-1 spike confirms the Bunny player still works with CDN token auth on: one third-party report says directory tokens misbehave on Stream pull zones. |
| 5 | Embed token formula | Bunny's token page: `SHA256_HEX(token_security_key + video_id + expiration)`. Their Android SDK page mentions HMAC-SHA256 instead. The docs disagree. | Test against a real library on day 1 and pin it with a known-vector unit test. |
| 6 | Stripe: `checkout.session.completed` | Stripe's fulfillment guide also uses `checkout.session.async_payment_succeeded` and checks `payment_status`. | Fulfill when `payment_status` is `paid` **or `no_payment_required`** (100%-off coupons). Handle `async_payment_succeeded` too, in case a delayed method is ever turned on. |

> **Verification gap:** this cloud environment blocks direct access to docs.bunny.net, docs.stripe.com, supabase.com and nextjs.org. The Supabase and Vercel rows were checked through their official doc-search tools. The Bunny and Stripe rows come from web search results quoting the official docs. Before writing each integration I'll re-check the exact page, which means allowing those hosts in the environment (one approval prompt for you).

## 2. Decisions I need from you (defaults are already in the schema)

1. **Sign-in on phones at the conference.** Magic links often open in a *different browser* than the one the person was buying in (Gmail's in-app browser, for example), so they land signed out. **Recommendation:** the same email also carries a **6-digit code** they can type in the same tab. It's still passwordless. Optionally, let conference buyers **pay first**: Stripe collects the email, the webhook creates the account and enrollment, then they sign in with the code. The spec currently says "must be signed in before checkout". OK to add the code? OK to allow pay-first?
2. **Refunds and disputes.** Default: a **full refund** or an **opened dispute** revokes access. A partial refund keeps access.
3. **Cover images.** Default: a **public** `covers` bucket. Signed URLs expire inside cached pages and break link-preview images. Everything else (PDFs, audio) stays private behind signed URLs. This is the one exception to guardrail 4.
4. **Free first lesson** requires a free account (that's the email capture). Trailers play without an account. OK?
5. **Search on locked lessons:** shows the lesson as locked, with a snippet from its *description*, never the transcript. Switch to a transcript teaser?
6. **Gift links** can be redeemed once by whoever opens them, not tied to the recipient's email. The buyer can resend, which rotates the code.
7. **Owner role:** add an `OWNER_EMAILS` env var. Roles are re-synced from `ADMIN_EMAILS`/`OWNER_EMAILS` on every sign-in, so removing an email demotes that person.
8. **Reflection answers** are private even from admins (journal-like). OK?

## 3. Audio-only mode: recommendation

Bunny has no audio-only output for ordinary uploads. Audio-only HLS playlists only exist for multi-audio uploads. **MP4 fallback** files (`play_{height}p.mp4`) could feed an `<audio>` element, but they carry video, so a phone downloads about 10× more data than needed. They also need CDN-token-signed URLs.

**Recommended:** a small local script (`scripts/extract-audio`) runs ffmpeg on each source file and produces a **mono AAC `.m4a` at about 64 kbps**, roughly 30 MB per hour. It uploads the file to the private `lesson-audio` bucket. Playback goes through a signed URL (valid for duration + a few hours) in a native `<audio>` element with the Media Session API, which gives lock-screen and car controls. Admins can also upload an existing audio file directly, since many sermons already exist as podcast audio. Until a lesson has audio, the toggle falls back to the lowest MP4 rendition. This needs Supabase **Pro**, because the Free plan caps uploads at 50 MB.

## 4. Changes to the starting data model

1. **`lessons` split into three tables.** RLS works on rows, not columns, so a single row can't show its title publicly while hiding its video ID.
   - `lessons`: the public outline (title, description, duration, free-preview flag).
   - `lesson_media`: `bunny_video_id`, `video_status`, `audio_path`. **Admins only.** Students never receive it. The server reads it with the secret key after `hasAccess`, then returns only a signed embed URL.
   - `lesson_transcripts`: the text and its `tsvector`, readable with access. `source = 'edited'` stops a later caption webhook from overwriting an admin's corrections.
2. **New `orders` table.** Money is separate from access. The checkout session ID's unique constraint lives here (the idempotency key). Refunds find the order by payment intent and revoke whatever it granted: the buyer's enrollment, a redeemed gift, group seats. It also powers revenue analytics, and `receipt_sent_at` makes receipt emails retry-safe.
3. **`stripe_catalog(course_id, stripe_account_id, livemode)` replaces `courses.stripe_product_id/price_id`.** Product and Price IDs from your test account don't exist in the ministry's live account. With this table, the first publish on the new account creates them automatically, so switching really is just env vars (guardrail 5).
4. **`enrollments`** gains:
   - `order_id`, `gift_id` and `group_license_id` for traceability
   - **`expires_at`**: null means lifetime. A future membership is one more branch in `has_course_access()` (guardrail 6).
   - `revoked_by` and `revoked_reason`
   - A partial unique index allowing one *active* enrollment per student per course
5. **`courses.status` adds `archived`**: hidden from the catalog, but buyers keep lifetime access. Also adds `is_featured` (for `/conference`), `currency` and `published_at`.
6. **`profiles`** gains `reminder_emails` (separate from marketing opt-in), `signup_source` (e.g. `conference`) and `last_active_at`/`last_reminder_sent_at` for the weekly reminder cron. Students can update only `full_name` and their two email preferences (column-level grants), never `role`.
7. **Progress is written only through RPCs** (`save_lesson_progress`, `set_lesson_complete`). These check access, clamp the position to the lesson's duration, apply the 90% rule and never un-complete a lesson.
8. **Questions**: the rate limit is enforced in the database (5 per hour, 20 per day). Public Q&A **never shows the asker's name**, and answers carry an `author_label` (default "Ministry Team").
9. **Certificates** keep a snapshot of the name and course title, use a random non-sequential number, and are checked publicly only through `verify_certificate()`, which never exposes the table.
10. **Gifts** store only a hash of the redeem code, plus the buyer's message and `notified_at`, so a failed email gets retried.
11. **Search** is one `search_catalog()` function: weighted course, lesson and transcript `tsvector`s, `ts_headline` snippets and a `locked` flag. It never returns draft content.

## 5. Access matrix (enforced by RLS, tested)

| Table | Anonymous | Student | Admin | Owner |
|---|---|---|---|---|
| courses / lessons (outline) | published | + archived ones they own | all (incl. drafts) | all |
| lesson_media (video IDs) | – | **never** | read | read |
| transcripts, resources, reflection prompts | – | lessons they can view | all | all |
| reflection_responses | – | own only (read/write) | **–** | **–** |
| enrollments, progress, certificates | – | own | all | all |
| questions / answers | – | own + public ones on lessons they can view | all | all |
| orders (revenue) | – | own receipts | **–** | all |
| gifts / group licenses | – | ones they bought or redeemed | all | all |
| stripe_events, stripe_catalog | – | – | – (server only) | – |

No table has insert/update/delete policies for admins. Every admin write goes through a server action that checks the role, then uses the secret key. Students can write only their reflections and questions (and progress through the RPCs).

## 6. Build schedule

**Phase 1: Dec 10 demo**

| Day | Work |
|---|---|
| Dec 3–4 | Scaffold: Next.js 16, Tailwind, Supabase SSR with `proxy.ts`, sign-in by magic link (+ code if approved), Resend SMTP, role sync, apply the migration, seed data, `.env.example`, RLS tests in CI. **Bunny spike:** token formula, CDN token + player, webhook signature. |
| Dec 5–6 | Admin: courses and lessons CRUD, reorder, publish, cover upload. Bunny create-video and TUS signature route. Browser uploader with progress bar and resume. Bunny webhook. PDFs (signed upload URLs straight to Storage). Reflection prompts. |
| Dec 7–8 | Lesson page: signed embed, player.js progress every 15 s and on pause/exit, resume, mark complete, lesson list with checkmarks, previous/next, study guides, reflections. Grant access by email. |
| Dec 9 | My Courses, Vercel deploy, full acceptance run with a real multi-GB upload and a phone. |

**Phase 2: Dec 22 launch**

| Day | Work |
|---|---|
| Dec 11–13 | Catalog and course pages, Stripe Checkout and webhooks, refunds, the success page that waits for the enrollment, Stripe product sync. |
| Dec 14–16 | Gifts, Q&A (with emails), all React Email templates, students admin page. |
| Dec 16–18 | Captions → transcripts and the transcript editor, `/search`, certificates and `/verify`. |
| Dec 18–20 | Audio mode (plain version), `/conference`, legal pages, PWA, Sentry, Open Graph images, reminder cron, announcement emails. |
| Dec 21–22 | Real-device acceptance (Apple Pay on iPhone, Google Pay on Android), then switch to the ministry's live keys. |

- **Dec 23–28:** buffer, then the "Study" visuals (bookshelf, turntable, wax seal) only if they're smooth. Otherwise the plain versions ship (the Dec 20 rule).
- **Early January (Phase 3):** group licenses, analytics, quizzes behind a flag.

**Tests:**
- RLS in Postgres (already set up)
- Webhook idempotency and access grants: replay, refund, then out-of-order events, using Stripe's test signature helper
- `hasAccess`
- Bunny token signing against known vectors
- Bunny webhook signature

## 7. What I need from you, and by when

| Needed | By | Why |
|---|---|---|
| Supabase project, **Pro** plan | Dec 4 | The Free plan pauses inactive projects and caps files at 50 MB. I can create it through the connected Supabase account if you want. |
| Vercel project, **Pro** plan | Dec 9 | The Hobby plan is for non-commercial use only. Selling courses requires Pro. |
| Bunny account + Stream library (I'll send exact settings) | Dec 4 | Blocks the upload/playback spike |
| Your Stripe test keys | Dec 10 | Phase 2 |
| **Ministry's Stripe account started now** | ASAP | Business verification can take days, and live keys are needed by Dec 22. |
| Resend account + **DNS access** for joshuadavidacademy.com | Dec 7 | Sign-in emails for the demo must not land in spam. |
| Approval to allow the API and docs hosts in this cloud environment | when I start | api.bunny.net, video.bunnycdn.com, api.stripe.com, the docs sites |

## 8. Reuse from `b2b-babysitting`

Same stack (Next 16.2, Supabase, Tailwind 4, Vitest, Playwright, Vercel, Resend). Files are adapted selectively, not copied wholesale.

| Take (adapt + rebrand) | From | Use here |
|---|---|---|
| 6-digit email-code sign-in (code first, link fallback, expired-link message, resend cooldown, rate-limit messages) | `components/launch/email-otp-sign-in.tsx`, `lib/launch/auth-errors.ts`, `supabase/templates/*`, `config.toml` OTP settings | Conference sign-in (decision 1). Swap its browser-only client for `@supabase/ssr` cookies. |
| PWA kit: manifest, privacy-safe service worker, install button with iPhone guide and **in-app browser detection** | `app/manifest.ts`, `public/sw.js`, `components/pwa/*`, `lib/pwa/install.ts`, `scripts/make-pwa-icons.cjs`, icon cache headers | Home-screen app. In-app detection matters for QR scans inside Instagram and Facebook. |
| Pre-launch access gate | `proxy.ts`, `lib/access/gate.ts`, `/access` | Keeps the Dec 10 demo private. Merged into the same `proxy.ts` as the Supabase session refresh. |
| SEO launch switch | `lib/seo.ts`, `robots.ts`, `sitemap.ts` | Hidden until launch |
| Resend transport (fetch, Idempotency-Key, sanitized errors) + `EMAIL_ENV` staging allowlist + flush route (kick + cron) | `lib/email/resend.ts`, `worker.ts`, `api/email/flush` | All transactional email |
| CI + E2E workflows, local-Supabase test harness, Mailpit code reader for Playwright, contrast test | `.github/workflows/*`, `tests/helpers/stack.ts`, `tests/e2e/helpers/mail.ts`, `tests/unit/design-contrast.test.ts` | Same test discipline from day 1 |
| UI primitives (48px buttons, focus rings, fields, cards, empty states), legal page, working rules | `components/ui/*`, `legal-page.tsx`, `.claude/rules/*` | Re-tokened to the warm palette at 18px |

- **Pattern only:** the email outbox (lease, backoff, dead letter, admin email log). Theirs is 1,240 lines tied to their event and command engine. Here it's a slim `email_outbox` table with a unique `(kind, dedupe_key)`.
- **Not reused:**
  - Their session model. The session lives only in the browser, but the academy's server must know the viewer to sign video tokens and gate pages.
  - Bookings, calendar and sitter domain code
  - Orange branding

## 9. Visual direction (from the Dec 3 mockup)

This mockup replaces the earlier wood-and-leather idea. The look is **golden-hour landscapes on cream**: warm, calm and reverent.

**Structure**
- **Wordmark:** stacked "JOSHUA DAVID ACADEMY".
- **Navigation:** Home · Library · Listen · Profile. On desktop it's a pill bar with search. On phones it's a bottom tab bar with labels under the icons, so older users aren't guessing at bare icons.
- **Home ("Your study")**:
  - A **Continue learning** hero: course title, "Lesson 4 of 12", a black **Resume** pill, and a progress ring (completed ÷ published lessons).
  - Two big-number tiles: **Lessons completed** and **Hours studied** (from `lesson_progress.watched_seconds`).
  - A **dark "Your library" panel** with tilted 3D covers.
- **Library:** courses as **stacked, tilted 3D slabs** on phones and a row of tilted covers on desktop. Tapping one opens the course. Reduced motion, or "View all", shows a plain grid.
- **Listen:** the turntable player. The cover art is the record label, the record spins while playing, and the tonearm follows progress. It sits on a full-bleed warm gradient taken from the course cover.

**Covers:** generated painterly gradient hills with the title set on top, in five themes (`courses.cover_theme`: gold, rose, sage, olive, dusk). Every course has a matching cover on day one with no designer needed. An uploaded image overrides it.

**Palette (starting values, contrast-tested in the build)**
- Cream page `#F3F0E8`
- Ink `#141311`
- Dark panel `#1A1815`
- Gold `#C9A35B`
- Rose-brown `#9A6A55`
- Sage `#8C9472`

**Type**
- A bold, tightly spaced grotesk for headlines, like the mockup's "Your study" (Inter Tight or similar).
- **Atkinson Hyperlegible Next** for body text, at 18px or larger.

**Changes from the mockup for the older audience**
1. **Player controls:** shuffle and repeat don't fit teaching, so they become **−15s / play-pause / +15s**, all large. Previous and next lesson move to a smaller row. A **speed** button (1×, 1.25×, 1.5×) is added.
2. **Keep the straight progress bar under the record**, as the mockup shows. It's the precise, accessible control. The tonearm mirrors it and can also be dragged.
3. **Small gray text and titles over gradients** get a scrim or darker color so they meet 4.5:1 contrast. Gray body text on cream is 18px or larger.
4. **The AirPlay button** only appears where the browser supports picking a speaker (Safari).
5. **Buying:** the mockup only shows owned courses. The **catalog** (courses for sale) becomes a second shelf in Library ("All courses") and the main home screen for signed-out visitors and conference traffic.
6. **The Listen tab appears once audio files exist** (Phase 2, around Dec 18–20). Before that, the bar shows only Home, Library and Profile.

The signature motion (3D slabs, spinning record) is added after checkout works. If it isn't smooth by Dec 20, the plain versions ship.
