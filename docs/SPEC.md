# Joshua David Academy: revised specification

> **Status:** **approved for implementation (Dec 3, 2026)**, including the accepted review corrections and the final decisions Q1–Q9 (PLAN §2.1). This revises the original spec ([`SPEC_ORIGINAL.md`](SPEC_ORIGINAL.md)) to match the owner's final scope decisions. Where they conflict, this document wins. The decisions themselves, and the reasons, are in [`PLAN.md`](PLAN.md) §2.

Joshua David Academy (joshuadavidacademy.com) is an online learning academy for a pastor and evangelist's ministry. He has years of Bible teaching recorded as courses. People create an account, buy the courses they want, and study them at their own pace by watching or listening. The ministry's administrators create and publish courses, upload lesson material, answer students' questions and run the academy.

**The core experience:**
1. A person creates an account or signs in.
2. They browse the courses.
3. They buy a course.
4. The course appears in their personal library.
5. They watch, listen, reflect and complete it at their own pace.

It should feel premium, clean and easy, especially for older and less technical users. It must be built exceptionally well, but without speculative complexity.

## 1. Milestones

| Date | Milestone |
|---|---|
| **Dec 10, 2026** | Working demo. The ministry team signs in, uploads a lesson and builds their first course. A student account with granted access watches it. |
| **Dec 22, 2026** | Production launch target. Checkout works, the first courses are published, and all approved features are built. |
| **Dec 29, 2026** | Conference. People sign up and buy on their phones while he speaks. |

The phases set the order of work, not speed limits. Later work starts as soon as earlier work is done. Analytics, quizzes and the signature visuals are **not** deferred to January. There is **no** plain-design fallback rule.

## 2. Scope exclusions (not built now)

- Course gifting, gift purchase and redemption
- Church or group licenses, and seat allocation
- Subscriptions and memberships
- Multiple-instructor management
- A reusable content library shared across courses
- Multiple, independent access-entitlement systems
- Granular staff permissions (owner, editor and similar roles)
- From the original spec, still out of scope: community/forum, native app-store apps, live streaming

These may be considered later if there is a genuine need. Nothing is built now just because it might be needed.

## 3. Stack

- **Next.js 16** (App Router, `proxy.ts`) with TypeScript and Tailwind CSS 4, deployed on **Vercel Pro**. Hobby is limited to non-commercial use.
- **Supabase** (Pro):
  - Postgres with Row Level Security
  - Auth with **6-digit email codes only**
  - Storage
  - `@supabase/ssr` cookie sessions
  - New API keys (`sb_publishable_…`, `sb_secret_…`)
- **Bunny Stream** for video storage, encoding, secure playback and automatic captions.
- **Stripe Checkout** in `payment` mode: card, Apple Pay and Google Pay.
- **Resend** and **React Email** for all email, with one shared email design system.
- **Sentry** for errors. **Vercel Analytics** for traffic.
- **GitHub** for code, CI and pull requests.

**Check every third-party API against its current documentation, not memory.** If a doc contradicts this spec, raise it. Known contradictions are tracked in PLAN.md §1.

## 4. Guardrails (non-negotiable)

1. **Videos upload directly from the browser to Bunny** over TUS (`tus-js-client`). They never pass through a Next.js route. A server route only creates the Bunny video object and returns a short-lived upload signature, and only for an admin.
2. **Playback is locked down at two layers:**
   - Bunny **embed token authentication**, with allowed referrers limited to our domains.
   - Bunny **CDN token authentication** on the pull zone, protecting direct HLS/MP4/caption URLs.

   The server signs tokens only after checking access to that lesson. Tokens expire within a few hours. The server never sends a Bunny API key or token key to the client, or a video ID to a student who lacks access. This must be verified against a real Bunny library.
3. **Stripe webhooks grant access. The success page never does.**
   - Verify signatures and store processed event IDs.
   - Put a unique constraint on the checkout session ID.
   - Re-fetch current state from Stripe in each handler, so duplicate and out-of-order events converge.
   - Full refunds revoke access, and open disputes suspend it.
