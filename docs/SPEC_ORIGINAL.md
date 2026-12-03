> **Original specification, saved verbatim (Dec 2026).** Superseded where it conflicts with [`SPEC.md`](SPEC.md) (the revised spec) and the final scope decisions recorded in [`PLAN.md`](PLAN.md). Kept for reference and for the independent review.

# Build: Joshua David Academy

You're building **Joshua David Academy** (joshuadavidacademy.com), an online learning academy for a pastor and evangelist's ministry. He has years of Bible teaching recorded as courses. People buy the courses they want and watch them here. His team uploads and manages the content and answers students' questions.

Treat this file as the spec. Before writing code, read it all, then send me (1) a short build plan and (2) the database schema with RLS policies. **Wait for my OK before you build.**

## Deadlines

| Date | Milestone |
|---|---|
| **Dec 10** | Demo. The ministry team signs in, uploads a lesson and builds their first course. A student account can watch it. |
| **Dec 22** | Fully live. Checkout works and the first courses are published. |
| **Dec 29–31** | Launch at a conference. People buy on their phones while he speaks. |
| **Early Jan** | Group licenses, analytics and quizzes. |

Build in the phase order below. Don't start a later phase until the earlier one works end to end.

## Stack

- **Next.js** (App Router) and TypeScript. Tailwind for styling. Deployed on **Vercel**.
- **Supabase** for Postgres, Auth (email magic link, no passwords) and Storage (study guide PDFs and images). Use `@supabase/ssr`.
- **Bunny Stream** for video storage, encoding, playback and automatic captions.
- **Stripe Checkout** for payments: card, Apple Pay and Google Pay.
- **Resend** and React Email for all email, including Supabase's auth emails through custom SMTP.
- **Sentry** for error monitoring. Vercel Analytics for traffic.

**Check every third-party API against its current documentation, not memory.** This applies especially to Bunny's TUS upload signature, embed token authentication, webhooks and caption endpoints, Stripe webhooks, and Supabase SSR auth. If a doc contradicts this spec, tell me.

## Non-negotiable guardrails

1. **Videos upload directly from the browser to Bunny** using TUS (`tus-js-client`). They never pass through a Next.js route, because sermon files are several GB. A server route only creates the Bunny video object and returns a short-lived upload signature.
2. **Playback is locked down.** Turn on Bunny embed token authentication and restrict the allowed referrers to our domains. Sign a token on the server only after checking that the user has access to that lesson. Tokens expire within a few hours. Never send a Bunny API key or token key to the client.
3. **Stripe webhooks grant access. The success page never does.** Verify webhook signatures. Make the handlers idempotent: store processed event IDs, and put a unique constraint on the checkout session ID. Refunds revoke access.
4. **RLS is on for every table.** Students read only their own enrollments, progress, reflections and private questions. Paid lesson data (video IDs, resources) is reachable only with access. Admin writes go through role-checked server code. Storage buckets are private and serve files through signed URLs.
5. **Nothing account-specific is hardcoded.** We build on my Stripe account in test mode. Live sales will go through the ministry's own Stripe account, so switching must be just a change of env vars.
6. **Check access in one place.** Write a single `hasAccess(userId, courseId)` function backed by an `enrollments` table with a `source` column. Pricing is currently one purchase per course with lifetime access, but a monthly all-access membership may come later, and it should be addable without a rewrite.

## Users and roles

- **Student**: anyone who signs up.
- **Admin**: the ministry team. They manage content, answer questions and grant access. Seed admins from an `ADMIN_EMAILS` env var.
- **Owner**: the same as admin, and can also see revenue.

## Data model (starting point; improve it and explain your changes)

- `profiles`: id, email, full_name, role, marketing_opt_in, created_at
- `courses`: id, slug, title, subtitle, description, cover_image_path, trailer_bunny_video_id, price_cents, stripe_product_id, stripe_price_id, status (draft/published), sort_order
- `lessons`: id, course_id, title, description, position, bunny_video_id, duration_seconds, video_status (uploading/processing/ready/failed), is_free_preview, audio_path, transcript_text, transcript_tsv (generated tsvector with a GIN index), published
- `lesson_resources`: id, lesson_id, title, storage_path, kind (study_guide/notes/other)
- `reflection_questions`: id, lesson_id, prompt, position
- `reflection_responses`: id, user_id, question_id, response, updated_at (private to the student)
- `enrollments`: id, user_id, course_id, source (purchase/coupon/gift/scholarship/group/admin/membership), stripe_checkout_session_id (unique), granted_by, created_at, revoked_at
- `lesson_progress`: user_id, lesson_id, last_position_seconds, max_position_seconds, completed_at. Primary key is (user_id, lesson_id). A lesson counts as complete at 90% watched or when the student marks it done.
- `questions`: id, lesson_id, user_id, body, is_public, status (open/answered), created_at
- `answers`: id, question_id, author_id, body, created_at
- `certificates`: id, user_id, course_id, certificate_number, issued_at
- `gifts`: id, purchaser_id, recipient_email, course_id, redeem_code, redeemed_by, redeemed_at, stripe_checkout_session_id
- `group_licenses`: id, purchaser_id, course_id, seats, join_code, stripe_checkout_session_id, plus `group_license_members` (Phase 3)
- `stripe_events`: id (Stripe event ID, primary key), type, processed_at