4. **RLS on every table.**
   - Students read only their own enrollments, orders, progress, reflections, quiz attempts and private questions.
   - Paid lesson data is reachable only with access.
   - Video IDs and audio paths are never readable by students.
   - Admin writes go through server code that re-checks the admin role in the database.
   - Storage is private except course covers, and private files are served through short-lived signed URLs.
5. **Nothing account-specific is hardcoded.** Development uses a Stripe test account. Production uses the ministry's own Stripe account, and switching is only a change of env vars. Product and Price IDs are stored per Stripe account and mode.
6. **Access is decided in one place:** `hasAccess(userId, courseId)`, backed by `enrollments` (with a `source` column). Pricing is one purchase per course, with lifetime access.
7. **Email failure never blocks fulfillment or access.** Emails are queued in the same transaction as the event that causes them and sent afterwards.
8. **Application admin access is not infrastructure access.** Being an admin in the app grants nothing in Supabase, Vercel, Stripe, Bunny, Resend or GitHub.

## 5. Users and roles

- **Student:** anyone who signs up. One permanent account per person, identified by email.
- **Administrator:** the ministry team. All administrators are equal, and there are no sub-roles. Administrators can:
  - Create, edit, publish and archive courses.
  - Create and reorder lessons, and upload video, audio, transcripts, study guides, reflection prompts and quizzes.
  - Manage students, and grant or revoke course access manually.
  - View orders and financial information, and issue refunds.
  - Manage Q&A, announcements and platform settings.
  - View analytics and the admin audit log.
  - Add or remove administrators.
- Roles live **in the database** and are managed in the app.
  - `ADMIN_BOOTSTRAP_EMAILS` can create the **first** admin, but only while the academy has no admin. It never overrides the database after that.
  - Removing an admin takes effect on their next request.
  - Students can never change roles.
  - The last admin cannot be removed or deleted.

## 6. Features

### Public
- **Homepage**, for signed-out visitors and conference traffic. It shows featured courses and leads into the catalog.
- **Course catalog**, mobile-first, presented as an interactive shelf with a "View all" grid.
- **Course detail pages:**
  - Cover, trailer, description and price
  - Lesson list with durations, with the free first lesson marked
  - "Buy", or "Continue" if the visitor already owns the course
- **Trailers** play without an account (signed embed).
- **The free first lesson** requires a free account. Signing up for it is the conference email capture.
- **Conference page** (`/conference`): featured courses, the conference promo code, and a free-lesson sign-up.
- **Sign in / sign up** with a 6-digit email code.
- **Checkout**, signed-in users only.
- **Certificate verification** at `/verify/[number]`.
- **Legal and support pages:** `/terms`, `/privacy`, `/refunds` (placeholder text to be replaced) and `/support` (contact email from settings).
- A 404 page, loading and error states, and Open Graph images for course pages.

### Student
- **Home ("Your study")**:
  - Continue-learning hero (course, "Lesson 4 of 12", Resume, progress ring)
  - Lessons completed and hours studied
  - The library panel
- **My Courses / Library**: each owned course appears once, as a dimensional book with its progress and "Continue".
- **Lesson page:**
  - Video player with signed embed, captions and speed
  - Progress saved every ~15 s and on pause/exit, and resume where you left off
  - Mark complete, lesson list with checkmarks, previous/next
  - Study guides (signed downloads), private reflections, quiz (when enabled), and Q&A
- **Audio-only listening** (when the lesson has a dedicated audio file):
  - Native `<audio>` with the Media Session API: background, lock-screen and car controls where supported.
  - When there is no audio file, the lesson clearly shows **"Audio-only version not available."** It can still be watched, and the video player is unaffected.
  - Switching between video and audio keeps the student's place.
  - Speed control and ±15 s. Position is shared with video: one progress record per lesson.
  - The **turntable** player.
- **Captions and transcripts:** captions in the player, and a readable transcript on the lesson page.
- **Search** (`/search`): courses, lessons and transcripts, with snippets. Locked lessons can appear, matched and summarized **only by their title and description**. Students with access search full transcripts. No draft or unpublished content ever appears.
- **Ministry Q&A:**
  - Ask on a lesson you can view, rate-limited.
  - Private between the student and the team by default.
  - Admins can publish a Q&A to everyone with access. Public Q&A never shows the asker's name or ID. Students see "your question" through an `is_mine` flag.
- **Quizzes:** optional multiple-choice checks per lesson, graded on the server. They never gate completion.
- **Progress and completion:**
  - A lesson is complete at 90% watched or listened, or when marked done.
  - A course is complete when every published lesson is complete.
- **Certificates:** a wax-seal reveal on completion, a PDF download, and a public verification number.
- **Account settings:** name, email (verified by code), and email preferences (study reminders, announcements). Unsubscribe links in those emails.
- **PWA:** installable, with a privacy-safe service worker that never caches signed-in pages or media.

### Administration (`/admin`)
- **Dashboard:**
  - Recent sales and items needing attention (open questions, orders flagged for review, failed emails, videos still processing)
- **Courses:**
  - Create and edit: title, slug, description, price, cover image or generated cover theme, trailer, featured flag
  - Course identity: front cover (2:3), optional spine and back cover images, and a signature colour (suggested from the cover) for the course page background
  - Publish and archive; reorder lessons
- **Lessons:**
  - Create, edit and reorder lessons, and unpublish them.
  - Delete a lesson only if no student has history on it.
  - Video upload with a progress bar, resume and processing status.
  - Audio: an optional, separately uploaded file (exported from Premiere Pro). It can be added, replaced or removed at any time, including after publishing. There is no automatic extraction from video. Missing audio never blocks publishing or watching.
  - Transcripts: auto from captions, with an editor.
  - Study guides (PDF), reflection prompts, quiz builder.
- **Students:** search, view their enrollments and progress (never their reflections), grant complimentary or scholarship access, revoke access.
- **Orders and finance:** orders, refunds (full or partial, from the admin), disputes, orders flagged for review.
- **Q&A inbox:** answer, make public, close.
- **Certificates:** list, correct the printed name, revoke.
- **Analytics:**
  - Revenue and enrollments by course over time, by source (purchase / coupon / complimentary / scholarship)
  - Completion rate per course, and per-lesson drop-off
  - Open questions
- **Announcements:** compose and send to opted-in students, with optional course link.
- **Administrators:** add or remove admins (with last-admin protection).
- **Settings:** quizzes on/off, support email, conference promo code. Secrets are never stored here.
- **Audit log:** read-only list of privileged actions.

### Email (React Email, one shared design system)
| Email | To | Trigger |
|---|---|---|
| Sign-in code | user | sign in / sign up (sent by Supabase Auth through Resend SMTP) |
| Purchase receipt + enrolled | buyer | paid order fulfilled |
| Enrollment confirmation | student | complimentary/scholarship grant |
| Refund processed | buyer | refund amount increases |
| New question | each admin | question asked |
| Answer posted | asker | admin answers |
| Course completed + certificate | student | certificate issued |
| Study reminder | student | weekly at most; inactive 7+ days with an unfinished course; opt-out |
| Announcement | opted-in students | admin sends |

Delivery is tracked through Resend webhooks. Sends are retry-safe (dedupe key plus provider idempotency key). Preferences are re-checked at send time. Unsubscribe links appear where required.

## 7. Design

**Direction:** the approved mockups and reference images. The academy should feel:
- Clean, modern, premium and intentional
- Editorial, with large confident headings and numbers
- Generous with whitespace, using restrained golden-hour gradients
- Warm off-white and dark surfaces
- Pill controls and rounded cards

It is **not** a generic LMS, and **not** rustic: no heavy wood or leather textures, no ornament, no clutter.