## Phase 1: Dec 10 demo

The admin side and a working student lesson page. No Stripe yet: admins grant access by hand.

- Project scaffold, Supabase client setup, magic link sign-in, roles, the full schema with RLS, seed data, and `.env.example`.
- **Admin area** (`/admin`):
  - Create, edit, reorder and publish courses and lessons.
  - Upload a cover image.
  - Upload a lesson video with a progress bar and resume support. It goes directly to Bunny as described above.
  - A Bunny webhook updates `video_status` and `duration_seconds` when encoding finishes.
  - Attach study guide PDFs to a lesson.
  - Add reflection questions.
  - Grant course access to a student by email (scholarships and the demo).
- **Student lesson page**:
  - Secure Bunny embed with a signed token.
  - Use the Bunny player's player.js events to save progress every ~15 seconds and on pause or exit, and to resume where the student left off.
  - Mark-complete, lesson list with checkmarks, previous/next buttons, study guide downloads and reflection questions.
- **My Courses**: each enrolled course with a progress bar and a "Continue" button.
- Deploy to Vercel. Use the custom domain if DNS is ready, otherwise a preview URL.

**Acceptance:** an admin uploads a real multi-GB lesson from a laptop and the upload completes. Video status changes to ready. A student with granted access watches it on a phone, leaves and resumes at the same spot. A signed-out user and a user without access cannot play the video or get its ID. Copying the embed URL elsewhere fails once the token expires or the referrer doesn't match.

## Phase 2: Dec 22 launch

- **Catalog and course pages**, mobile-first: cover, trailer or free preview lesson, description, lesson list with durations, price, and a Buy button.
- **Checkout**: Stripe Checkout in `payment` mode. Students must be signed in, with `client_reference_id` set to the user ID. Allow promotion codes (`allow_promotion_codes`) for coupons. Create or sync the Stripe Product and Price from the admin when a course is published.
  - Webhooks to handle: `checkout.session.completed` creates the enrollment, the gift or (in Phase 3) the group license. `charge.refunded` revokes access.
  - The success page waits for the enrollment to appear.
- **Gift purchases**: the buyer enters the recipient's email. The recipient gets a redeem link that creates their enrollment.
- **Lesson Q&A**: a question box on each lesson.
  - A new question emails the admins.
  - Admins answer from an inbox at `/admin/questions`, and the student gets an email.
  - Default is private between the student and the team. Admins can mark a Q&A as public so it shows on the lesson for everyone with access. Rate-limit new questions.
- **Completion certificates**: when every lesson is complete, the student can download a PDF certificate with their name, the course, the date and a certificate number. A public `/verify/[number]` page confirms it.
- **Captions and transcript search**:
  - Turn on Bunny auto-transcription (English). On the encode or caption webhook, fetch the captions and store plain text in `transcript_text`.
  - Admins can correct transcripts, since Bible names will come through wrong.
  - Captions show in the player.
  - A `/search` page does full-text search across course titles, lesson titles, descriptions and transcripts, with snippets. Results the user can't access show as locked and link to the course page.
- **Audio-only mode**: a toggle on the lesson page for listening in the car, which should keep playing with the phone screen locked where possible.
  - First research what Bunny offers, such as audio renditions or MP4 fallback.
  - If Bunny has nothing usable, propose a fallback. For example, a local script I run with ffmpeg that extracts an `.m4a` from each source file and uploads it to private storage, played through a signed URL.
  - Tell me your recommendation before building.
- **Emails** (Resend, React Email, all with unsubscribe links where required):
  - Magic link
  - Purchase receipt and welcome
  - Gift received
  - Question received (to admins)
  - Answer posted (to the student)
  - "Pick up where you left off" reminder, sent at most weekly through Vercel Cron to students inactive for 7+ days with unfinished courses
  - Admin-triggered "new course" announcement to opted-in students