**Signature experiences, fully built:**
- An interactive **dimensional bookshelf** with **physical-inspired course books**
- **Book-opening** into the course page
- A **turntable** audio player: the record spins and eases to a stop, and the tonearm mirrors progress and can be dragged to seek
- Animated playback and progress indicators
- A **wax-seal certificate reveal**

They work on desktop, tablet and phone, and run smoothly (target 60 fps) on a mid-range Android phone.

**Accessibility (older audience):**
- 18px+ body text and 4.5:1 contrast
- 44–48px tap targets
- Plain words ("Continue watching")
- Semantic HTML, keyboard access, visible focus, captions and alt text
- **Every animation has a `prefers-reduced-motion` alternative** and a "View all" grid
- Interactive controls (player buttons, checkout, forms) are never animated in a way that delays or moves them

## 8. Acceptance criteria

**Dec 10 demo**
- An admin uploads a real multi-GB lesson from a laptop. The upload survives a network interruption and resumes, and the status reaches *ready*.
- A student with granted access watches on a phone, leaves, and resumes at the same spot.
- A signed-out user and a user without access cannot play the video or obtain its ID.
- A copied embed URL fails once the token expires or the referrer does not match.
- A direct HLS/MP4 URL without a valid CDN token fails.

**Dec 22 launch**
- A test-mode purchase on an iPhone (Apple Pay) and an Android phone (Google Pay) grants access within seconds.
- Replaying a webhook creates no duplicate.
- A full refund removes access and a partial refund keeps it.
- An open dispute suspends access, and a won dispute restores it.
- A coupon applies.
- Buying a course you already own is refused.
- A repurchase after a refund restores previous progress.
- A question round-trips with both emails.
- Search finds a spoken phrase for an owner, and finds nothing from a locked transcript for anyone else.
- Removing an admin blocks their next admin request. The last admin cannot be removed.
- Admin screens never show reflections.
- Audio keeps playing with the screen locked on iPhone and Android, and lock-screen controls work.
- Quizzes grade on the server. The answer key never reaches the browser.
- The signature visuals pass a reduced-motion check and a mid-range Android performance check.
- Automated accessibility checks (axe) and contrast tests pass.

## 9. How to work

- Planning first. The schema and plan go through an independent review (Grok), and **no application code is written until the reviewed plan is approved**.
- Then build in phase order: commit after each working feature, and open a PR per phase.
- Tests for the riskiest parts:
  - RLS and access (no cross-student or locked-lesson reads)
  - `hasAccess`
  - Webhook idempotency, ordering, refunds and disputes
  - Admin authorization
  - Bunny token and webhook signing against known vectors
  - Concurrency on fulfillment and admin changes
- Keep a `README.md` with setup for Supabase, Bunny, Stripe and Resend, and the full env var list.
- Flag anything unclear or risky. Never silently guess on payments, access or video security.

## 10. Environment variables

```
NEXT_PUBLIC_SITE_URL=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=     # sb_publishable_…
SUPABASE_SECRET_KEY=                      # sb_secret_… (server only)
ADMIN_BOOTSTRAP_EMAILS=                   # first admin only; ignored once an admin exists
BUNNY_STREAM_LIBRARY_ID=
BUNNY_STREAM_API_KEY=                     # server only: create videos, sign TUS uploads
BUNNY_STREAM_READONLY_API_KEY=            # verifies Bunny webhook signatures
BUNNY_STREAM_TOKEN_KEY=                   # embed token authentication
BUNNY_CDN_TOKEN_KEY=                      # pull-zone token authentication (direct URLs)
BUNNY_STREAM_CDN_HOSTNAME=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
RESEND_API_KEY=
RESEND_WEBHOOK_SECRET=                    # whsec_… (Svix)
EMAIL_FROM=
EMAIL_LINK_SIGNING_SECRET=                # one-click unsubscribe tokens
SENTRY_DSN=
SENTRY_AUTH_TOKEN=                        # build-time source maps only
CRON_SECRET=
```

`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` from the original list is not needed, because hosted Checkout is a server-side redirect. It is kept only if Stripe.js is added later.