- **Admin**: students list with their enrollments, and a revoke button.
- **Conference**:
  - A `/conference` landing page with the featured courses.
  - Support for a conference promo code.
  - A free first lesson that collects email sign-ups from people who aren't ready to buy.
- **Legal and polish**:
  - `/terms`, `/privacy` and `/refunds` pages with placeholder text I'll replace.
  - PWA manifest and icons so the site can be added to a home screen.
  - Sentry, Open Graph images for course pages, a 404 page, and loading and error states.

**Acceptance:** a full purchase in Stripe test mode on an iPhone (Apple Pay) and an Android phone (Google Pay) grants access within seconds. Replaying the webhook creates no duplicate. A refund removes access. A coupon applies. A gift redeems. A question round-trips with both emails sent. Search finds a phrase spoken in a lesson.

## Phase 3: Early January

- **Group or church licenses**: buy N seats of a course and get a join code or link for members. The buyer manages their seats.
- **Analytics for admins and the owner**:
  - Revenue and enrollments by course over time, with the sales source (direct, coupon, gift, group, scholarship)
  - Completion rate per course
  - Per-lesson drop-off, taken from `lesson_progress`
  - Count of open questions
- **Quizzes**: build multiple-choice quizzes per lesson behind a feature flag that is off by default. Reflection questions stay the main feature.

## Design

- **Mood**: warm, reverent and clear, not a startup SaaS look. Use placeholder branding for now. The ministry has a logo, thumbnails and photos, and I'll drop them in.
- **Audience**: many users are older and not very comfortable with technology.
  - 18px base text and high contrast.
  - Large tap targets.
  - Plain words: "Continue watching," not "Resume session."
  - No clutter.
- **Mobile-first.** Most conference purchases will happen on phones.
- **Accessibility**: semantic HTML, keyboard navigation, captions, visible focus states and alt text.

## Out of scope for now

- A community or forum area
- All-access membership (but keep it possible, see guardrail 6)
- Native App Store or Google Play apps
- Live streaming

## Open decisions (don't block on these)

- **Pricing model**: build per-course lifetime access unless I say otherwise.
- **Who is the legal seller** (the ministry or him personally): this only affects which Stripe keys go in production.
- **Refund policy wording.**
- **Whether Q&A is public by default**: build the `is_public` flag and default it to private.

## How to work

- Start with the plan and schema for my review, then build Phase 1.
- Commit after each working feature with clear messages, and open a PR for each phase.
- Write tests for the riskiest parts: webhook idempotency and access grants, `hasAccess`, the RLS policies (a student cannot read another student's data or locked lessons), and Bunny token signing.
- Keep a `README.md` with setup steps for Supabase, Bunny (library, token auth, referrers, webhook, transcription), Stripe (products, webhook endpoint, test cards) and Resend (domain DNS records), plus the full env var list.
- Tell me early if something in this spec is unclear or risky. Don't silently guess on anything involving payments, access or video security.

## Environment variables (expected)

```
NEXT_PUBLIC_SITE_URL=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
ADMIN_EMAILS=
BUNNY_STREAM_LIBRARY_ID=
BUNNY_STREAM_API_KEY=
BUNNY_STREAM_TOKEN_KEY=
BUNNY_STREAM_CDN_HOSTNAME=
BUNNY_WEBHOOK_SECRET=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=
RESEND_API_KEY=
EMAIL_FROM=
SENTRY_DSN=
CRON_SECRET=
```

## Signature UI: "The Study"
Concept: the app feels like a warm pastor's study (wood, leather, paper tones), built from physical objects that hold teaching. Calm and reverent, not flashy.
- Catalog: courses as 3D book spines on a shelf (CSS 3D + Framer Motion, scroll-snap). Tapping a spine pulls the book out and opens it into the course page.
- Audio mode: a record player. Course cover is the record label; the record spins while playing and eases to a stop on pause. The tonearm's angle maps to currentTime/duration, so it IS the progress bar; dragging it seeks.
- Audio mode uses a native <audio> element with the Media Session API (lock-screen and car controls, background play), not the video iframe.
- Large controls under the record: play/pause and 15-second back/forward. Big tap targets for older users.
- Certificate: a wax-sealed page reveal on course completion.
- Every animation has a plain fallback under prefers-reduced-motion, plus a "View all" grid. Never animate the course page, checkout or player controls.
- Must run at 60fps on a mid-range Android phone. Build the plain versions first; add the 3D and turntable after checkout works. If they aren't smooth by Dec 20, ship the plain versions and finish in January.