# Joshua David Academy — Independent Technical Review Package

> Self-contained. Paste this whole document into the reviewer. Parts: 1 Instructions · 2 Background · 3 Revised spec · 4 Build plan & architecture · 5 SQL migration · 6 Database tests · 7 Test results · 8 Documentation · 9 Response to the first review.

# PART 1 — Instructions for the reviewer

You are reviewing **Joshua David Academy**, a planned online course platform for a preaching ministry. You have no access to the repository or to prior conversations. Everything you need is in this document. **No application code exists yet.** What exists:
- a revised specification
- a build plan
- the actual proposed Postgres/Supabase SQL migration
- the actual database tests and their real output

All of them are reproduced verbatim below.

## Your role

Act as an independent, skeptical **senior software architect, database engineer, security engineer and product reviewer**. Your objective is to identify substantive problems **before implementation begins**. Review the proposed platform against its actual approved requirements (Part 3 and Part 4 §2).

## Evaluate

**Database architecture**
- Schema correctness, data integrity, relationships and constraints, indexes
- Concurrent operations
- Enrollment and progress management
- Whether the schema introduces unnecessary complexity
- Whether it adequately supports the approved scope

**Security**
- Authentication and session management
- RLS policies, privileged (`SECURITY DEFINER`) database functions, administrative authorization
- Privilege escalation
- Cross-student data leakage
- Private reflection confidentiality
- Protected transcript search
- Media access restrictions, file upload security
- Webhook signature verification
- Rate limiting
- Private data caching

**Payments**
- Successful checkout fulfillment
- Duplicate purchases, duplicate webhook delivery, out-of-order events, delayed payments
- Full and partial refunds, payment disputes
- Complimentary access
- Enrollment consistency
- Failed-fulfillment recovery
- Stripe-to-database reconciliation

**Infrastructure**
- Appropriateness of the chosen services
- Current official documentation and API compatibility
- Bunny video security, audio delivery
- Operational costs
- Backups and recovery
- Deployment reliability, production readiness

**Product completeness**
- Whether the student experience satisfies the approved requirements
- Whether administrators can operate the academy independently
- Whether any essential workflow is missing
- Accessibility and mobile usability
- Whether any proposed functionality is unnecessarily complicated

**Testing**
- Review the actual schema and the existing tests (Parts 5–7).
- Identify meaningful missing tests for security, concurrency, payment processing, authorization and failure recovery.
- **Do not assume that passing the existing tests (227 SQL checks + 14 concurrency checks after the first independent review; earlier drafts cited 175 + 6, and 80) establishes complete security.** The tests run against Supabase *stubs* on plain Postgres 16, not a real Supabase stack. See Part 4 §8 for their stated limits.

## Review constraints

- **Do not expand the approved product scope.**
- Do not recommend gifting, memberships, subscriptions, church or group licenses, or any other explicitly excluded functionality (Part 3 §2).
- Do not introduce reusable content libraries or multiple-entitlement systems.
- Do not introduce complex staff roles. Exactly two roles exist: Administrator and Student.
- Do not recommend speculative architecture for hypothetical future requirements.
- Do not remove approved features merely to reduce development effort.
- Do not simplify the approved visual experience.
- Prefer straightforward solutions.
- **Distinguish actual defects from hypothetical concerns and personal preferences.**
- Verify time-sensitive technical claims (Supabase, Next.js 16, Bunny Stream, Stripe, Resend, Vercel) against **current official documentation**, and provide source links. Part 8 lists the documentation the plan relies on. Part 4 §1 lists where the plan found the docs contradicting the original spec, and where verification was incomplete.
- **Do not claim to have executed tests or verified integrations unless you actually have.**

## Output format

For each substantive finding provide:

| Field | Content |
|---|---|
| **Finding ID** | e.g. `DB-01`, `SEC-03`, `PAY-02`, `INF-01`, `PROD-01`, `TEST-01` |
| **Severity** | Critical / High / Medium / Low |
| **Affected component** | |
| **Relevant section** | Function, table, policy, or plan/spec section, quoted where useful |
| **Explanation** | |
| **Concrete failure scenario** | Inputs and sequence leading to the wrong outcome |
| **Simplest recommended solution** | |
| **Required acceptance tests** | |
| **Supporting documentation** | Links, where applicable |

Conclude with:
1. Critical issues that must be resolved before implementation.
2. Necessary improvements.
3. Optional recommendations.
4. Any unnecessary complexity that should be removed.
5. Remaining decisions requiring the owner's input (see also the open questions Q1–Q8 in Part 4 §12; give a recommendation on each).
6. Final recommendation: **approved**, **approved with revisions**, or **not approved**.

## Where each required topic is

| # | Topic | Location |
|---|---|---|
| 1 | Project background and objectives | Part 2 |
| 2 | Complete revised product requirements | Part 3 (§1, §4–§7) |
| 3 | Explicit exclusions | Part 3 §2; Part 4 §5 "Removed" |
| 4 | Approved product decisions | Part 4 §2 |
| 5 | Technology stack | Part 3 §3, §10 |
| 6 | Technical architecture | Part 4 §4.1, §5 |
| 7 | Actual SQL schema (constraints, indexes, functions, triggers, RLS) | Part 5 |
| 8 | Actual database tests and results | Parts 6 and 7; Part 4 §8 |
| 9 | Authentication and authorization workflows | Part 4 §4.2 |
| 10 | Payment, enrollment and refund workflows | Part 4 §3, §4.3 |
| 11 | Media upload, storage and playback | Part 4 §4.4 |
| 12 | Student and administrator permissions | Part 3 §5; Part 4 §6 |
| 13 | Privacy and security requirements | Part 3 §4; Part 4 §4.8 |
| 14 | Visual and accessibility requirements | Part 3 §7; Part 4 §11 |
| 15 | Development sequence and acceptance criteria | Part 4 §7; Part 3 §8 |
| 16 | Known risks and unresolved questions | Part 4 §12 |
| 17 | Official documentation and integration assumptions | Part 8; Part 4 §1 |

Notes:
- Relative links inside Parts 3–4 point to repository files. Their contents are reproduced in Parts 5–7.
- No credentials, secrets, API keys or production data appear anywhere in this package. Test data is fictional.

---

# PART 2 — Background and objectives

**The ministry.** A pastor and evangelist has years of recorded Bible teaching. The ministry wants to package it into paid, self-paced courses at joshuadavidacademy.com. A small ministry team, not developers, will run the academy day to day.

**The audience.** It is mostly older and not very comfortable with technology, so the academy must be readable, plain-spoken and forgiving. The launch moment is a **conference on Dec 29, 2026**. People will sign up and buy **on their phones** (often after scanning a QR code, sometimes inside Instagram or Facebook in-app browsers) while he is speaking.

**Objectives**
1. **A simple core loop:**
   - sign in with an emailed code
   - browse
   - buy
   - the course appears in your library
   - watch or listen, reflect, complete
2. **A premium feel.** It should not look like a generic LMS. The design is clean and editorial, with signature interactions: a dimensional bookshelf of course books, book-opening, a turntable audio player, and a wax-seal certificate.
3. **Trustworthy access control.** Paid video, audio, transcripts and study guides stay protected. Students' private reflections are invisible even to admins in the app. Payments, refunds and disputes keep access consistent.
4. **Operable by the ministry alone.** Admins can manage courses, media, students, refunds, Q&A, announcements, analytics, settings and other admins without a developer.
5. **No overengineering.** Gifting, group licenses, memberships, multi-instructor features, content libraries and granular staff roles were explicitly cut.

**Milestones:**

| Date | Milestone |
|---|---|
| Dec 10, 2026 | Demo |
| Dec 22, 2026 | Production launch target |
| Dec 29, 2026 | Conference |

The review happens on Dec 3–4, before any application code is written.

**How this package was produced.** The owner wrote an original spec. The developer (an AI coding agent) produced a plan and schema. The owner then made final scope decisions (cutting several features and settling 8 product decisions). The schema and tests were revised to match, and run on a local Postgres 16. The owner asked for this independent review before building.

---

# PART 3 — Revised specification (docs/SPEC.md, verbatim)

## Joshua David Academy: revised specification

> **Status:** final scope for review (Dec 3, 2026). This revises the original spec ([`SPEC_ORIGINAL.md`](SPEC_ORIGINAL.md)) to match the owner's final scope decisions. Where they conflict, this document wins. The decisions themselves, and the reasons, are in [`PLAN.md`](PLAN.md) §2.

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
- **Audio-only listening**:
  - Native `<audio>` with the Media Session API: background, lock-screen and car controls where supported.
  - Speed control and ±15 s. Position is shared with video: one progress record per lesson.
  - The **turntable** player.
- **Captions and transcripts:** captions in the player, and a readable transcript on the lesson page.
- **Search** (`/search`): courses, lessons and transcripts, with snippets. Locked lessons can appear, matched and summarized **only by their title and description**. Students with access search full transcripts. No draft or unpublished content ever appears.
- **Ministry Q&A:**
  - Ask on a lesson you can view, rate-limited.
  - Private between the student and the team by default.
  - Admins can publish a Q&A to everyone with access. Public Q&A never shows the asker's name.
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
  - Publish and archive; reorder lessons
- **Lessons:**
  - Create, edit and reorder lessons, and unpublish them.
  - Delete a lesson only if no student has history on it.
  - Video upload with a progress bar, resume and processing status.
  - Audio: upload, or generate from the video.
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

---

# PART 4 — Build plan and architecture (docs/PLAN.md, verbatim)

## Joshua David Academy: build plan (final scope, for independent review)

**Status:** planning only. No application code exists yet, and none will be written until this plan is approved. The independent review has been evaluated. Every finding, its verdict and the reason are in [`REVIEW_RESPONSE.md`](REVIEW_RESPONSE.md). The changes are folded into this plan, the schema and the tests.

| Artifact | Where | State |
|---|---|---|
| Revised spec | [`SPEC.md`](SPEC.md) | final scope |
| Original spec (verbatim) | [`SPEC_ORIGINAL.md`](SPEC_ORIGINAL.md) | reference |
| Schema | [`supabase/migrations/20261203000000_initial_schema.sql`](../supabase/migrations/20261203000000_initial_schema.sql) | draft; not applied to any Supabase project |
| DB tests | [`supabase/tests/`](../supabase/tests/) | **227 SQL checks + 14 two-session concurrency checks, all passing** on local Postgres 16. Stubs mirror Supabase's current no-auto-grant defaults. |
| Review response | [`REVIEW_RESPONSE.md`](REVIEW_RESPONSE.md) | verdict on every finding |
| Review package | [`GROK_REVIEW.md`](GROK_REVIEW.md) | generated by `scripts/build-grok-review.sh` |

---

## 1. Where current docs contradict the spec

| # | Spec said | Current docs say | Plan |
|---|---|---|---|
| 1 | `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase: the legacy `anon`/`service_role` keys are being deprecated (no firm date in the docs we could read). New keys are `sb_publishable_…`/`sb_secret_…`. | Use the new keys. |
| 9 | (not in spec) | Supabase no longer grants API roles access to **new tables** automatically (changelog 45329). RLS only filters rows a role can already reach. | The migration grants every privilege explicitly in one "Privileges" section. Tests assert the exact inventory. |
| 10 | (not in spec) | Supabase Auth limits OTP sends and verifies **per IP**, and auth emails **per project per hour**. From a server action, every user would share Vercel's IP. | OTP calls run in the browser. Limits are raised before the conference (§4.2, §4.9). |
| 2 | Next.js middleware | Next.js 16 renamed `middleware.ts` to `proxy.ts`. Supabase's SSR guide uses `proxy.ts` and `auth.getClaims()`. | Follow the current guide. |
| 3 | `BUNNY_WEBHOOK_SECRET` | Bunny Stream signs webhooks with HMAC-SHA256 of the raw body, keyed with the library's **Read-Only API key**, in `X-BunnyStream-Signature`. There is no separate secret. | `BUNNY_STREAM_READONLY_API_KEY`. Verify the raw body, then **re-fetch the video from Bunny's API** and never trust the payload. |
| 4 | "Embed token auth" locks playback | Embed token auth protects only the iframe player. Direct HLS/MP4/caption URLs need **CDN token authentication** on the pull zone. | Enable both. Day-1 spike against a real library. |
| 5 | Embed token formula | Bunny's token page: `SHA256_HEX(token_security_key + video_id + expiration)`. One SDK page describes HMAC. | Test on a real library, then pin with a known-vector unit test. |
| 6 | Fulfill on `checkout.session.completed` | Stripe's fulfillment guide also uses `checkout.session.async_payment_succeeded` and checks `payment_status`. | Fulfill when `payment_status` is `paid` or `no_payment_required`. Handle the async events. |
| 7 | Magic link | Supabase email OTP and magic link share one implementation. The email template decides: `{{ .Token }}` gives a 6-digit code. OTP expiry is configurable (max 1 day). | Templates contain **only the code, no link** (Decision 1). The "Magic Link" and "Confirm signup" templates both get the code-only template. |
| 8 | Disputes "revoke" (original plan) | Stripe's Dispute `status` values today: `warning_needs_response`, `warning_under_review`, `warning_closed`, `needs_response`, `under_review`, `won`, `lost`, `prevented`, plus `appeal_needs_response` and `appeal_under_review`. | All are mapped in `apply_dispute_state()` (see §3.4). An unknown future value raises an error and alerts instead of guessing. |

> **Verification gap (honest):** this cloud environment blocks direct access to docs.bunny.net, docs.stripe.com, supabase.com and nextjs.org.
> - Rows 1, 2 and 7 were checked through Supabase's official doc-search tool.
> - Rows 3–6 and 8 come from web search results quoting the official pages.
>
> Each integration is re-checked against its live doc page before it is coded. That requires allowing those hosts in this environment, which is one approval prompt for the owner.

## 2. Final product decisions (approved Dec 3)

| # | Decision | How the plan implements it |
|---|---|---|
| 1 | **Auth: 6-digit email codes only.** No passwords, no magic links, no guest or pay-first checkout. One permanent account per student. | §4.2. `signInWithOtp` + `verifyOtp({type:'email'})`. Code-only templates. Checkout requires a session. Supabase Auth rate limits, plus an in-app resend cooldown. |
| 2 | **Refunds and disputes.** Full refund revokes, partial keeps. An open dispute suspends, and winning restores. Progress is preserved, and a repurchase restores it. | `apply_refund_state()`, `apply_dispute_state()` and `enrollments.suspended_at`. Progress is keyed by (user, lesson), not by enrollment. Tested. |
| 3 | **Public course covers.** Everything protected stays private. Trailers and designated previews are the exceptions. | Public `covers` bucket. Private `lesson-files` and `lesson-audio`. Trailers use a signed embed without an access check. |
| 4 | **The free first lesson needs a free account.** Trailers are public. | `can_view_lesson()` requires a user even for `is_free_preview`. Tested. |
| 5 | **Search.** Locked lessons may appear, by description only. Transcripts are searchable only with access. No drafts. | `search_catalog()`: a locked lesson can only *match and rank* on its title and description. Its transcript affects neither inclusion nor rank. Tested, and mutation-tested (§8). |
| 6 | **No gifting.** | Gifts were removed from the schema, flows, emails and tests. |
| 7 | **Two roles: Administrator and Student.** All admins are equal and stored in the DB. Env vars only bootstrap. Revocation is immediate. Last-admin protection. Server-side authorization. App admin ≠ infra access. | `profiles.role`, `bootstrap_first_admin()`, `set_admin_role()`, `protect_last_admin` trigger (serialized), `requireAdmin()` reads the DB on every request, and `audit_log`. |
| 8 | **Reflections are private, even from admins.** No encryption unless the review shows a real need. Document the limits. | No admin policy, RPC, analytics, export or search path. Limits are documented in §4.8. |

## 3. Behavior rules (the "what happens when" list)

### 3.1 Courses and lessons (no versioning system)
- **Draft:** admins only, including for students granted access to it. **Published:** in the catalog. **Archived:** hidden from the catalog and search for non-owners, but students with access keep it, can search its transcripts, and keep their progress.
- **A course with students can't go back to draft.** The database refuses (`course_has_students`), because that would cut paying students off. Edit it in place, or archive it.
- **Editing a lesson** (text, video replacement, transcript fix): progress and completion stay. If a replaced video is shorter, the saved position is clamped on the next save.
- **Adding a lesson** to a course: it shows as new. A student's course percentage drops until they watch it. Existing certificates are not affected.
- **Unpublishing a lesson:** hidden from students and excluded from course completion. Progress is kept.
- **Deleting:** a lesson with any student progress, questions or quiz attempts cannot be deleted (FK `restrict`). The admin unpublishes it instead. A reflection prompt with answers likewise can't be deleted, only edited, and a quiz with attempts can't be deleted.
- **Course completion:** every *published* lesson is complete (90% watched or listened, or "Mark complete"). The length used is the video's, else the audio file's. With neither known yet, only "Mark complete" works. Quizzes never gate completion.
- **Certificates:**
  - Issued once (unique per student and course), with a snapshot of the name and course title.
  - Number `JDA-XXXX-XXXX`, using letters and digits that can't be confused when read aloud (no 0/O, 1/I/L, U).
  - Permanent unless an admin revokes it. A later refund does **not** auto-revoke a certificate (open question Q4).
  - Admins can correct the printed name (audited).

### 3.2 Buying
- **Signed in only.**
- **Checkout refuses to start** if the student has any active enrollment for the course, including a suspended one. "You already own this", or "Your access is paused while a payment issue is reviewed".
- The Checkout Session is created with a Stripe **idempotency key** derived from user, course, price and a 10-minute window, so a double tap reuses one session.
  - Stripe errors if a repeated key comes with different parameters. So `expires_at` is derived from the window, not from "now": **end of window + 31 min**. That is identical within the window, and always at least Stripe's 30-minute minimum.
  - On an idempotency or conflict error, wait 1 s and retry once.
- **Cards only:** `payment_method_types: ['card']`. Apple Pay and Google Pay come through card wallets. This keeps out slow or async methods with different dispute rules.
- `client_reference_id` and `metadata` carry the user ID and course ID.
- **The webhook never refuses a paid session.** The identity check is `metadata.course_id` + the course's Stripe **Product** ID; the Product is never replaced. If the Price, amount or currency doesn't match the catalog (for example, the price changed while the session was open), the order is fulfilled **and** flagged `needs_review='price_mismatch'`.

### 3.3 Races that still get through (two tabs; an admin grants access mid-checkout)
| Already has | New paid order | Result |
|---|---|---|
| complimentary / scholarship | purchase | The purchase **replaces** the free grant (old row `revoked_reason='superseded'`). Access now rests on the paid order. |
| an active paid enrollment | second purchase | The first purchase is kept, and the new order is marked `needs_review='already_enrolled'`. The admin refunds it (one click). The course still appears once. **If the admin refunds the *first* order instead, or it loses a dispute, access moves to the second paid order** (audited `access.transferred`). A student never holds a paid, unrefunded order without access. |
| a suspended (disputed) enrollment | purchase | `needs_review` (checkout normally blocks this). |

All three cases are tested. Cases 1 and 2 are also tested with two real concurrent sessions.

Fulfillment, refunds and disputes for the same student and course run **one at a time** (`private.lock_purchase`, an advisory lock). So a refund can't miss a duplicate purchase that is being fulfilled at that moment. This is tested with concurrent sessions in both orders.

**The account no longer exists when the payment arrives** (deleted through support between checkout and payment): the order is recorded with no user and flagged `needs_review='unknown_user'`, and the webhook returns 200. The admin refunds it.

### 3.4 Refunds and disputes
| Stripe state (re-fetched) | Order | Access |
|---|---|---|
| refunded = 0 | `paid` | active (a reversed refund restores access revoked by refund, unless another active enrollment exists) |
| 0 < refunded < total | `partially_refunded` | **kept** |
| refunded ≥ total | `refunded` | **revoked** (`revoked_reason='refund'`); access moves to another paid order of the same course, if one exists; the review flag is cleared |
| dispute `warning_needs_response` / `warning_under_review` / `needs_response` / `under_review` / `appeal_*` | dispute recorded | **suspended** (`suspended_at`) |
| dispute `won` / `warning_closed` / `prevented` | | suspension lifted |
| dispute `lost` | | **revoked** (`dispute_lost`); access moves to another paid order of the same course, if one exists |
| an event for a *second* dispute while the first is still open | flagged `multiple_disputes` | unchanged: the open dispute stays in control |
| event arrives before the order exists | | the RPC returns `order_not_found`, the webhook returns 500, and Stripe retries |

Progress, reflections, quiz attempts and certificates are never deleted by any of these. A repurchase creates a new enrollment, and the old progress is there.

## 4. Architecture

### 4.1 Shape
- **One Next.js app on Vercel.**
  - Server components read data with the user's session (RLS applies).
  - Server actions and route handlers do privileged work with the Supabase **secret key** after `requireUser()` / `requireAdmin()`.
- **Privileges are explicit.** The migration grants each API role exactly what it needs, and nothing is granted by default (§1 row 9):
  - anon: read the catalog
  - authenticated: read (RLS-filtered), plus the few student-writable columns
  - service_role: everything, used only by server code
- **Postgres is the source of truth for access.** `private.has_course_access()` is the only access rule. `can_view_lesson()` builds on it. RLS policies, RPCs and the server all call these.
- **Admin writes:** no RLS write policies for admins. Server code calls `requireAdmin()`, which reads `profiles.role` on every call. Single-row writes go through the secret-key client and are followed by `log_admin_action()`. Multi-step writes are secret-key-only RPCs that take `p_actor`, **re-check it is an admin**, and audit in the same transaction.
- **Background work** uses Vercel Cron routes protected by `Authorization: Bearer CRON_SECRET`:
  - email outbox flush (every minute, and also kicked with `after()` after events)
  - Stripe reconciliation (every 15 min)
  - media status check (every 10 min; see §4.4)
  - study reminders (daily)

### 4.2 Authentication and authorization

**Sign in / sign up flow**
1. The user enters an email. The **browser** client (`createBrowserClient` from `@supabase/ssr`, publishable key) calls `signInWithOtp({ email, options: { shouldCreateUser: true }})`. The response is the same whether the account exists or not, so emails can't be enumerated.
   - Why the browser, not a server action: Supabase rate-limits OTP send and verify **per IP**. From a server action, every attendee would share Vercel's IP and hit the limit together. (`Sb-Forwarded-For` would fix that only with a secret-key client and after enabling it, which adds an extra moving part.)
2. Supabase sends the code through **Resend custom SMTP**. The template is exported from the React Email design system as static HTML containing `{{ .Token }}` and no link.
3. The user types the 6 digits (one field with `autocomplete="one-time-code"` and `inputmode="numeric"`). The browser client calls `verifyOtp({ email, token, type: 'email' })`. `@supabase/ssr` sets the cookies, and `proxy.ts` refreshes them.
   - The pending email is kept in `sessionStorage` and the URL, so the code screen survives a reload. Instagram and Facebook in-app browsers often reload when the user switches to the mail app.
4. After sign-in, the browser calls a server action. If the email is in `ADMIN_BOOTSTRAP_EMAILS`, the server calls `bootstrap_first_admin(user_id)`. That is a no-op once any admin exists, and it runs under an advisory lock.

The UI is adapted from the b2b-babysitting app's tested code sign-in: resend cooldown, expired and invalid code messages, and rate-limit messages.

**Rate limits**
- Supabase Auth's per-IP limits on sending and verifying (per attendee, because the calls come from their browser), plus the project-wide **auth emails per hour**. With custom SMTP the latter starts low (about 30/hour). All are set in the dashboard, and **raised before Dec 29** (conference checklist, §4.9).
- OTP expiry is 10 minutes.
- In-app: a 60 s resend cooldown, and a clear "too many attempts, try again in N seconds" message on `429` / `over_email_send_rate_limit`.
- Optional: Supabase's built-in CAPTCHA (Cloudflare Turnstile) on the send step (open question Q6). Turning CAPTCHA on in Supabase without the widget in the form would break sign-in. So the widget can be pre-wired behind a setting, ready if abuse appears.

**Sessions**
- `proxy.ts` refreshes the session cookie.
- Server code uses `getClaims()`, which verifies the JWT, for identity. **Asymmetric JWT signing keys** are enabled on both projects, so `getClaims()` verifies locally instead of calling the Auth server on every request.
- **Authorization always reads the DB.** An admin is checked with `user_is_admin(user_id)` on every privileged request, so removal is effective immediately even while their JWT is still valid. Access is checked with `has_course_access()` on every lesson or media request.

**Email change:**
- With Supabase's **secure email change** on (the default), a code goes to **both** the old and the new address. The student enters both, with two `verifyOtp({ type: 'email_change' })` calls. Keeping it on or turning it off is open question Q9.
- `profiles.email` follows `auth.users` through a trigger.
- A student who lost the old inbox contacts support. An admin changes the email with the Admin API (secret key), and the change is audited.

**Email templates (all code-only, `{{ .Token }}`, no links):** Magic Link, Confirm signup, Change Email Address and Reauthentication. A build test checks that the exported React Email HTML contains the literal `{{ .Token }}` (not HTML-escaped) and no `href` to an auth URL.

**Admin management**
- `set_admin_role(actor, target, bool)`, audited.
- Last-admin guard: a trigger on role change or delete, serialized with an advisory lock so two admins can't remove each other at the same moment (tested with two concurrent sessions).
- Admins cannot edit roles through the table directly. The `role` column is not granted to `authenticated`.

### 4.3 Payments, enrollment, refunds

**Product sync**
- On publish or price change, the server ensures a Stripe Product and Price exist for this Stripe account and mode (`stripe_catalog` keyed by course, account and livemode), using idempotency keys.
- A price change creates a new Price, sets it as `default_price` and archives the old one.

**Checkout** (`POST /api/checkout`): `requireUser`, course `published`, no active or suspended enrollment, then `stripe.checkout.sessions.create` with:
- `mode: 'payment'`, `line_items: [{ price, quantity: 1 }]`
- `client_reference_id: userId`, `metadata: { user_id, course_id }`
- `customer_email` from the profile, `allow_promotion_codes: true`
- `payment_method_types: ['card']` (Apple Pay and Google Pay are card wallets)
- `expires_at` = end of the idempotency window + 31 min (§3.2)
- `success_url` with `?session_id={CHECKOUT_SESSION_ID}`, and `cancel_url`
- the idempotency key from §3.2, with one retry after 1 s on an idempotency or conflict error

**Webhook** (`POST /api/stripe/webhook`, Node runtime, raw body):
1. `stripe.webhooks.constructEvent(raw, sig, STRIPE_WEBHOOK_SECRET)`. Reject if `event.livemode` doesn't match the key's mode.
2. Skip if `stripe_events` already has the ID (fast path only; correctness comes from step 3).
3. **Re-fetch** the object and call an idempotent RPC:
   - `checkout.session.completed` / `async_payment_succeeded`: retrieve the session with its line items. If `payment_status ∈ {paid, no_payment_required}`:
     - Check `metadata.course_id` against the line item's **Product**, using `stripe_catalog`.
     - Compare price, amount and currency with the catalog. A mismatch passes `p_review_reason='price_mismatch'`.
     - Call `fulfill_checkout_session(…)`. It **always** records the order. Access is granted unless the user no longer exists (`unknown_user`).
   - `checkout.session.async_payment_failed`: log only.
   - `charge.refunded` / `charge.refund.updated`: retrieve the charge, then `apply_refund_state(payment_intent, charge.amount_refunded)`.
   - `charge.dispute.created` / `updated` / `closed`: retrieve the dispute, then `apply_dispute_state(payment_intent, dispute.id, dispute.status)`.
4. Insert into `stripe_events` and return 200. Any error returns 500, so Stripe retries for up to 3 days, and Sentry alerts.

**Success page:** polls (Supabase query, own rows) for an enrollment for that course. It shows "Payment received, setting up your course…", and after 60 s says "it's on its way; we've emailed you". It **never** grants access.

**Reconciliation cron** (every 15 min):
- Lists Checkout Sessions completed in the last **7 days** and fulfills any paid one without an order. Stripe retries webhooks for 3 days, so this leaves margin.
- Lists recent refunds and disputes and re-applies their current state.
- Reports `needs_review` orders and stuck events to the admin dashboard.

This covers missed webhooks or a bad deploy.

**Admin refunds:** `stripe.refunds.create({ payment_intent, amount? }, { idempotencyKey })`, audited. Access changes only through the `charge.refunded` webhook, so there is one path.

**Test/live separation:**
- Separate Supabase projects (staging and production) and separate Stripe keys.
- `orders.stripe_account_id` and `livemode` are recorded.
- The webhook rejects a mode mismatch.

**Fulfillment never depends on email.** The receipt is an outbox row in the same transaction.

### 4.4 Media

**Video upload (admin)**
1. A server action (`requireAdmin`) creates the Bunny video (`POST /library/{id}/videos`). It returns `{videoId, libraryId, expire, signature = SHA256(libraryId + apiKey + expire + videoId)}` and stores `lesson_media.bunny_video_id` with status `uploading`.
2. The browser uploads with `tus-js-client` to Bunny's TUS endpoint. Progress bar, automatic resume, and the ability to resume after closing the tab are all handled by tus-js fingerprints.

**Bunny webhook**
- Verify the signature, then **GET the video** from Bunny.
- Map the status, and set `lessons.duration_seconds` and the caption languages. Unknown Bunny statuses are ignored, not errors.
- **Missed webhooks:** a cron every 10 min re-fetches any `lesson_media` stuck in uploading or processing for over 15 min. Bunny retries only for a limited time.
- When captions are ready, fetch the VTT (signed CDN URL), strip it to plain text and upsert `lesson_transcripts` **unless `source='edited'`**.

**Playback**
- The lesson page (server) checks `user_can_view_lesson` and reads `lesson_media` with the secret key. It renders the Bunny iframe with `token=SHA256_HEX(tokenKey + videoId + expires)` and `expires` set to now + 4 h.
- The iframe embed is referrer-locked to our domains.
- Direct `playlist.m3u8` and `play_*.mp4` URLs use Bunny's **Advanced** CDN token auth (SHA256) with `token_path=/{videoId}/`, so every HLS segment under the video is covered. The Basic MD5 token is legacy, and a token on the playlist alone fails at the first segment.
- Direct files rely on the token, **not** on referrer rules: Apple devices don't send a `Referer` on direct media requests.
- `player.js` events save progress every ~15 s and on pause, `visibilitychange` and `pagehide`.
- Students never receive the video ID except inside the signed embed URL for a lesson they can view.

**Trailers:** signed embed without an access check. They are still referrer-locked and expiring.

**Audio**
- Dedicated **mono AAC `.m4a` at ~64 kbps** (≈30 MB/hour) in the private `lesson-audio` bucket.
- Played through a signed URL (lesson duration + 6 h) in a native `<audio>` element with the **Media Session API**: metadata, play/pause, seek ±15 s, previous/next lesson. This gives background, lock-screen and car controls where the OS allows.
- **Expired URLs:** listeners pause for hours. On the media `error` event, or a stall after resume, the player fetches a fresh signed URL, sets `src`, restores `currentTime` and plays once. Video does the same.
- Speed: 1×, 1.25×, 1.5×, 1.75×. Progress uses the same `save_lesson_progress`.
- Until audio exists, the toggle falls back to the lowest MP4 rendition (CDN-signed).

**Audio sources:**
- (a) An admin uploads an audio file directly (signed upload URL to Storage).
- (b) It is generated from the video (open question Q3, revised after review). The recommendation is a **Vercel Function**:
  - Trigger: Bunny's "Finished" webhook, and an admin "Generate audio" button.
  - It runs `ffmpeg -i <signed lowest MP4 rendition> -vn -c:a copy out.m4a`. That is a stream copy with no re-encode.
  - It uploads to `lesson-audio` and records the status on `lesson_media`.
  - Idempotent: a re-run replaces the same object. A failure leaves the MP4 fallback in place, with the status visible to admins.
  - The ffmpeg bundle size and duration limits are checked in the day-1 spike.
- The GitHub Actions job from the first plan is **dropped**. It needed Supabase and Bunny secrets in GitHub plus a dispatch token, and GitHub's Actions terms restrict serverless or production use.

**Other files**
- Study guides go in the private `lesson-files` bucket. They are uploaded through admin-only signed upload URLs and downloaded through 10-minute signed URLs after an access check.
- Paths are server-generated UUIDs. Bucket MIME and size limits are enforced by Storage.

### 4.5 Email
- **Outbox:** each event inserts `email_outbox(kind, to, dedupe_key unique, payload)` in its own transaction.
- **Worker:**
  - `claim_email_jobs()` uses `FOR UPDATE SKIP LOCKED` with a 2-minute lease and re-checks preferences.
  - **The recipient is re-read from the profile at claim time**, so an email change is respected.
  - Job lifecycle:
    - A job abandoned mid-send is reclaimed after its lease. After 8 attempts it is marked `failed`, not retried forever.
    - The worker calls `complete_email_job`, or `fail_email_job` (exponential backoff; failed after 8 tries).
    - Failed jobs are visible to admins with a retry button. Retry re-queues only failed rows with no `provider_message_id`. A job abandoned mid-send is shown as "may have been sent".
  - It renders the React Email template and sends through Resend with `Idempotency-Key = outbox.id`.
  - **Throttle:** at most about 8 sends/s (Resend allows 10 requests/s per team), honoring a 429 `retry-after`. This matters for announcements to many students.
- **Delivery tracking:** Resend webhooks are verified (Svix headers) and recorded with `record_email_delivery()`. Announcements and reminders are **skipped for addresses that bounced or complained**, which protects the sending domain so sign-in codes keep landing. Transactional mail is still attempted.
- **Payloads** carry IDs, never reflections or secrets. Templates load what they show at send time.
- **Unsubscribe:** reminders and announcements carry `List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`, plus a signed link (`EMAIL_LINK_SIGNING_SECRET`).
- **Announcements** go to every student who opted in. The sign-up and profile flow offers the opt-in, because it defaults to off.
- **Study reminders:** a daily cron enqueues one email per student per ISO week (dedupe key) when inactive 7+ days, with an unfinished course and `reminder_emails` on.
- **Sign-in codes** are sent by Supabase through SMTP. They are not in the outbox, because sign-in must not wait for a worker.

### 4.6 Search
`search_catalog(query)` is a `SECURITY DEFINER` SQL function:
- `websearch_to_tsquery`, with the input capped at 200 characters.
- Courses rank on title (A), subtitle (B) and description (C).
- Lessons rank on title and description. **Only if the caller can view the lesson** are the transcript match, transcript rank and transcript snippet (`ts_headline`) included.
- Published courses only, plus archived courses the caller has access to.
- Limit 50.

### 4.7 Analytics (no new tables)
Admin pages run SQL (secret key) over `orders`, `enrollments`, `lesson_progress` and `questions`:
- revenue and enrollments by course, week and source
- completion rate per course
- per-lesson reach (the share of enrolled students who started or completed each lesson)
- open questions

**Reflections are never queried.** Vercel Analytics covers traffic.

### 4.8 Privacy and security notes
- **Limits of reflection privacy:**
  - Reflections are hidden from every **application** path for admins.
  - They are still plain text in Postgres, so anyone with **database or infrastructure access** can read them: Supabase dashboard users, the secret key, backups. This is the same trust boundary as the rest of the data.
  - Encryption (column-level or client-side) is not proposed. Its key would sit with the same infrastructure owners, and client-side keys would break on a lost device.
  - The privacy page will say this plainly.
- **Caching:**
  - Every signed-in page and API route is dynamic with `Cache-Control: private, no-store`.
  - Signed URLs are never put in shared caches.
  - The service worker caches only static assets and an offline page, never HTML for signed-in routes, media or API responses.
- **User content** (questions, answers, reflections, transcripts) is rendered as text, never as HTML.
- **Uploads:**
  - Admin only, through signed upload URLs or TUS signatures.
  - MIME and size limits are set per bucket.
  - Covers are re-encoded with `next/image` on display.
- **Rate limits:**
  - Auth (Supabase, per attendee IP plus a project-wide email cap)
  - Questions: DB trigger, 5/h and 20/day. `created_at` is set by the database and a per-student lock serializes the count, so neither backdating nor parallel requests get around it.
  - Quizzes: 5/min. A submission must answer every question, so feedback can't be used to harvest the answer key.
  - Checkout (idempotency window plus an ownership check)
  - Optional Vercel WAF rule on `/api/*`
- **Secrets** live only in Vercel and Supabase env settings, never in the DB or `app_settings`. `.env*` is git-ignored, and CI runs secret scanning.
- **Audit log** is append-only (triggers block update, delete and truncate). It covers role changes, access grants and revokes, refunds, publish and archive, settings, certificate edits and announcements.

### 4.9 Infrastructure and operations
- **Environments:**
  - Local: Supabase CLI.
  - **Staging:** a Supabase project, Vercel Preview, Stripe test mode and a Bunny test library.
  - **Production:** a Supabase project, Vercel Production, the ministry's Stripe in live mode and the production Bunny library.
- **Backups:**
  - Supabase Pro daily backups (7-day retention) cover the **database only, not Storage files**. A restore goes to a new project.
  - Uploaded audio and PDFs are also copied outside the project. The admin upload keeps the original, and a weekly job copies the buckets to a ministry-owned location.
  - Original video masters stay with the ministry.
  - Before launch we run a restore drill into staging.
  - Manual migration runs use `psql -1` (one transaction); the CLI already does this.
- **Monitoring:** Sentry (server and client), alerts on webhook 5xx, Vercel cron logs, and the admin dashboard "needs attention" list.
- **Deploy:**
  - PR → CI (typecheck, lint, unit tests, DB tests, Playwright smoke) → Vercel Preview → merge → Production.
  - Migrations are applied with the Supabase CLI from CI to staging, then to production on release.
- **Ownership:** production Supabase, Vercel, Stripe, Bunny, Resend, GitHub and the domain are created under, or transferred to, **ministry-owned accounts** before launch. Developers are invited members.
- **Ops docs:** README setup, env list, "how to issue a refund", "how to add an admin", "how to change a student's email when they lost the old inbox", "restore from backup", and "rotate a key".
- **Conference-day checklist (by Dec 27):**
  - Supabase: auth emails/hour raised (300+); OTP send and verify per-IP limits reviewed.
  - Resend on a paid tier for December, with no daily cap.
  - Test a sign-in burst from one network in staging: 40 sign-ins within 5 minutes all receive codes.
  - The Turnstile toggle is ready but off.
  - Live-mode webhook endpoints healthy; reconciliation cron running.
  - Sentry alerts routed to a phone.
  - The QR code points at `/conference` on the production domain.

**Rough monthly cost (to verify):**

| Service | Cost |
|---|---|
| Vercel Pro | $20 per member |
| Supabase Pro | $25 per project (×2 with staging) |
| Bunny Stream | storage ~$0.01/GB plus delivery ~$0.005–0.01/GB; auto-captions about $0.10 per minute **per language** (reviewer-cited; to verify), so English only unless more is asked for |
| Resend | free tier is 100/day and 3k/month (reviewer-cited), too low for the conference. **Paid tier (~$20/month) at least for December**, pending owner approval |
| Sentry | free tier |
| Stripe | per transaction |

## 5. Data model: what changed from the original plan

**Removed (scope):**
- Tables `gifts`, `group_licenses` and `group_license_members`
- The `owner` role and `OWNER_EMAILS`
- Re-syncing roles from env on every sign-in
- Enrollment sources `gift`, `group` and `membership`, and `admin` (renamed `complimentary`)
- `enrollments.expires_at`, which was for memberships
- `order_kind`, and the gift and group parameters on `fulfill_checkout_session`
- Gift and group emails, pages and tests

**Kept from the original plan (unchanged design):**
- profiles, courses, `stripe_catalog`, and lessons, `lesson_media` and `lesson_transcripts`
- resources, reflection prompts and responses, orders, enrollments (one active per user and course), `lesson_progress`, questions and answers, certificates and `stripe_events`
- The `private` helper functions, RLS patterns, column grants, progress RPCs, rate-limit trigger and `verify_certificate`

**Added or changed, with the section 12 test** (which requirement needs it, what problem the current design has, whether something simpler exists, and the complexity it adds):

| Change | Requirement | Problem without it | Simpler option? | Added complexity |
|---|---|---|---|---|
| `enrollments.suspended_at` | D2: disputes suspend, then restore | `revoked_at` is final, so restoring after a won dispute would need a new row and loses the link to the order | Revoke and re-insert on win: more rows, and ambiguous history | 1 nullable column, 1 condition in `has_course_access` |
| `revoked_reason` adds `superseded` | §5: comp + purchase interaction | Without it, a paid order during a comp grant leaves access resting on a revocable free grant | Flag for review only: but then the payer's access depends on the free grant | 1 enum value, ~10 lines in fulfillment |
| `orders.needs_review`, `review_reason`, `stripe_dispute_id`, `dispute_status` | §5: prevent duplicates; disputes | A duplicate paid order is otherwise invisible to admins | Auto-refund: moves money automatically, so it's left for the admin | 4 columns, 1 partial index |
| `profiles.role` enum = student/admin; `bootstrap_first_admin`, `set_admin_role`, `protect_last_admin` | D7 | Env-synced roles would override the DB, with no last-admin protection | Env-only admin list: violates D7 | 3 small functions, 1 trigger |
| `audit_log` (append-only) + `log_admin_action` | §10 "essential administrative audit logging" | There is no record of who granted, refunded or promoted | Logs in Sentry: not durable or queryable by admins | 1 table, 2 triggers |
| `app_settings` (key/value, non-secret) | §9 "platform settings"; quiz flag | There is nowhere for admins to change the quiz flag, support email or promo code without a deploy | Env vars: need a redeploy and aren't admin-managed | 1 table, 3 rows |
| `quizzes`, `quiz_questions`, `quiz_options`, `quiz_attempts` + `submit_quiz_attempt` | Original Phase 3 quizzes, now in scope | No quiz storage | A JSON blob per lesson: the answer key can't be hidden from the client by column grants | 4 tables, 1 RPC |
| `email_outbox` + worker RPCs | §5 "email failure must not block fulfillment"; §6 retry protection, delivery tracking | Sending inline from the webhook couples fulfillment to Resend | Fire-and-forget `after()`: loses emails on failure, no retry | 1 table, 4 RPCs |
| `announcements` + `queue_announcement` | Original "admin-triggered announcement" | No record of what was sent, and double-click double-sends | Send directly from the action: no idempotency | 1 table, 1 RPC |
| `apply_order_reversal` → `apply_refund_state` + `apply_dispute_state` | D2 | One function mixed refunds and disputes, and couldn't lift a suspension | — | Same size, split in two |
| Admin RPCs take `p_actor` and re-check `is_admin` | D7 "authorized server-side" | A server bug that skips `requireAdmin()` would let the secret key act unchecked | Rely only on `requireAdmin()`: one layer | 1 line per RPC |
| `search_catalog` transcript gating | D5 | The old version matched and ranked locked lessons by transcript, an indirect leak (found in self-review) | — | Smaller than before |
| FKs `on delete restrict` on progress, reflection responses and questions | §4 "preserve progress" | Deleting a lesson silently wiped students' history | Soft-delete everywhere: more code | None |
| `lesson_media.audio_duration_seconds`, `courses.archived_at`, `certificates.revoked_reason` | §4, §9 | Minor bookkeeping | — | Columns |
| **After the independent review:** | | | | |
| Explicit "Privileges" section | Platform change (§1 row 9) | On a new Supabase project, every table read fails with `permission denied` | Enable "auto-expose new tables": grants everything, including TRUNCATE and every column | ~50 lines of GRANTs, 1 inventory test |
| `private.lock_purchase` + `transfer_access_to_other_paid_order` | D2; "a student never pays without access" | A refunded or disputed first order strands a paid second order without access; a refund racing a duplicate purchase misses it | Ask the admin to notice: the flag looks resolved after refunding the first order | 2 small functions, called in 3 places |
| `fulfill_checkout_session(…, p_review_reason)`; unknown user → flagged order | §5 "a paid student always gets access or an admin sees it" | A price change mid-checkout, or a deleted account, would fail the webhook for 3 days and record nothing | Reject and alert: the money has already moved | 1 optional parameter, ~10 lines |
| `courses_protect_enrolled` trigger | D2 / "lifetime access" | "Unpublish to edit" cuts paying students off | Let students see draft lessons: leaks unfinished content | 1 trigger |
| Readable certificate numbers | Certificates read aloud or typed into `/verify` | Hex numbers with a fixed digit are ambiguous to read | — | 1 function |

## 6. Access matrix (enforced by RLS; tested)

| Data | Anonymous | Student | Admin (in-app) |
|---|---|---|---|
| courses / lessons (outline) | published | + archived ones they have access to (never drafts, even if granted) | all, including drafts |
| lesson_media (video IDs, audio paths) | – | **never** | read |
| transcripts, resources, reflection prompts | – | lessons they can view | all |
| reflection_responses | – | own (read/write) | **none** |
| quizzes / questions / options | – | when enabled, on lessons they can view; **no `is_correct` or `explanation` columns** | read via the server |
| quiz_attempts, enrollments, progress, certificates, orders | – | own | read all |
| questions / answers | – | own + public ones on lessons they can view | all |
| audit_log | – | – | read |
| app_settings | read (non-secret) | read | read; writes via the server |
| email_outbox, stripe_events, stripe_catalog, announcements* | – | – | server only (*admins read announcements) |

"–" for anonymous means **no privilege at all**: the query is refused (`permission denied`), not just empty. The exact grants are asserted by the privilege-inventory tests.

There are no write policies for admins. Students write only their profile name and preferences, reflections and questions. Progress, quizzes and certificates are written only through RPCs.

## 7. Development sequence

The review comes first. **Every day the review takes, the dates compress**, so it is time-boxed to Dec 4.

**Phase 1 — Dec 5 → Dec 10 demo**
- Scaffold:
  - Next 16, Tailwind 4 design tokens and primitives (final visual language from day 1, not a "plain" pass)
  - `@supabase/ssr`, `proxy.ts`, code sign-in, Resend SMTP, admin bootstrap
  - Migration applied to staging, `.env.example`, CI with the DB tests
- **Bunny spike, day 1:** token formula, CDN token + player, TUS, webhook signature, captions URL.
- Admin: courses and lessons CRUD, reorder, publish/archive, covers, TUS uploader with resume and status, Bunny webhook, PDFs, reflection prompts, grant/revoke access, admin management.
- Lesson page: signed embed, progress, resume, mark complete, lesson list, previous/next, guides, reflections.
- My Courses and library (first version of the shelf), Vercel deploy.

**Phase 2 — Dec 11 → Dec 22 launch**
- Catalog and course pages, Stripe sync, Checkout, webhooks, refunds, disputes, reconciliation, the success page.
- Email design system plus all templates, the outbox worker, Resend webhooks, preferences and unsubscribe.
- Q&A, transcripts and editor, search, quizzes and builder, certificates (PDF, `/verify`, wax-seal reveal).
- Audio mode with the turntable and Media Session, audio upload and generation.
- Bookshelf, book-opening, animated progress, reduced-motion variants.
- `/conference`, legal and support pages, PWA, Sentry, OG images, analytics, announcements, settings, audit log view, reminders cron.

**Dec 23 → 28:**
- Real-device acceptance (iPhone with Apple Pay, Android with Google Pay, a mid-range Android for performance)
- Switch to live keys, a restore drill, and ministry content loading
- Fixes

**Dec 29:** conference.

## 8. Testing

**Now (DB, actually run):** `supabase/tests/run.sh` builds a fresh Postgres 16 database with Supabase-like stubs (roles, `auth.users`, `auth.uid()`, `storage.buckets`), applies the migration and runs the suites below. The stubs mirror the **current** platform: API roles get **no** automatic table grants, so every privilege must come from the migration. `run.sh` fails if any check fails, or if the number of checks that ran differs from the expected total.
- **`rls_test.sql`: 227 checks**
  - anonymous, seven students and an admin
  - **privilege inventory**: exact table, column and function grants for anon and authenticated; RLS on every table; the server can run every RPC
  - search leaks (existence and ranking), quiz answer key (including empty or partial submissions), admin management and last admin
  - purchases, refund, reversal, repurchase, disputes (all statuses, plus a second dispute), comp vs. purchase, duplicates, **access moving to a second paid order** after a refund or lost dispute, price-mismatch flag, unknown user
  - outbox dedupe, claim locking, retry, attempt cap, fresh recipient, bounce suppression and preferences
  - delete protections (progress, questions, quiz attempts), no unpublish with students, draft visibility, certificate numbers, audio-only completion, rate limits and `created_at` spoofing
- **`concurrency_test.sh`: 14 checks** with real sessions racing. Every session's exit code is checked, so a crash can't pass as "the other one won".
  - two simultaneous first-admin bootstraps
  - a duplicate webhook in parallel
  - two different purchases in parallel
  - two admins removing each other
  - 10 parallel questions: exactly 5 accepted, exactly 5 admin emails
  - parallel refunds of both orders, in both orders
  - a refund racing a duplicate purchase's fulfillment, in both orders
- **Mutation check:** deliberate bugs were injected one at a time, and every one was caught.
  - First round (11): ignoring suspension; transcript match, and transcript rank, for locked lessons; granting the answer key; dropping the last-admin trigger, and dropping its lock; an admin policy on reflections; partial refund revoking access; an updatable role column; no `needs_review` on duplicates.
  - After the review (17): no purchase lock; no access transfer after a refund, or after a lost dispute; unknown user raising; a second dispute overriding the first; `created_at` not forced; no question lock; no quiz completeness check; outbox readable by students; answer key readable; no unpublish guard; drafts visible to grantees; quiz attempts cascading; audio duration ignored; revoking an unknown certificate silently; endless reclaim; stale recipient.

**Limits of these tests:**
- They run on stubs as a Postgres superuser, not a real Supabase stack. The Data API (PostgREST), Storage policies, Auth and the JWT path are not exercised.
- They don't cover the application layer.

**Planned with the build:**
- DB tests in CI against the Supabase CLI local stack (`supabase start`), not only the stubs.
- **Staging smoke test through PostgREST with real JWTs** before launch: anon reads the catalog; a student reads own rows; a cross-student read is denied; admin RPCs are denied to the browser; checkout as a student.
- **Auth burst test in staging:** 40 sign-ins from one network within 5 minutes all receive codes.
- Unit tests (Vitest):
  - Bunny: embed token, Advanced CDN token, TUS signature and webhook signature, against known vectors.
  - Stripe webhook handler with `stripe.webhooks.generateTestHeaderString`: replay, out of order, refund before fulfillment, unknown dispute status, old Price of the same Product (flag, not reject), unknown Product.
  - Checkout: same `expires_at` and key within a window; retry on idempotency error.
  - Outbox worker: 429 `retry-after`, throttle.
  - Unsubscribe token.
  - Email templates: exported HTML contains a literal `{{ .Token }}` and no auth link.
- Integration: `requireAdmin` revocation mid-session, and the checkout ownership refusal.
- E2E (Playwright):
  - code sign-in through the Mailpit reader, including a reload on the code screen
  - purchase with a Stripe test card, and refund removing access
  - audio resuming after its signed URL expires (60 s token, 90 s pause)
  - the reduced-motion path
  - axe accessibility
- Manual on real devices: Apple Pay, Google Pay, lock-screen audio, the copied-embed and direct-URL denial tests against the real Bunny library.

## 9. External dependencies and blockers

| Needed | By | Why |
|---|---|---|
| Owner approval of the reviewed plan | Dec 4 | Nothing is built before it |
| Supabase org on **Pro** (staging + production projects) | Dec 5 | 50 MB upload cap and pausing on Free |
| Bunny account + Stream library (test) | Dec 5 | Day-1 security spike |
| Resend account + **DNS** for joshuadavidacademy.com | Dec 7 | Sign-in codes must not land in spam |
| **Resend paid tier for December** (owner approval, ~$20) | Dec 20 | The free tier's daily cap is too low for conference day |
| Supabase Auth limits raised (dashboard) | Dec 27 | Conference sign-in burst (§4.9 checklist) |
| Vercel **Pro** | Dec 9 | Commercial use |
| Stripe test keys | Dec 11 | Checkout |
| **Ministry Stripe account started now** (business verification) | Dec 20 | Live payments |
| Network allowlist in this environment for the API and docs hosts | at build start | api.bunny.net, video.bunnycdn.com, api.stripe.com, api.resend.com, docs sites |
| Legal text (terms, privacy, refunds), support email, logo and photos | Dec 20 | Launch pages |
| A mid-range Android phone and an iPhone for testing | Dec 18 | Performance and payment acceptance |

## 10. Reuse from `b2b-babysitting` (adapt, don't copy wholesale)

| Reuse | Use here |
|---|---|
| 6-digit email-code sign-in UI and auth error mapping (`email-otp-sign-in.tsx`, `auth-errors.ts`) | Decision 1, switched to `@supabase/ssr` cookies |
| PWA kit (`manifest.ts`, privacy-safe `sw.js`, install button with iPhone guide and in-app browser detection) | Home-screen app, and QR scans inside Instagram and Facebook |
| Pre-launch access gate (`proxy.ts`, `lib/access/gate.ts`) | Keeps the demo private |
| SEO launch switch (`lib/seo.ts`, robots, sitemap) | Hidden until launch |
| Resend transport (Idempotency-Key, sanitized errors), `EMAIL_ENV` staging allowlist, flush route | Outbox worker |
| CI and E2E workflows, Supabase test harness, Mailpit code reader, contrast test | Testing from day 1 |
| UI primitives (48 px buttons, focus rings, fields) and working rules | Re-tokened to this design |

Not reused: their browser-only session model, the domain code, the branding, and their 1,240-line event/outbox engine. Only its pattern is reused.

## 11. Visual direction

The approved Dec 3 mockup and the reference images are the direction: clean editorial typography, big numbers, restrained gradients, cream and dark surfaces, pill controls, rounded cards. The original "wood and leather study" concept is retired, per the final scope ("avoid excessive wood and leather").

- **Navigation:** Home · Library · Listen · Profile. A pill bar with search on desktop. A labelled bottom tab bar on phones.
- **Home ("Your study"):**
  - Continue-learning hero with a progress ring
  - "Lessons completed" and "Hours studied" tiles (`watched_seconds`)
  - A dark "Your library" panel
- **Library:** a **dimensional bookshelf** of **physical-inspired books**: cover art front, spine with title, slight thickness and shadow. Tilted stacked slabs on phones, a shelf row on desktop. Tapping a book **opens it** (cover swings) into the course page, which itself is static. A "View all" grid sits beside it.
- **Listen:** a **turntable**:
  - The cover is the label. The record spins and eases to a stop.
  - The tonearm mirrors progress and is draggable.
  - The precise straight progress bar stays under the record as the accessible control.
  - Controls: −15 s / play-pause / +15 s, large, with speed, and previous/next lesson in a smaller row.
  - The AirPlay button appears only where supported.
- **Certificate:** a page reveal with a **wax seal** press, then a download.
- **Covers:** generated gradient landscapes with typeset titles in 5 themes (`courses.cover_theme`). An uploaded image overrides it.
- **Palette** (contrast-tested in CI): cream `#F3F0E8`, ink `#141311`, panel `#1A1815`, gold `#C9A35B`, rose-brown `#9A6A55`, sage `#8C9472`.
- **Type:** a tight grotesk for headlines (Inter Tight or similar) and Atkinson Hyperlegible Next for body text at 18px+.
- **Motion:**
  - Framer Motion plus CSS 3D transforms, compositor-only properties (transform, opacity), and `will-change` used sparingly.
  - Every motion has a reduced-motion version: a crossfade or static state.
  - Performance is budgeted and measured on a mid-range Android.
  - There is **no** automatic plain fallback. If something isn't smooth, we fix it.

## 12. Risks and open questions

**Risks**
1. **Schedule.** The full approved scope by Dec 22 is aggressive: about 12 build days for Phase 2, including all signature visuals, quizzes and analytics. The ordering puts the purchase path first, and Dec 23–28 is real buffer. If something slips, the owner decides what moves. Nothing is silently simplified.
2. **Bunny security details.** The embed token formula ambiguity is resolved: the "HMAC" variant is CDN token auth, a different mechanism (reviewer-cited). Still to verify in the day-1 spike: Advanced CDN tokens with `token_path` for HLS, the MP4 fallback rendition names, and whether CDN token auth plays well with the Bunny player.
3. **Stripe live account verification timing.** This is outside our control.
4. **iOS background audio** in a PWA or Safari has OS limits. Lock-screen controls work, but background play after a long lock varies. This will be tested on devices and documented.
5. **Docs access.** Docs could not be fetched directly from this environment (§1). Claims the reviewer cited from Stripe, Bunny, Resend, Vercel and GitHub are re-checked at build time.
6. **Conference-day load on sign-in email.** It's addressed by browser-side OTP calls, raised limits and a paid Resend tier (§4.9). It is proven only by the staging burst test.
7. **Audio remux in a Vercel Function** (if Q3 is approved): the ffmpeg bundle size and run time for long lessons are unproven until the spike. If it fails, the MP4 fallback still plays.

**Open questions for the owner** (defaults in bold):
- **Q1. Auth email delivery:** **Supabase custom SMTP through Resend, with the code-only template exported from React Email** (matches the original spec, fewest moving parts) *or* the Supabase Send Email Hook (renders React Email live, but sign-in then depends on our endpoint being up).
- **Q2. Quizzes default:** **keep the original spec's flag, off by default, which admins can switch on in Settings**, *or* on at launch.
- **Q3. Generating audio from video (revised after review):** **an automatic stream-copy remux in a Vercel Function** (on Bunny "Finished", plus an admin button). Until it's ready, audio plays from the smallest MP4 rendition. *Or* MP4 fallback plus direct upload only: simpler, but listeners stream a video file several times larger than audio, and it doesn't truly "generate" audio as the spec says. Direct audio upload is available either way. The GitHub Actions job is no longer proposed (secrets in GitHub, dispatch token, Actions terms).
- **Q4. Certificates after a full refund:** **keep the certificate** (it records completed study) *or* revoke it automatically.
- **Q5. Refund of a purchase that superseded a complimentary grant:** **access ends** (the admin can re-grant) *or* the free grant comes back automatically.
- **Q6. CAPTCHA on sign-in:** **off at launch, relying on Supabase rate limits** (now per attendee, with OTP calls from the browser), with the Turnstile widget pre-wired behind a setting so it can be switched on during abuse without a deploy. *Or* Cloudflare Turnstile on from launch.
- **Q7. Account deletion and data export:** not in either spec. Propose **"email support to delete your account"** (admin deletes, which cascades) for launch.
- **Q8. Purchase emails:** **one email for a paid purchase (receipt + "you're enrolled")**, with a separate enrollment confirmation only for complimentary grants, *or* two emails per purchase. Either way, turn off Stripe's own automatic receipts so students don't get two, and word the email so it also fits a flagged duplicate order.
- **Q9. Secure email change (new, from review):** **keep it on** (Supabase default): the student enters a code from the old address and one from the new. This stops someone with a stolen session from taking over the account. A student who lost the old inbox goes through support. *Or* turn it off: one code to the new address, plus a notice to the old one. Simpler for older students who lost an old inbox, weaker against takeover.

**Items in the final feature list that were not in the original spec** (flagged, not silently added; each is built minimally):
- Admin refund management, certificate management (fix name, revoke), platform settings, administrator management UI, and the audit log view
- The `/support` page
- Account settings (name, email change) and an email-preferences page (the original only had unsubscribe links)
- Dispute handling
- The "personal dashboard" (from the mockup)

---

# PART 5 — Proposed SQL migration (supabase/migrations/20261203000000_initial_schema.sql, verbatim)

```sql
-- =============================================================================
-- Joshua David Academy: initial schema
-- STATUS: DRAFT FOR INDEPENDENT REVIEW. Not applied to any Supabase project yet.
--
-- Security model in one paragraph:
--   * Two application roles: 'student' and 'admin', stored in profiles.role
--     (database is the source of truth; checked on every request, so revoking
--     admin takes effect immediately). The last admin cannot be removed.
--   * RLS is enabled on every table in `public`. Students read the public
--     catalog and their own rows. Paid lesson data is gated by
--     private.can_view_lesson(). Video IDs and audio paths (lesson_media) are
--     never readable by students; the server reads them with the secret key
--     after checking access and returns only short-lived signed URLs.
--   * There are NO insert/update/delete RLS policies for admins. Admin writes go
--     through server code that re-checks the admin role, then uses the secret
--     key (service_role). Multi-step admin operations are service-role-only
--     RPCs that take p_actor, re-verify it is an admin, and write the audit log
--     in the same transaction.
--   * Student writes are limited to their own profile fields, reflections and
--     questions, plus progress/quiz/certificate RPCs that enforce the rules.
--   * Access is decided in exactly one place: private.has_course_access().
-- =============================================================================

create schema if not exists private;
grant usage on schema private to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.user_role         as enum ('student', 'admin');
create type public.course_status     as enum ('draft', 'published', 'archived');
create type public.video_status      as enum ('none', 'uploading', 'processing', 'ready', 'failed');
create type public.resource_kind     as enum ('study_guide', 'notes', 'other');
create type public.enrollment_source as enum ('purchase', 'coupon', 'complimentary', 'scholarship');
create type public.order_status      as enum ('paid', 'partially_refunded', 'refunded');
create type public.question_status   as enum ('open', 'answered', 'closed');
create type public.email_status      as enum ('queued', 'sending', 'sent', 'failed', 'suppressed');

create function private.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create function private.forbid_change() returns trigger
language plpgsql as $$
begin
  raise exception '% is append-only', tg_table_name using errcode = '42501';
end $$;

-- ---------------------------------------------------------------------------
-- Profiles (one permanent account per student)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                    uuid primary key references auth.users (id) on delete cascade,
  email                 text not null unique check (email = lower(email)),
  full_name             text check (char_length(full_name) <= 120),
  -- Managed only in the database (admin management screen / first-admin
  -- bootstrap). Never taken from user metadata; students cannot update it.
  role                  public.user_role not null default 'student',
  marketing_opt_in      boolean not null default false,  -- announcements
  reminder_emails       boolean not null default true,   -- "pick up where you left off"
  signup_source         text,                            -- e.g. 'conference'
  last_active_at        timestamptz,
  last_reminder_sent_at timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index profiles_admins_idx on public.profiles (role) where role = 'admin';
create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, signup_source)
  values (
    new.id,
    lower(new.email),
    nullif(left(new.raw_user_meta_data ->> 'full_name', 120), ''),
    nullif(left(new.raw_user_meta_data ->> 'signup_source', 40), '')
  )
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.handle_user_email_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = lower(new.email) where id = new.id;
  return new;
end $$;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.handle_user_email_change();

-- The academy must always have at least one admin. Also fires when an admin's
-- auth user is deleted (cascade), so the last admin's account can't be deleted.
create function private.protect_last_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and (tg_op = 'DELETE' or new.role <> 'admin') then
    -- Serialize admin removals: two admins removing each other at the same
    -- moment would otherwise both see "another admin still exists".
    perform pg_advisory_xact_lock(hashtext('jda_admin_membership'));
  end if;
  if old.role = 'admin'
     and (tg_op = 'DELETE' or new.role <> 'admin')
     and not exists (
       select 1 from public.profiles where role = 'admin' and id <> old.id
     ) then
    raise exception 'cannot_remove_last_admin' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger profiles_protect_last_admin before update of role or delete on public.profiles
  for each row execute function private.protect_last_admin();

-- ---------------------------------------------------------------------------
-- Administrative audit log (essential actions only; append-only)
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id          bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id    uuid,          -- no FK: the log outlives accounts
  action      text not null, -- e.g. 'access.grant', 'admin.add', 'course.publish', 'refund.issue'
  target_type text,
  target_id   text,
  details     jsonb not null default '{}'::jsonb
);
create index audit_log_occurred_idx on public.audit_log (occurred_at desc);
create index audit_log_target_idx on public.audit_log (target_type, target_id);
create trigger audit_log_append_only before update or delete on public.audit_log
  for each row execute function private.forbid_change();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function private.forbid_change();

create function private.audit(p_actor uuid, p_action text, p_target_type text, p_target_id text, p_details jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor_id, action, target_type, target_id, details)
  values (p_actor, p_action, p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb));
$$;

-- ---------------------------------------------------------------------------
-- Platform settings (non-secret only; secrets live in env vars)
-- ---------------------------------------------------------------------------
create table public.app_settings (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]*$'),
  value      jsonb not null,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (key, value) values
  ('quizzes_enabled', 'false'::jsonb),           -- spec: quizzes behind a flag, off by default
  ('support_email', '""'::jsonb),
  ('conference_promo_code', '""'::jsonb);

create function private.setting_enabled(p_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select value = 'true'::jsonb from public.app_settings where key = p_key), false);
$$;

-- ---------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------
create table public.courses (
  id                     uuid primary key default gen_random_uuid(),
  slug                   text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title                  text not null check (char_length(title) between 1 and 200),
  subtitle               text,
  description            text,
  cover_image_path       text,          -- path in the PUBLIC `covers` bucket (Decision 3)
  -- Generated cover art (gradient landscape + typeset title) used when no
  -- cover image is uploaded, so every course has a consistent cover.
  cover_theme            text not null default 'gold' check (cover_theme in ('gold', 'rose', 'sage', 'olive', 'dusk')),
  trailer_bunny_video_id text,          -- trailers are public; still played through a signed embed
  price_cents            integer not null default 0 check (price_cents >= 0),
  currency               text not null default 'usd' check (currency ~ '^[a-z]{3}$'),
  -- draft: admins only. published: in catalog. archived: hidden from the
  -- catalog, but students with access keep lifetime access.
  status                 public.course_status not null default 'draft',
  is_featured            boolean not null default false,  -- shown on /conference
  sort_order             integer not null default 0,
  published_at           timestamptz,
  archived_at            timestamptz,
  search_tsv             tsvector generated always as (
                           setweight(to_tsvector('english'::regconfig, coalesce(title, '')), 'A') ||
                           setweight(to_tsvector('english'::regconfig, coalesce(subtitle, '')), 'B') ||
                           setweight(to_tsvector('english'::regconfig, coalesce(description, '')), 'C')
                         ) stored,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index courses_search_idx on public.courses using gin (search_tsv);
create index courses_catalog_idx on public.courses (status, sort_order);
create trigger courses_updated_at before update on public.courses
  for each row execute function private.set_updated_at();

-- Stripe Product/Price per course *per Stripe account and mode*, created
-- lazily. Moving from the test account to the ministry's live account is only
-- an env var change: the first publish/checkout on the new account creates its
-- own Product/Price. (Prices are immutable in Stripe; a price change creates a
-- new Price and archives the old one.)
create table public.stripe_catalog (
  course_id         uuid not null references public.courses (id) on delete cascade,
  stripe_account_id text not null,
  livemode          boolean not null,
  stripe_product_id text not null,
  stripe_price_id   text not null,
  unit_amount       integer not null,
  currency          text not null,
  updated_at        timestamptz not null default now(),
  primary key (course_id, stripe_account_id, livemode)
);

-- Lesson *outline*: safe to show on public course pages.
create table public.lessons (
  id               uuid primary key default gen_random_uuid(),
  course_id        uuid not null references public.courses (id) on delete cascade,
  title            text not null check (char_length(title) between 1 and 200),
  description      text,
  position         integer not null check (position >= 0),
  duration_seconds integer check (duration_seconds >= 0),
  is_free_preview  boolean not null default false,
  published        boolean not null default false,
  search_tsv       tsvector generated always as (
                     setweight(to_tsvector('english'::regconfig, coalesce(title, '')), 'A') ||
                     setweight(to_tsvector('english'::regconfig, coalesce(description, '')), 'B')
                   ) stored,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  -- deferrable so a whole course can be reordered in one transaction
  constraint lessons_course_position_key unique (course_id, position) deferrable initially deferred
);
create index lessons_search_idx on public.lessons using gin (search_tsv);
create trigger lessons_updated_at before update on public.lessons
  for each row execute function private.set_updated_at();

-- Lesson *media*: never readable by students. Server code reads this with the
-- secret key only after checking access, then returns a signed URL.
create table public.lesson_media (
  lesson_id         uuid primary key references public.lessons (id) on delete cascade,
  bunny_video_id    text unique,
  video_status      public.video_status not null default 'none',
  video_error       text,
  upload_filename   text,
  audio_path        text,     -- path in the private `lesson-audio` bucket
  audio_duration_seconds integer check (audio_duration_seconds >= 0),
  caption_languages text[] not null default '{}',
  updated_at        timestamptz not null default now()
);
create trigger lesson_media_updated_at before update on public.lesson_media
  for each row execute function private.set_updated_at();

-- Transcripts: readable by anyone who can watch the lesson.
create table public.lesson_transcripts (
  lesson_id       uuid primary key references public.lessons (id) on delete cascade,
  transcript_text text not null default '',
  -- 'edited' blocks a later Bunny caption webhook from overwriting fixes
  -- (Bible names come through wrong).
  source          text not null default 'bunny' check (source in ('bunny', 'edited')),
  edited_by       uuid references public.profiles (id) on delete set null,
  edited_at       timestamptz,
  transcript_tsv  tsvector generated always as (
                    to_tsvector('english'::regconfig, coalesce(transcript_text, ''))
                  ) stored,
  updated_at      timestamptz not null default now()
);
create index lesson_transcripts_tsv_idx on public.lesson_transcripts using gin (transcript_tsv);
create trigger lesson_transcripts_updated_at before update on public.lesson_transcripts
  for each row execute function private.set_updated_at();

create table public.lesson_resources (
  id           uuid primary key default gen_random_uuid(),
  lesson_id    uuid not null references public.lessons (id) on delete cascade,
  title        text not null,
  storage_path text not null unique,   -- path in the private `lesson-files` bucket
  kind         public.resource_kind not null default 'study_guide',
  size_bytes   bigint,
  position     integer not null default 0,
  created_at   timestamptz not null default now()
);
create index lesson_resources_lesson_idx on public.lesson_resources (lesson_id, position);

create table public.reflection_questions (
  id         uuid primary key default gen_random_uuid(),
  lesson_id  uuid not null references public.lessons (id) on delete cascade,
  prompt     text not null check (char_length(prompt) between 1 and 1000),
  position   integer not null default 0,
  created_at timestamptz not null default now()
);
create index reflection_questions_lesson_idx on public.reflection_questions (lesson_id, position);

-- Private to the student. No admin policy, no admin RPC, never in search,
-- analytics, exports or email payloads.
create table public.reflection_responses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  -- restrict: a prompt students have answered can't be deleted (edit it instead)
  question_id uuid not null references public.reflection_questions (id) on delete restrict,
  response    text not null check (char_length(response) <= 10000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, question_id)
);
create trigger reflection_responses_updated_at before update on public.reflection_responses
  for each row execute function private.set_updated_at();

-- Quizzes: optional multiple-choice check per lesson. They do not gate lesson
-- or course completion (reflections remain the main feature).
create table public.quizzes (
  id           uuid primary key default gen_random_uuid(),
  lesson_id    uuid not null unique references public.lessons (id) on delete cascade,
  title        text not null default 'Check your understanding',
  pass_percent integer not null default 70 check (pass_percent between 1 and 100),
  published    boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger quizzes_updated_at before update on public.quizzes
  for each row execute function private.set_updated_at();

create table public.quiz_questions (
  id          uuid primary key default gen_random_uuid(),
  quiz_id     uuid not null references public.quizzes (id) on delete cascade,
  prompt      text not null check (char_length(prompt) between 1 and 1000),
  explanation text,            -- shown only after submitting (column not granted to students)
  position    integer not null default 0
);
create index quiz_questions_quiz_idx on public.quiz_questions (quiz_id, position);

create table public.quiz_options (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.quiz_questions (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 500),
  is_correct  boolean not null default false,   -- answer key: column not granted to students
  position    integer not null default 0
);
create index quiz_options_question_idx on public.quiz_options (question_id, position);

-- ---------------------------------------------------------------------------
-- Money: orders are separate from access (enrollments)
-- ---------------------------------------------------------------------------
create table public.orders (
  id                         uuid primary key default gen_random_uuid(),
  user_id                    uuid references public.profiles (id) on delete set null,  -- purchaser (sign-in required)
  course_id                  uuid not null references public.courses (id) on delete restrict,
  stripe_checkout_session_id text not null unique,   -- idempotency key for fulfillment
  stripe_payment_intent_id   text unique,            -- null for 100%-off coupons
  stripe_account_id          text not null,
  livemode                   boolean not null,
  currency                   text not null,
  amount_subtotal_cents      integer not null check (amount_subtotal_cents >= 0),
  amount_discount_cents      integer not null default 0 check (amount_discount_cents >= 0),
  amount_total_cents         integer not null check (amount_total_cents >= 0),
  amount_refunded_cents      integer not null default 0 check (amount_refunded_cents >= 0),
  promotion_code             text,
  status                     public.order_status not null default 'paid',
  -- Latest Stripe dispute on this payment (status as reported by Stripe).
  stripe_dispute_id          text,
  -- Values from Stripe's Dispute object (checked 2026-12-03; see docs/PLAN.md).
  dispute_status             text check (dispute_status in (
                               'warning_needs_response', 'warning_under_review', 'warning_closed',
                               'needs_response', 'under_review', 'appeal_needs_response',
                               'appeal_under_review', 'won', 'lost', 'prevented')),
  -- Set when a paid order could not grant access (e.g. the student already
  -- had access through another grant). Admins resolve (usually a refund).
  needs_review               boolean not null default false,
  review_reason              text,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now()
);
create index orders_user_idx on public.orders (user_id);
create index orders_course_created_idx on public.orders (course_id, created_at);
create index orders_review_idx on public.orders (created_at) where needs_review;
create trigger orders_updated_at before update on public.orders
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Access (enrollments) and learning records
-- ---------------------------------------------------------------------------
-- One ACTIVE enrollment per student per course. Revoked enrollments stay as
-- history. Learning progress is keyed by (user, lesson), not by enrollment, so
-- it survives revocation and is there again if the student re-purchases.
create table public.enrollments (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  course_id      uuid not null references public.courses (id) on delete restrict,
  source         public.enrollment_source not null,
  order_id       uuid references public.orders (id) on delete set null,  -- purchase/coupon only
  granted_by     uuid references public.profiles (id) on delete set null, -- complimentary/scholarship
  note           text,
  created_at     timestamptz not null default now(),
  suspended_at   timestamptz,   -- open payment dispute (temporary)
  revoked_at     timestamptz,
  revoked_by     uuid references public.profiles (id) on delete set null,
  -- superseded: a complimentary grant replaced by the student's own purchase
  revoked_reason text check (revoked_reason in ('refund', 'dispute_lost', 'admin', 'superseded')),
  check ((order_id is not null) = (source in ('purchase', 'coupon')))
);
create unique index enrollments_one_active_idx on public.enrollments (user_id, course_id) where revoked_at is null;
create unique index enrollments_order_idx on public.enrollments (order_id) where order_id is not null;
create index enrollments_course_idx on public.enrollments (course_id);

-- A course with students can't go back to draft: drafts are hidden from
-- students, so "Unpublish to edit" would cut paying students off. Edit in
-- place, or archive it (students keep lifetime access).
create function private.protect_enrolled_course() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status <> 'draft' and new.status = 'draft'
     and exists (select 1 from public.enrollments where course_id = new.id and revoked_at is null) then
    raise exception 'course_has_students'
      using errcode = 'P0001', hint = 'Archive the course instead; students keep access.';
  end if;
  return new;
end $$;
create trigger courses_protect_enrolled before update of status on public.courses
  for each row execute function private.protect_enrolled_course();

create table public.lesson_progress (
  user_id               uuid not null references public.profiles (id) on delete cascade,
  -- restrict: a lesson with student history can't be deleted (unpublish it)
  lesson_id             uuid not null references public.lessons (id) on delete restrict,
  last_position_seconds integer not null default 0 check (last_position_seconds >= 0),
  max_position_seconds  integer not null default 0 check (max_position_seconds >= 0),
  -- Approximate time spent, for "Hours studied": each save adds the forward
  -- distance since the last save, capped at 35s (saves come every ~15s).
  watched_seconds       integer not null default 0 check (watched_seconds >= 0),
  completed_at          timestamptz,
  completed_via         text check (completed_via in ('watched', 'manual')),
  updated_at            timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
create index lesson_progress_lesson_idx on public.lesson_progress (lesson_id);

create table public.quiz_attempts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  -- restrict: a quiz (or its lesson) with student attempts can't be deleted; unpublish it
  quiz_id       uuid not null references public.quizzes (id) on delete restrict,
  answers       jsonb not null,   -- {question_id: option_id}
  score_percent integer not null check (score_percent between 0 and 100),
  passed        boolean not null,
  submitted_at  timestamptz not null default now()
);
create index quiz_attempts_user_idx on public.quiz_attempts (user_id, quiz_id, submitted_at desc);

-- Completion rule: a course is complete when every PUBLISHED lesson is
-- complete. A certificate, once issued, is permanent (unless an admin revokes
-- it); lessons added later do not affect it.
create table public.certificates (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles (id) on delete cascade,
  course_id          uuid not null references public.courses (id) on delete restrict,
  certificate_number text not null unique,  -- random, non-sequential (e.g. JDA-7K3M-Q9TX)
  recipient_name     text not null,         -- snapshot at issue time
  course_title       text not null,         -- snapshot at issue time
  issued_at          timestamptz not null default now(),
  revoked_at         timestamptz,
  revoked_reason     text,
  unique (user_id, course_id)
);

-- ---------------------------------------------------------------------------
-- Q&A
-- ---------------------------------------------------------------------------
create table public.questions (
  id          uuid primary key default gen_random_uuid(),
  lesson_id   uuid not null references public.lessons (id) on delete restrict,
  user_id     uuid references public.profiles (id) on delete set null,  -- kept (anonymous) if the account is deleted
  body        text not null check (char_length(body) between 1 and 4000),
  is_public   boolean not null default false,   -- public Q&A never shows the asker's name
  status      public.question_status not null default 'open',
  answered_at timestamptz,
  created_at  timestamptz not null default now()
);
create index questions_inbox_idx on public.questions (status, created_at);
create index questions_lesson_idx on public.questions (lesson_id);
create index questions_user_idx on public.questions (user_id, created_at);

create table public.answers (
  id           uuid primary key default gen_random_uuid(),
  question_id  uuid not null references public.questions (id) on delete cascade,
  author_id    uuid references public.profiles (id) on delete set null,
  author_label text not null default 'Ministry Team',   -- what students see
  body         text not null check (char_length(body) between 1 and 10000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index answers_question_idx on public.answers (question_id);
create trigger answers_updated_at before update on public.answers
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Email outbox: every transactional email is a row written in the same
-- transaction as the event that causes it (purchase, answer, refund...).
-- Sending happens later, so a failed email never blocks fulfillment.
-- dedupe_key makes enqueueing idempotent; the row id is the provider
-- Idempotency-Key, so a retried send is not delivered twice.
-- (Sign-in codes are NOT queued: Supabase Auth sends them itself through
-- Resend custom SMTP, using a code-only template exported from React Email.)
-- ---------------------------------------------------------------------------
create table public.email_outbox (
  id                  uuid primary key default gen_random_uuid(),
  kind                text not null check (kind in (
                        'purchase_receipt', 'access_granted', 'refund_processed',
                        'question_received', 'answer_posted', 'course_completed',
                        'study_reminder', 'announcement')),
  user_id             uuid references public.profiles (id) on delete set null,
  to_email            text not null check (to_email = lower(to_email)),
  dedupe_key          text not null unique,
  payload             jsonb not null default '{}'::jsonb,  -- never reflections, never secrets
  status              public.email_status not null default 'queued',
  attempts            integer not null default 0,
  next_attempt_at     timestamptz not null default now(),
  locked_until        timestamptz,
  provider_message_id text unique,
  last_error          text,
  delivery_status     text check (delivery_status in ('delivered', 'delayed', 'bounced', 'complained')),
  created_at          timestamptz not null default now(),
  sent_at             timestamptz,
  updated_at          timestamptz not null default now()
);
create index email_outbox_due_idx on public.email_outbox (next_attempt_at) where status in ('queued', 'sending');
create trigger email_outbox_updated_at before update on public.email_outbox
  for each row execute function private.set_updated_at();

create function private.enqueue_email(
  p_kind text, p_user uuid, p_to text, p_dedupe_key text, p_payload jsonb
) returns void
language sql security definer set search_path = '' as $$
  insert into public.email_outbox (kind, user_id, to_email, dedupe_key, payload)
  values (p_kind, p_user, lower(p_to), p_dedupe_key, coalesce(p_payload, '{}'::jsonb))
  on conflict (dedupe_key) do nothing;
$$;

create table public.announcements (
  id              uuid primary key default gen_random_uuid(),
  subject         text not null check (char_length(subject) between 1 and 200),
  body            text not null check (char_length(body) between 1 and 20000),
  course_id       uuid references public.courses (id) on delete set null,  -- e.g. "new course" announcement
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  sent_at         timestamptz,
  recipient_count integer
);

-- ---------------------------------------------------------------------------
-- Webhook idempotency
-- ---------------------------------------------------------------------------
create table public.stripe_events (
  id           text primary key,   -- Stripe event ID
  type         text not null,
  livemode     boolean not null,
  processed_at timestamptz not null default now()
);

-- =============================================================================
-- Access helpers (the ONE place access is decided)
-- =============================================================================
create function private.is_admin(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = p_user and role = 'admin');
$$;

-- hasAccess(): admins, or an active (not revoked, not suspended) enrollment.
create function private.has_course_access(p_user uuid, p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user is not null and (
    private.is_admin(p_user)
    or exists (
      select 1 from public.enrollments e
      where e.user_id = p_user
        and e.course_id = p_course
        and e.revoked_at is null
        and e.suspended_at is null
    )
  );
$$;

-- Can this user watch this lesson (video, audio, resources, transcript,
-- reflections, quiz, Q&A)? Free previews still require a (free) account.
create function private.can_view_lesson(p_user uuid, p_lesson uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user is not null and exists (
    select 1
    from public.lessons l
    join public.courses c on c.id = l.course_id
    where l.id = p_lesson
      and (
        private.is_admin(p_user)
        or (
          l.published
          and (
            (c.status = 'published' and l.is_free_preview)
            or (c.status in ('published', 'archived') and private.has_course_access(p_user, c.id))
          )
        )
      )
  );
$$;


-- Public RPC wrappers (the `private` schema is not exposed by the Data API).
create function public.has_course_access(p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_course_access(auth.uid(), p_course);
$$;

-- Server-side hasAccess(userId, courseId): secret key only.
create function public.user_has_course_access(p_user uuid, p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_course_access(p_user, p_course);
$$;

create function public.user_can_view_lesson(p_user uuid, p_lesson uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_view_lesson(p_user, p_lesson);
$$;

-- Server-side admin check used by requireAdmin(). Reads the database on every
-- call, so removing an admin takes effect on their next request.
create function public.user_is_admin(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin(p_user);
$$;

-- =============================================================================
-- Row Level Security
-- =============================================================================
alter table public.profiles             enable row level security;
alter table public.audit_log            enable row level security;
alter table public.app_settings         enable row level security;
alter table public.courses              enable row level security;
alter table public.stripe_catalog       enable row level security;
alter table public.lessons              enable row level security;
alter table public.lesson_media         enable row level security;
alter table public.lesson_transcripts   enable row level security;
alter table public.lesson_resources     enable row level security;
alter table public.reflection_questions enable row level security;
alter table public.reflection_responses enable row level security;
alter table public.quizzes              enable row level security;
alter table public.quiz_questions       enable row level security;
alter table public.quiz_options         enable row level security;
alter table public.quiz_attempts        enable row level security;
alter table public.orders               enable row level security;
alter table public.enrollments          enable row level security;
alter table public.lesson_progress      enable row level security;
alter table public.certificates         enable row level security;
alter table public.questions            enable row level security;
alter table public.answers              enable row level security;
alter table public.email_outbox         enable row level security;
alter table public.announcements        enable row level security;
alter table public.stripe_events        enable row level security;
-- stripe_catalog, stripe_events and email_outbox intentionally have NO policies: secret key only.

-- profiles ------------------------------------------------------------------
create policy "profiles: read own" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "profiles: admins read all" on public.profiles for select to authenticated
  using (private.is_admin((select auth.uid())));
create policy "profiles: update own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Students may only change full_name and the two email preferences (column
-- grants in the Privileges section); role and email are server-only.

-- audit log & settings --------------------------------------------------------
create policy "audit_log: admins read" on public.audit_log for select to authenticated
  using (private.is_admin((select auth.uid())));
create policy "app_settings: readable" on public.app_settings for select to anon, authenticated
  using (true);   -- non-secret by design (see table comment)

-- courses -------------------------------------------------------------------
create policy "courses: published are public" on public.courses for select to anon, authenticated
  using (status = 'published');
create policy "courses: archived courses students have access to" on public.courses for select to authenticated
  using (status = 'archived' and private.has_course_access((select auth.uid()), id));
create policy "courses: admins read all" on public.courses for select to authenticated
  using (private.is_admin((select auth.uid())));

-- lessons (outline only) ----------------------------------------------------
create policy "lessons: published outline is public" on public.lessons for select to anon, authenticated
  using (
    published and exists (
      select 1 from public.courses c where c.id = course_id and c.status = 'published'
    )
  );
create policy "lessons: archived courses students have access to" on public.lessons for select to authenticated
  using (
    published
    and exists (select 1 from public.courses c where c.id = course_id and c.status = 'archived')
    and private.has_course_access((select auth.uid()), course_id)
  );   -- never drafts, even for a student who was granted access
create policy "lessons: admins read all" on public.lessons for select to authenticated
  using (private.is_admin((select auth.uid())));

-- lesson_media: admins only. Students never see video IDs or audio paths.
create policy "lesson_media: admins read" on public.lesson_media for select to authenticated
  using (private.is_admin((select auth.uid())));

-- lesson content gated by can_view_lesson -----------------------------------
create policy "lesson_transcripts: with access" on public.lesson_transcripts for select to authenticated
  using (private.can_view_lesson((select auth.uid()), lesson_id));
create policy "lesson_resources: with access" on public.lesson_resources for select to authenticated
  using (private.can_view_lesson((select auth.uid()), lesson_id));
create policy "reflection_questions: with access" on public.reflection_questions for select to authenticated
  using (private.can_view_lesson((select auth.uid()), lesson_id));

-- reflection_responses: private to the student (admins cannot read them) ------
create policy "reflection_responses: read own" on public.reflection_responses for select to authenticated
  using (user_id = (select auth.uid()));
create policy "reflection_responses: insert own" on public.reflection_responses for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and private.can_view_lesson(
      (select auth.uid()),
      (select q.lesson_id from public.reflection_questions q where q.id = question_id)
    )
  );
create policy "reflection_responses: update own" on public.reflection_responses for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and private.can_view_lesson(
      (select auth.uid()),
      (select q.lesson_id from public.reflection_questions q where q.id = question_id)
    )
  );
create policy "reflection_responses: delete own" on public.reflection_responses for delete to authenticated
  using (user_id = (select auth.uid()));

-- quizzes: visible with lesson access when enabled + published; answer key hidden
create policy "quizzes: with access" on public.quizzes for select to authenticated
  using (
    (published and private.setting_enabled('quizzes_enabled') and private.can_view_lesson((select auth.uid()), lesson_id))
    or private.is_admin((select auth.uid()))
  );
create policy "quiz_questions: with quiz" on public.quiz_questions for select to authenticated
  using (exists (select 1 from public.quizzes z where z.id = quiz_id));        -- quizzes RLS applies
create policy "quiz_options: with question" on public.quiz_options for select to authenticated
  using (exists (select 1 from public.quiz_questions q where q.id = question_id)); -- chained RLS
-- Column privileges (Privileges section): students never receive the answer
-- key (quiz_options.is_correct) or explanations (quiz_questions.explanation).

create policy "quiz_attempts: read own" on public.quiz_attempts for select to authenticated
  using (user_id = (select auth.uid()));
create policy "quiz_attempts: admins read all" on public.quiz_attempts for select to authenticated
  using (private.is_admin((select auth.uid())));

-- orders: purchaser sees own receipts; admins see all (Decision 7) ------------
create policy "orders: read own" on public.orders for select to authenticated
  using (user_id = (select auth.uid()));
create policy "orders: admins read all" on public.orders for select to authenticated
  using (private.is_admin((select auth.uid())));

-- enrollments, progress, certificates: own rows; admins read all -------------
create policy "enrollments: read own" on public.enrollments for select to authenticated
  using (user_id = (select auth.uid()));
create policy "enrollments: admins read all" on public.enrollments for select to authenticated
  using (private.is_admin((select auth.uid())));

create policy "lesson_progress: read own" on public.lesson_progress for select to authenticated
  using (user_id = (select auth.uid()));
create policy "lesson_progress: admins read all" on public.lesson_progress for select to authenticated
  using (private.is_admin((select auth.uid())));
-- Progress writes go through save_lesson_progress() / set_lesson_complete().

create policy "certificates: read own" on public.certificates for select to authenticated
  using (user_id = (select auth.uid()));
create policy "certificates: admins read all" on public.certificates for select to authenticated
  using (private.is_admin((select auth.uid())));
-- Public verification goes through verify_certificate(), never the table.

-- questions & answers -------------------------------------------------------
create policy "questions: read own" on public.questions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "questions: public ones on lessons I can view" on public.questions for select to authenticated
  using (is_public and private.can_view_lesson((select auth.uid()), lesson_id));
create policy "questions: admins read all" on public.questions for select to authenticated
  using (private.is_admin((select auth.uid())));
create policy "questions: ask on lessons I can view" on public.questions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and is_public = false
    and status = 'open'
    and private.can_view_lesson((select auth.uid()), lesson_id)
  );

-- An answer is visible exactly when its question is (questions RLS applies here).
create policy "answers: visible with question" on public.answers for select to authenticated
  using (exists (select 1 from public.questions q where q.id = question_id));

create policy "announcements: admins read" on public.announcements for select to authenticated
  using (private.is_admin((select auth.uid())));

-- Rate limit: 5 questions/hour, 20/day per student, enforced in the database.
-- created_at is always set here (a client-supplied timestamp could dodge the
-- count), and a per-student lock makes parallel inserts count one at a time.
create function private.enforce_question_rate_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.created_at := now();
  perform pg_advisory_xact_lock(hashtextextended('question:' || coalesce(new.user_id::text, ''), 0));
  if (select count(*) from public.questions
      where user_id = new.user_id and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.questions
      where user_id = new.user_id and created_at > now() - interval '1 day') >= 20 then
    raise exception 'question_rate_limited'
      using errcode = 'P0001', hint = 'Please wait a little while before asking another question.';
  end if;
  return new;
end $$;
create trigger questions_rate_limit before insert on public.questions
  for each row execute function private.enforce_question_rate_limit();

-- New question: one email per admin. Payload carries IDs and the question text
-- (questions are visible to admins anyway), never reflections.
create function private.on_question_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_admin record;
begin
  for v_admin in select id, email from public.profiles where role = 'admin' loop
    perform private.enqueue_email('question_received', v_admin.id, v_admin.email,
      'question:' || new.id || ':' || v_admin.id,
      jsonb_build_object('question_id', new.id, 'lesson_id', new.lesson_id));
  end loop;
  return new;
end $$;
create trigger questions_notify_admins after insert on public.questions
  for each row execute function private.on_question_created();

create function private.on_answer_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_q public.questions;
  v_email text;
begin
  update public.questions
     set status = 'answered', answered_at = coalesce(answered_at, now())
   where id = new.question_id
  returning * into v_q;
  select email into v_email from public.profiles where id = v_q.user_id;
  if v_email is not null then
    perform private.enqueue_email('answer_posted', v_q.user_id, v_email,
      'answer:' || new.id,
      jsonb_build_object('question_id', v_q.id, 'lesson_id', v_q.lesson_id, 'answer_id', new.id));
  end if;
  return new;
end $$;
create trigger answers_after_insert after insert on public.answers
  for each row execute function private.on_answer_created();

-- =============================================================================
-- Student RPCs
-- =============================================================================

-- Called by the video or audio player every ~15s and on pause/exit. One
-- position per lesson, shared by video and audio modes. Server-trusted rules:
-- access check, clamp to duration, 90% => complete (never un-completes).
create function public.save_lesson_progress(p_lesson uuid, p_position_seconds integer)
returns public.lesson_progress
language plpgsql security definer set search_path = '' as $$
declare
  v_user     uuid := auth.uid();
  v_duration integer;
  v_pos      integer;
  v_row      public.lesson_progress;
begin
  if v_user is null or not private.can_view_lesson(v_user, p_lesson) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  -- video duration, else the audio file's (audio-only lessons, video still processing)
  select coalesce(l.duration_seconds, m.audio_duration_seconds) into v_duration
    from public.lessons l left join public.lesson_media m on m.lesson_id = l.id
   where l.id = p_lesson;
  v_pos := greatest(0, coalesce(p_position_seconds, 0));
  if v_duration is not null then
    v_pos := least(v_pos, v_duration);
  end if;

  insert into public.lesson_progress as lp (user_id, lesson_id, last_position_seconds, max_position_seconds, watched_seconds)
  values (v_user, p_lesson, v_pos, v_pos, least(v_pos, 35))
  on conflict (user_id, lesson_id) do update
    set last_position_seconds = excluded.last_position_seconds,
        max_position_seconds  = greatest(lp.max_position_seconds, excluded.max_position_seconds),
        watched_seconds       = lp.watched_seconds
                                + least(greatest(excluded.last_position_seconds - lp.last_position_seconds, 0), 35),
        updated_at            = now()
  returning * into v_row;

  if v_row.completed_at is null and v_duration > 0
     and v_row.max_position_seconds >= ceil(v_duration * 0.9) then
    update public.lesson_progress
       set completed_at = now(), completed_via = 'watched'
     where user_id = v_user and lesson_id = p_lesson
    returning * into v_row;
  end if;

  update public.profiles set last_active_at = now() where id = v_user;
  return v_row;
end $$;

create function public.set_lesson_complete(p_lesson uuid, p_complete boolean)
returns public.lesson_progress
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_row  public.lesson_progress;
begin
  if v_user is null or not private.can_view_lesson(v_user, p_lesson) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  insert into public.lesson_progress as lp (user_id, lesson_id, completed_at, completed_via)
  values (v_user, p_lesson,
          case when p_complete then now() end,
          case when p_complete then 'manual' end)
  on conflict (user_id, lesson_id) do update
    set completed_at  = case when p_complete then coalesce(lp.completed_at, now()) end,
        completed_via = case when p_complete then coalesce(lp.completed_via, 'manual') end,
        updated_at    = now()
  returning * into v_row;

  update public.profiles set last_active_at = now() where id = v_user;
  return v_row;
end $$;

-- Grade a quiz attempt on the server. Returns per-question correctness, the
-- correct option and the explanation (only after submitting).
create function public.submit_quiz_attempt(p_quiz uuid, p_answers jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user    uuid := auth.uid();
  v_quiz    public.quizzes;
  v_total   integer;
  v_correct integer;
  v_score   integer;
  v_results jsonb;
begin
  select * into v_quiz from public.quizzes where id = p_quiz;
  if v_user is null or v_quiz.id is null or not v_quiz.published
     or not private.setting_enabled('quizzes_enabled')
     or not private.can_view_lesson(v_user, v_quiz.lesson_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if (select count(*) from public.quiz_attempts
      where user_id = v_user and quiz_id = p_quiz and submitted_at > now() - interval '1 minute') >= 5 then
    raise exception 'quiz_rate_limited' using errcode = 'P0001';
  end if;
  -- Every question must have a valid answer, or feedback would reveal the key.
  if not exists (select 1 from public.quiz_questions where quiz_id = p_quiz)
     or exists (select 1 from public.quiz_questions q
                where q.quiz_id = p_quiz
                  and not exists (select 1 from public.quiz_options o
                                  where o.question_id = q.id and o.id::text = (p_answers ->> q.id::text))) then
    raise exception 'incomplete_attempt' using errcode = 'P0001', hint = 'Answer every question before submitting.';
  end if;

  select count(*),
         count(*) filter (where o.is_correct),
         coalesce(jsonb_agg(jsonb_build_object(
           'question_id', q.id,
           'chosen_option_id', o.id,
           'correct', coalesce(o.is_correct, false),
           'correct_option_id', (select k.id from public.quiz_options k where k.question_id = q.id and k.is_correct order by k.position limit 1),
           'explanation', q.explanation
         ) order by q.position), '[]'::jsonb)
    into v_total, v_correct, v_results
    from public.quiz_questions q
    left join public.quiz_options o
      on o.question_id = q.id and o.id::text = (p_answers ->> q.id::text)
   where q.quiz_id = p_quiz;

  v_score := case when v_total = 0 then 0 else round(100.0 * v_correct / v_total)::integer end;
  insert into public.quiz_attempts (user_id, quiz_id, answers, score_percent, passed)
  values (v_user, p_quiz, coalesce(p_answers, '{}'::jsonb), v_score, v_score >= v_quiz.pass_percent);

  return jsonb_build_object('score_percent', v_score, 'passed', v_score >= v_quiz.pass_percent, 'results', v_results);
end $$;

-- Certificate numbers: JDA-XXXX-XXXX from an alphabet without look-alike
-- characters (no 0/O, 1/I/L, U), so they can be read aloud. ~39 random bits,
-- taken from random (non-version) bytes of two v4 UUIDs.
create function private.new_certificate_number() returns text
language plpgsql volatile set search_path = '' as $$
declare
  v_alphabet constant text := '23456789ABCDEFGHJKMNPQRSTVWXYZ';
  v_bytes bytea := uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid());
  v_pos   integer[] := array[0, 1, 2, 3, 4, 5, 16, 17];
  v_out   text := '';
  i       integer;
begin
  foreach i in array v_pos loop
    v_out := v_out || substr(v_alphabet, 1 + (get_byte(v_bytes, i) % 30), 1);
  end loop;
  return 'JDA-' || substr(v_out, 1, 4) || '-' || substr(v_out, 5, 4);
end $$;

-- Issue (or return) the student's certificate once every published lesson is
-- complete. Requires current access and a name on the profile.
create function public.issue_my_certificate(p_course uuid)
returns public.certificates
language plpgsql security definer set search_path = '' as $$
declare
  v_user  uuid := auth.uid();
  v_name  text;
  v_email text;
  v_title text;
  v_cert  public.certificates;
  v_try   integer := 0;
begin
  if v_user is null or not private.has_course_access(v_user, p_course) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into v_cert from public.certificates where user_id = v_user and course_id = p_course;
  if found then
    return v_cert;
  end if;
  if exists (
    select 1 from public.lessons l
    where l.course_id = p_course and l.published
      and not exists (select 1 from public.lesson_progress p
                      where p.user_id = v_user and p.lesson_id = l.id and p.completed_at is not null)
  ) or not exists (select 1 from public.lessons l where l.course_id = p_course and l.published) then
    raise exception 'course_not_complete' using errcode = 'P0001';
  end if;
  select full_name, email into v_name, v_email from public.profiles where id = v_user;
  if coalesce(trim(v_name), '') = '' then
    raise exception 'name_required' using errcode = 'P0001', hint = 'Add your name so it can be printed on the certificate.';
  end if;
  select title into v_title from public.courses where id = p_course;

  loop   -- retry on the (astronomically rare) certificate-number collision
    begin
      insert into public.certificates (user_id, course_id, certificate_number, recipient_name, course_title)
      values (v_user, p_course, private.new_certificate_number(), trim(v_name), v_title)
      on conflict (user_id, course_id) do nothing
      returning * into v_cert;
      exit;
    exception when unique_violation then
      v_try := v_try + 1;
      if v_try >= 3 then raise; end if;
    end;
  end loop;
  if v_cert.id is null then   -- concurrent call won the race
    select * into v_cert from public.certificates where user_id = v_user and course_id = p_course;
  else
    perform private.enqueue_email('course_completed', v_user, v_email, 'certificate:' || v_cert.id,
      jsonb_build_object('certificate_id', v_cert.id, 'course_id', p_course));
  end if;
  return v_cert;
end $$;

-- Public certificate check for /verify/[number]. Returns only what's printed.
create function public.verify_certificate(p_number text)
returns table (recipient_name text, course_title text, issued_at timestamptz, is_valid boolean)
language sql stable security definer set search_path = '' as $$
  select c.recipient_name, c.course_title, c.issued_at, c.revoked_at is null
  from public.certificates c
  where c.certificate_number = upper(trim(p_number));
$$;

-- Full-text search across courses, lessons and transcripts (Decision 5).
-- A locked lesson can only MATCH and RANK on its public title/description:
-- transcript text affects neither whether it appears nor where it ranks, and
-- its snippet never comes from the transcript. Students with access search the
-- full transcript. Draft/unpublished content never appears.
create function public.search_catalog(p_query text, p_limit integer default 30)
returns table (
  result_type  text,
  course_id    uuid,
  course_slug  text,
  course_title text,
  lesson_id    uuid,
  lesson_title text,
  snippet      text,
  locked       boolean,
  score        real
)
language sql stable security definer set search_path = '' as $$
  with q as (
    select websearch_to_tsquery('english'::regconfig, left(coalesce(p_query, ''), 200)) as tsq
  ),
  course_hits (result_type, course_id, course_slug, course_title, lesson_id, lesson_title, snippet, locked, score) as (
    select 'course'::text, c.id, c.slug, c.title, null::uuid, null::text,
           ts_headline('english'::regconfig, coalesce(c.subtitle, '') || ' ' || coalesce(c.description, ''), q.tsq,
                       'MaxWords=30, MinWords=12, MaxFragments=1'),
           false,
           ts_rank(c.search_tsv, q.tsq) * 1.5
    from public.courses c, q
    where c.status = 'published' and c.search_tsv @@ q.tsq
  ),
  candidates as (
    select l.id, l.title, l.description, l.search_tsv, c.id as course_id, c.slug, c.title as course_title,
           t.transcript_text, t.transcript_tsv,
           private.can_view_lesson(auth.uid(), l.id) as can_view
    from public.lessons l
    join public.courses c on c.id = l.course_id
    left join public.lesson_transcripts t on t.lesson_id = l.id
    cross join q
    where l.published
      and (c.status = 'published'
           or (c.status = 'archived' and private.has_course_access(auth.uid(), c.id)))
      and (l.search_tsv @@ q.tsq or t.transcript_tsv @@ q.tsq)
  ),
  lesson_matches as (
    select m.*,
           (m.can_view and coalesce(m.transcript_tsv @@ q.tsq, false)) as in_transcript,
           ts_rank(m.search_tsv, q.tsq)
             + case when m.can_view then coalesce(ts_rank(m.transcript_tsv, q.tsq), 0) * 0.6 else 0 end as score
    from candidates m, q
    where m.search_tsv @@ q.tsq or (m.can_view and m.transcript_tsv @@ q.tsq)
    order by score desc
    limit greatest(1, least(coalesce(p_limit, 30), 50))
  ),
  lesson_hits (result_type, course_id, course_slug, course_title, lesson_id, lesson_title, snippet, locked, score) as (
    select 'lesson'::text, m.course_id, m.slug, m.course_title, m.id, m.title,
           case
             when m.in_transcript then
               ts_headline('english'::regconfig, m.transcript_text, q.tsq,
                           'MaxWords=30, MinWords=12, MaxFragments=1')
             else
               ts_headline('english'::regconfig, coalesce(m.description, m.title), q.tsq,
                           'MaxWords=30, MinWords=12, MaxFragments=1')
           end,
           not m.can_view,
           m.score
    from lesson_matches m, q
  )
  select * from (
    select * from course_hits
    union all
    select * from lesson_hits
  ) r
  order by r.score desc
  limit greatest(1, least(coalesce(p_limit, 30), 50));
$$;

-- =============================================================================
-- Admin RPCs (secret key only). Server code calls requireAdmin() first; these
-- re-verify p_actor in the same transaction and write the audit log.
-- =============================================================================
create function private.assert_admin(p_actor uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin(p_actor) then
    raise exception 'admin_required' using errcode = '42501';
  end if;
end $$;

-- First-admin bootstrap: only works while the academy has NO admin. Server
-- calls it on sign-in when the user's verified email is in ADMIN_BOOTSTRAP_EMAILS.
-- After that, the database is the only source of truth.
create function public.bootstrap_first_admin(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('jda_bootstrap_first_admin'));
  if exists (select 1 from public.profiles where role = 'admin') then
    return false;
  end if;
  update public.profiles set role = 'admin' where id = p_user;
  if not found then
    return false;
  end if;
  perform private.audit(null, 'admin.bootstrap', 'profile', p_user::text, '{}'::jsonb);
  return true;
end $$;

create function public.set_admin_role(p_actor uuid, p_target uuid, p_is_admin boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin(p_actor);
  update public.profiles
     set role = case when p_is_admin then 'admin'::public.user_role else 'student'::public.user_role end
   where id = p_target;
  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  perform private.audit(p_actor, case when p_is_admin then 'admin.add' else 'admin.remove' end,
                        'profile', p_target::text, '{}'::jsonb);
end $$;

-- Complimentary / scholarship access. Returns 'granted' or 'already_has_access'.
create function public.grant_course_access(
  p_actor uuid, p_user uuid, p_course uuid, p_source public.enrollment_source, p_note text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_id    uuid;
  v_email text;
begin
  perform private.assert_admin(p_actor);
  if p_source not in ('complimentary', 'scholarship') then
    raise exception 'invalid_source' using errcode = '22023';
  end if;
  insert into public.enrollments (user_id, course_id, source, granted_by, note)
  values (p_user, p_course, p_source, p_actor, p_note)
  on conflict do nothing
  returning id into v_id;
  if v_id is null then
    return 'already_has_access';
  end if;
  select email into v_email from public.profiles where id = p_user;
  perform private.enqueue_email('access_granted', p_user, v_email, 'access:' || v_id,
    jsonb_build_object('enrollment_id', v_id, 'course_id', p_course));
  perform private.audit(p_actor, 'access.grant', 'enrollment', v_id::text,
    jsonb_build_object('user_id', p_user, 'course_id', p_course, 'source', p_source));
  return 'granted';
end $$;

create function public.revoke_course_access(p_actor uuid, p_enrollment uuid, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin(p_actor);
  update public.enrollments
     set revoked_at = now(), revoked_by = p_actor, revoked_reason = 'admin',
         note = coalesce(p_note, note)
   where id = p_enrollment and revoked_at is null;
  if not found then
    raise exception 'enrollment_not_active' using errcode = 'P0002';
  end if;
  perform private.audit(p_actor, 'access.revoke', 'enrollment', p_enrollment::text,
    jsonb_build_object('note', p_note));
end $$;

create function public.revoke_certificate(p_actor uuid, p_certificate uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin(p_actor);
  update public.certificates set revoked_at = now(), revoked_reason = p_reason
   where id = p_certificate and revoked_at is null;
  if not found then
    raise exception 'certificate_not_active' using errcode = 'P0002';
  end if;
  perform private.audit(p_actor, 'certificate.revoke', 'certificate', p_certificate::text,
    jsonb_build_object('reason', p_reason));
end $$;

-- Generic audit entry for single-row admin actions done by server code
-- (publish/archive course, settings change, refund issued, transcript edit...).
create function public.log_admin_action(
  p_actor uuid, p_action text, p_target_type text, p_target_id text, p_details jsonb default '{}'::jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin(p_actor);
  perform private.audit(p_actor, p_action, p_target_type, p_target_id, p_details);
end $$;

-- Reorder a course's lessons atomically.
create function public.reorder_lessons(p_actor uuid, p_course uuid, p_lesson_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin(p_actor);
  if (select count(*) from public.lessons where course_id = p_course) <> coalesce(array_length(p_lesson_ids, 1), 0)
     or exists (select 1 from unnest(p_lesson_ids) x(id)
                where not exists (select 1 from public.lessons l where l.id = x.id and l.course_id = p_course)) then
    raise exception 'lesson list does not match course';
  end if;
  update public.lessons l
     set position = o.ord - 1
    from unnest(p_lesson_ids) with ordinality as o(id, ord)
   where l.id = o.id;
end $$;

-- Send an announcement to every student who opted in to announcements.
-- announcements.course_id is only a link in the email (e.g. "new course").
-- Idempotent: a second call does nothing.
create function public.queue_announcement(p_actor uuid, p_announcement uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_a     public.announcements;
  v_count integer;
begin
  perform private.assert_admin(p_actor);
  select * into v_a from public.announcements where id = p_announcement for update;
  if v_a.id is null then
    raise exception 'announcement_not_found' using errcode = 'P0002';
  end if;
  if v_a.sent_at is not null then
    return v_a.recipient_count;
  end if;
  insert into public.email_outbox (kind, user_id, to_email, dedupe_key, payload)
  select 'announcement', p.id, p.email, 'announcement:' || v_a.id || ':' || p.id,
         jsonb_build_object('announcement_id', v_a.id)
  from public.profiles p
  where p.marketing_opt_in   -- every opted-in account; course_id only adds a link
  on conflict (dedupe_key) do nothing;
  get diagnostics v_count = row_count;
  update public.announcements set sent_at = now(), recipient_count = v_count where id = v_a.id;
  perform private.audit(p_actor, 'announcement.send', 'announcement', v_a.id::text,
    jsonb_build_object('recipients', v_count));
  return v_count;
end $$;

-- =============================================================================
-- Stripe RPCs (secret key only; called from verified webhooks and the
-- reconciliation job). The handler always re-fetches the object from Stripe and
-- passes its CURRENT state, so duplicate and out-of-order events converge.
--
-- Every function that changes a student's access to a course first takes
-- private.lock_purchase(user, course), so fulfillment, refunds and disputes
-- for the same student and course run one at a time.
-- =============================================================================

create function private.lock_purchase(p_user uuid, p_course uuid) returns void
language sql set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended('purchase:' || coalesce(p_user::text, 'none') || ':' || p_course::text, 0));
$$;

-- After an order loses its enrollment (full refund, lost dispute), the student
-- may hold another paid order for the same course that never got access (a
-- duplicate purchase flagged 'already_enrolled'). Access moves to that order,
-- so a student never holds a paid, unrefunded order without access.
-- Caller holds lock_purchase(p_user, p_course). Returns true if access moved.
create function private.transfer_access_to_other_paid_order(p_user uuid, p_course uuid, p_from_order uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  if p_user is null or exists (select 1 from public.enrollments
                               where user_id = p_user and course_id = p_course and revoked_at is null) then
    return false;
  end if;
  select o.* into v_order
    from public.orders o
   where o.user_id = p_user and o.course_id = p_course and o.id <> p_from_order
     and o.status in ('paid', 'partially_refunded')
     and (o.dispute_status is null or o.dispute_status in ('won', 'warning_closed', 'prevented'))
     and not exists (select 1 from public.enrollments e where e.order_id = o.id)
   order by o.created_at
   limit 1
   for update;
  if not found then
    return false;
  end if;
  insert into public.enrollments (user_id, course_id, source, order_id)
  values (p_user, p_course,
          case when v_order.amount_discount_cents > 0 then 'coupon' else 'purchase' end::public.enrollment_source,
          v_order.id);
  update public.orders set needs_review = false, review_reason = 'access_transferred' where id = v_order.id;
  perform private.audit(null, 'access.transferred', 'order', v_order.id::text,
    jsonb_build_object('from_order_id', p_from_order, 'course_id', p_course, 'user_id', p_user));
  return true;
end $$;

-- Fulfill a paid (or 100%-off) Checkout Session. Idempotent: the unique
-- constraint on orders.stripe_checkout_session_id makes a replay a no-op.
-- Money has already moved, so this never refuses a paid session:
--  * p_review_reason (e.g. 'price_mismatch' from the handler's check of
--    metadata.course_id + Product ID + amount) flags the order but still
--    grants access;
--  * an unknown user (account deleted between checkout and payment) records
--    a flagged order with no access, for an admin to refund.
create function public.fulfill_checkout_session(
  p_session_id        text,
  p_payment_intent_id text,
  p_user_id           uuid,
  p_course_id         uuid,
  p_currency          text,
  p_subtotal_cents    integer,
  p_discount_cents    integer,
  p_total_cents       integer,
  p_promotion_code    text,
  p_stripe_account_id text,
  p_livemode          boolean,
  p_review_reason     text default null
) returns table (order_id uuid, created boolean, already_enrolled boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_order  uuid;
  v_enr    uuid;
  v_email  text;
  v_source public.enrollment_source :=
    case when coalesce(p_discount_cents, 0) > 0 then 'coupon' else 'purchase' end::public.enrollment_source;
begin
  select email into v_email from public.profiles where id = p_user_id;
  perform private.lock_purchase(case when v_email is null then null else p_user_id end, p_course_id);

  insert into public.orders (
    user_id, course_id, stripe_checkout_session_id, stripe_payment_intent_id,
    stripe_account_id, livemode, currency, amount_subtotal_cents, amount_discount_cents,
    amount_total_cents, promotion_code, needs_review, review_reason
  ) values (
    case when v_email is null then null else p_user_id end, p_course_id, p_session_id, p_payment_intent_id,
    p_stripe_account_id, p_livemode, p_currency, p_subtotal_cents, coalesce(p_discount_cents, 0),
    p_total_cents, p_promotion_code,
    v_email is null or p_review_reason is not null,
    case when v_email is null then 'unknown_user' else p_review_reason end
  )
  on conflict (stripe_checkout_session_id) do nothing
  returning id into v_order;

  if v_order is null then
    select o.id into v_order from public.orders o where o.stripe_checkout_session_id = p_session_id;
    return query select v_order, false, false;
    return;
  end if;

  if v_email is null then
    perform private.audit(null, 'order.unknown_user', 'order', v_order::text,
      jsonb_build_object('session_id', p_session_id, 'user_id', p_user_id));
    return query select v_order, true, false;
    return;
  end if;

  insert into public.enrollments (user_id, course_id, source, order_id)
  values (p_user_id, p_course_id, v_source, v_order)
  on conflict do nothing
  returning id into v_enr;

  if v_enr is null then
    -- The student already has an active enrollment. Checkout refuses to start
    -- for owned courses, so this only happens in a race.
    --  * complimentary/scholarship grant: the paid enrollment replaces it, so
    --    access no longer depends on a revocable free grant.
    --  * already paid (second tab): keep the first purchase, flag this order
    --    for an admin to refund. If the first order is later refunded or lost
    --    in a dispute, access moves to this one (transfer_access_...).
    update public.enrollments e
       set revoked_at = now(), revoked_reason = 'superseded'
     where e.user_id = p_user_id and e.course_id = p_course_id and e.revoked_at is null
       and e.order_id is null and e.suspended_at is null;
    if found then
      insert into public.enrollments (user_id, course_id, source, order_id)
      values (p_user_id, p_course_id, v_source, v_order)
      returning id into v_enr;
    else
      update public.orders set needs_review = true, review_reason = 'already_enrolled' where id = v_order;
    end if;
  end if;

  perform private.enqueue_email('purchase_receipt', p_user_id, v_email, 'receipt:' || v_order,
    jsonb_build_object('order_id', v_order, 'course_id', p_course_id));
  return query select v_order, true, v_enr is null;
end $$;

-- Apply the CURRENT refunded amount of the order's charge.
--   full refund -> revoke the enrollment this order created (access moves to
--                  another paid order of the same course, if there is one)
--   partial     -> keep access
--   refund reversed/failed (amount drops below total) -> restore access if the
--   enrollment was revoked by refund and the student has no other active one.
-- Returns the order status, or 'order_not_found' (webhook returns 500, Stripe retries).
create function public.apply_refund_state(p_payment_intent_id text, p_amount_refunded_cents integer) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_order  public.orders;
  v_status public.order_status;
  v_email  text;
begin
  select * into v_order from public.orders where stripe_payment_intent_id = p_payment_intent_id;
  if not found then
    return 'order_not_found';
  end if;
  perform private.lock_purchase(v_order.user_id, v_order.course_id);
  select * into v_order from public.orders where id = v_order.id for update;   -- fresh state after the lock

  v_status := case
    when p_amount_refunded_cents >= v_order.amount_total_cents and v_order.amount_total_cents > 0 then 'refunded'
    when p_amount_refunded_cents > 0 then 'partially_refunded'
    else 'paid'
  end;

  update public.orders
     set amount_refunded_cents = p_amount_refunded_cents, status = v_status,
         needs_review = case when v_status = 'refunded' then false else needs_review end
   where id = v_order.id;

  if v_status = 'refunded' then
    update public.enrollments set revoked_at = now(), revoked_reason = 'refund'
     where order_id = v_order.id and revoked_at is null;
    perform private.transfer_access_to_other_paid_order(v_order.user_id, v_order.course_id, v_order.id);
  else
    update public.enrollments e set revoked_at = null, revoked_reason = null
     where e.order_id = v_order.id and e.revoked_reason = 'refund'
       and not exists (select 1 from public.enrollments o
                       where o.user_id = e.user_id and o.course_id = e.course_id and o.revoked_at is null);
  end if;

  if p_amount_refunded_cents > v_order.amount_refunded_cents and v_order.user_id is not null then
    select email into v_email from public.profiles where id = v_order.user_id;
    perform private.enqueue_email('refund_processed', v_order.user_id, v_email,
      'refund:' || v_order.id || ':' || p_amount_refunded_cents,
      jsonb_build_object('order_id', v_order.id, 'amount_refunded_cents', p_amount_refunded_cents,
                         'full', v_status = 'refunded'));
  end if;
  return v_status::text;
end $$;

-- Apply the CURRENT status of a dispute on the order's charge.
--   open (needs_response, under_review, appeal_*, warning_needs_response,
--         warning_under_review)                     -> suspend access
--   won / warning_closed / prevented                -> lift the suspension
--   lost                                            -> revoke access (access
--                  moves to another paid order of the same course, if any)
-- ('prevented' is treated as "no chargeback"; if the merchant refunded to
-- prevent it, the refund webhook applies the refund rule separately.)
-- Stripe escalates an inquiry in place on the same dispute object, so one
-- charge normally has one dispute. If a second dispute shows up, an event for
-- one dispute never overrides another dispute that is still open: it returns
-- 'ignored_other_dispute_open' and flags the order for an admin.
-- An unknown status raises: the webhook returns 500 and alerts, rather than
-- silently guessing about access.
create function public.apply_dispute_state(p_payment_intent_id text, p_dispute_id text, p_status text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  if p_status is null or p_status not in ('needs_response', 'under_review', 'warning_needs_response',
       'warning_under_review', 'warning_closed', 'appeal_needs_response', 'appeal_under_review',
       'won', 'lost', 'prevented') then
    raise exception 'unknown_dispute_status %', p_status using errcode = '22023';
  end if;
  select * into v_order from public.orders where stripe_payment_intent_id = p_payment_intent_id;
  if not found then
    return 'order_not_found';
  end if;
  perform private.lock_purchase(v_order.user_id, v_order.course_id);
  select * into v_order from public.orders where id = v_order.id for update;

  if v_order.stripe_dispute_id is not null and v_order.stripe_dispute_id <> p_dispute_id
     and v_order.dispute_status in ('needs_response', 'under_review', 'warning_needs_response',
                                    'warning_under_review', 'appeal_needs_response', 'appeal_under_review') then
    update public.orders set needs_review = true, review_reason = 'multiple_disputes' where id = v_order.id;
    return 'ignored_other_dispute_open';
  end if;

  update public.orders set stripe_dispute_id = p_dispute_id, dispute_status = p_status where id = v_order.id;

  if p_status in ('needs_response', 'under_review', 'warning_needs_response', 'warning_under_review',
                  'appeal_needs_response', 'appeal_under_review') then
    update public.enrollments set suspended_at = coalesce(suspended_at, now())
     where order_id = v_order.id and revoked_at is null;
  elsif p_status in ('won', 'warning_closed', 'prevented') then
    update public.enrollments set suspended_at = null
     where order_id = v_order.id;
  elsif p_status = 'lost' then
    update public.enrollments set suspended_at = null, revoked_at = now(), revoked_reason = 'dispute_lost'
     where order_id = v_order.id and revoked_at is null;
    perform private.transfer_access_to_other_paid_order(v_order.user_id, v_order.course_id, v_order.id);
  end if;
  return p_status;
end $$;

-- =============================================================================
-- Email worker RPCs (secret key only)
-- =============================================================================
-- Claim due jobs. Stale 'sending' rows (worker died mid-send) become claimable
-- again after their lock expires, but only until attempts reaches 8; after
-- that they are 'failed' and show in the admin email log. Preferences and the
-- recipient address are re-read from profiles at claim time, so a student who
-- changed their email or opted out isn't mailed at the old address/choice.
create function public.claim_email_jobs(p_limit integer default 20)
returns setof public.email_outbox
language plpgsql security definer set search_path = '' as $$
begin
  update public.email_outbox
     set status = 'failed', locked_until = null, last_error = 'abandoned_after_max_attempts'
   where status = 'sending' and locked_until < now() and attempts >= 8;

  update public.email_outbox o
     set status = 'suppressed', last_error = 'preference_off'
   where o.status = 'queued'
     and ((o.kind = 'announcement' and not exists (select 1 from public.profiles p where p.id = o.user_id and p.marketing_opt_in))
       or (o.kind = 'study_reminder' and not exists (select 1 from public.profiles p where p.id = o.user_id and p.reminder_emails)));

  -- Optional mail never goes to an address that bounced or marked us as spam
  -- (protects the domain's reputation, so sign-in codes keep landing).
  update public.email_outbox o
     set status = 'suppressed', last_error = 'address_bounced_or_complained'
   where o.status = 'queued' and o.kind in ('announcement', 'study_reminder')
     and exists (select 1 from public.email_outbox b
                  where b.to_email = coalesce((select p.email from public.profiles p where p.id = o.user_id), o.to_email)
                    and b.delivery_status in ('bounced', 'complained'));

  return query
  update public.email_outbox o
     set status = 'sending', attempts = o.attempts + 1, locked_until = now() + interval '2 minutes',
         to_email = coalesce((select p.email from public.profiles p where p.id = o.user_id), o.to_email)
   where o.id in (
     select id from public.email_outbox
      where (status = 'queued' and next_attempt_at <= now())
         or (status = 'sending' and locked_until < now())
      order by next_attempt_at
      limit greatest(1, least(coalesce(p_limit, 20), 100))
      for update skip locked
   )
  returning o.*;
end $$;

create function public.complete_email_job(p_id uuid, p_provider_message_id text) returns void
language sql security definer set search_path = '' as $$
  update public.email_outbox
     set status = 'sent', sent_at = now(), provider_message_id = p_provider_message_id,
         locked_until = null, last_error = null
   where id = p_id and status = 'sending';
$$;

-- Retryable failures back off exponentially (1, 2, 4 ... 60 min); after 8
-- attempts, or a permanent error, the job is 'failed' and shows in the admin
-- email log for a manual retry.
create function public.fail_email_job(p_id uuid, p_error text, p_retryable boolean) returns void
language sql security definer set search_path = '' as $$
  update public.email_outbox
     set status = case when p_retryable and attempts < 8 then 'queued'::public.email_status else 'failed'::public.email_status end,
         next_attempt_at = now() + least(interval '60 minutes', interval '1 minute' * power(2, attempts - 1)),
         locked_until = null,
         last_error = left(p_error, 200)
   where id = p_id and status = 'sending';
$$;

-- Delivery tracking from verified Resend webhooks.
create function public.record_email_delivery(p_provider_message_id text, p_delivery_status text) returns void
language sql security definer set search_path = '' as $$
  update public.email_outbox set delivery_status = p_delivery_status
   where provider_message_id = p_provider_message_id;
$$;


-- =============================================================================
-- Privileges. Supabase no longer grants anon/authenticated/service_role access
-- to new tables and functions automatically, and RLS only filters rows the
-- role can already reach. So every privilege is granted here, explicitly and
-- minimally; anything not listed is denied.
-- =============================================================================
revoke all on all tables    in schema public  from anon, authenticated;
revoke all on all functions in schema public  from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

-- Server (secret key). Bypasses RLS; used only by server code after its own checks.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Visitors and students: catalog and public settings (RLS filters rows).
grant select on public.courses, public.lessons, public.app_settings to anon, authenticated;

-- Signed-in users (RLS filters every table to their own rows / accessible lessons;
-- admin rows through private.is_admin).
grant select on
  public.profiles, public.lesson_media, public.lesson_transcripts, public.lesson_resources,
  public.reflection_questions, public.reflection_responses, public.quizzes, public.quiz_attempts,
  public.orders, public.enrollments, public.lesson_progress, public.certificates,
  public.questions, public.answers, public.audit_log, public.announcements
to authenticated;
-- Never the answer key (is_correct) or explanations: those come only from submit_quiz_attempt.
grant select (id, quiz_id, prompt, position) on public.quiz_questions to authenticated;
grant select (id, question_id, body, position) on public.quiz_options  to authenticated;

-- Student writes (everything else goes through RPCs or the server).
grant update (full_name, marketing_opt_in, reminder_emails) on public.profiles to authenticated;
grant insert (user_id, question_id, response), update (response), delete on public.reflection_responses to authenticated;
grant insert (lesson_id, user_id, body) on public.questions to authenticated;

-- Helpers used inside RLS policies (evaluated as the calling role).
grant execute on function
  private.is_admin(uuid), private.has_course_access(uuid, uuid),
  private.can_view_lesson(uuid, uuid), private.setting_enabled(text)
to anon, authenticated, service_role;

-- Student RPCs.
grant execute on function
  public.has_course_access(uuid),
  public.save_lesson_progress(uuid, integer),
  public.set_lesson_complete(uuid, boolean),
  public.submit_quiz_attempt(uuid, jsonb),
  public.issue_my_certificate(uuid)
to authenticated;

-- Public RPCs.
grant execute on function public.search_catalog(text, integer), public.verify_certificate(text) to anon, authenticated;

-- =============================================================================
-- Storage buckets. Covers are public (Decision 3). Everything else is private
-- and served via short-lived signed URLs created by the server after an access
-- check; uploads use server-issued signed upload URLs. No storage.objects
-- policies for students.
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('covers',       'covers',       true,  10485760,  array['image/jpeg', 'image/png', 'image/webp']),
  ('lesson-files', 'lesson-files', false, 52428800,  array['application/pdf']),
  ('lesson-audio', 'lesson-audio', false, 524288000, array['audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/mpeg'])
on conflict (id) do nothing;
```

---

# PART 6 — Database tests (verbatim)

## 6.1 supabase/tests/supabase_stubs.sql — minimal stand-ins for Supabase's roles, auth schema and storage schema

```sql
-- Minimal stand-ins for what Supabase provides, so the migration and RLS tests
-- can run against plain Postgres (CI or local). Not applied to Supabase.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin noinherit bypassrls; end if;
end $$;

create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(coalesce(
    current_setting('request.jwt.claim.sub', true),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  ), '')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

create schema storage;
create table storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);

-- Current Supabase platform behavior: the API roles can use the public
-- schema, but new tables get NO automatic grants for anon/authenticated
-- (https://supabase.com/changelog/45329). Functions keep Postgres' default
-- EXECUTE for PUBLIC, so the migration must revoke what it doesn't intend.
-- The migration grants everything it needs explicitly.
grant usage on schema public to anon, authenticated, service_role;
```

## 6.2 supabase/tests/rls_test.sql — access, RLS, payment, admin and outbox checks

```sql
-- Access, RLS, payment and admin tests. Run against a fresh DB with
-- supabase_stubs.sql + migrations (see run.sh). Each check prints PASS or FAIL;
-- the runner fails if any FAIL or ERROR appears.
\set QUIET on
set client_min_messages = notice;

create function public._t(ok boolean, msg text) returns void language plpgsql as $$
begin
  if coalesce(ok, false) then raise notice 'PASS %', msg; else raise warning 'FAIL %', msg; end if;
end $$;
grant execute on function public._t(boolean, text) to anon, authenticated, service_role;
-- true when the current role has no privilege to run the statement at all
create function public._denied(p_sql text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when insufficient_privilege then
  return true;
end $$;
grant execute on function public._denied(text) to anon, authenticated, service_role;

-- ids
\set admin  '''00000000-0000-0000-0000-0000000000aa'''
\set s1     '''00000000-0000-0000-0000-000000000001'''
\set s2     '''00000000-0000-0000-0000-000000000002'''
\set s3     '''00000000-0000-0000-0000-000000000003'''
\set faith  '''c0000000-0000-0000-0000-000000000001'''
\set draft  '''c0000000-0000-0000-0000-000000000002'''
\set old    '''c0000000-0000-0000-0000-000000000003'''
\set hope   '''c0000000-0000-0000-0000-000000000004'''
\set L1     '''10000000-0000-0000-0000-000000000001'''
\set L2     '''10000000-0000-0000-0000-000000000002'''
\set L3     '''10000000-0000-0000-0000-000000000003'''
\set L5     '''10000000-0000-0000-0000-000000000005'''
\set L6     '''10000000-0000-0000-0000-000000000006'''

-- =============================================================================
-- Seed (as superuser) + first-admin bootstrap
-- =============================================================================
insert into auth.users (id, email) values
  (:admin, 'Admin@Ministry.org'),
  (:s1, 'student1@example.com'),
  (:s2, 'student2@example.com'),
  (:s3, 'student3@example.com');

select public._t((select role from public.profiles where id = :s1) = 'student', 'new users default to student');
select public._t((select email from public.profiles where id = :admin) = 'admin@ministry.org', 'profile email lowercased');

set role service_role;
select public._t(public.bootstrap_first_admin(:admin), 'bootstrap: first admin created when none exist');
select public._t(not public.bootstrap_first_admin(:s1), 'bootstrap: refused once an admin exists (env cannot keep overriding)');
select public._t((select role from public.profiles where id = :s1) = 'student', 'bootstrap: second call changed nothing');
reset role;
select public._t((select count(*) from public.audit_log where action = 'admin.bootstrap') = 1, 'bootstrap: audited');

insert into public.courses (id, slug, title, description, status, price_cents) values
  (:faith, 'faith', 'Faith That Moves Mountains', 'Teaching on faith.', 'published', 4900),
  (:draft, 'draft-course', 'Unfinished Draft', 'Secret draft.', 'draft', 4900),
  (:old, 'old-course', 'Retired Course', 'Archived.', 'archived', 2900),
  (:hope, 'hope', 'Living Hope', 'Teaching on hope.', 'published', 2900);

insert into public.lessons (id, course_id, title, description, position, duration_seconds, is_free_preview, published) values
  (:L1, :faith, 'Welcome', 'Intro lesson.', 0, 600, true, true),
  (:L2, :faith, 'The Mustard Seed', 'Small faith, big God.', 1, 1000, false, true),
  (:L3, :faith, 'Not Ready Yet', 'Unpublished.', 2, 1000, false, false),
  ('10000000-0000-0000-0000-000000000004', :draft, 'Draft Lesson', 'In a draft course.', 0, 1000, true, true),
  (:L5, :old, 'Archived Lesson', 'Old covenant teaching.', 0, 1000, false, true),
  (:L6, :hope, 'An Anchor for the Soul', 'Hope that holds.', 0, 1000, false, true);

insert into public.lesson_media (lesson_id, bunny_video_id, video_status)
select id, 'bunny-' || right(id::text, 1), 'ready' from public.lessons;

insert into public.lesson_transcripts (lesson_id, transcript_text) values
  (:L2, 'Jesus said if you have faith as a grain of mustard seed nothing shall be impossible unto you. Mustard, mustard. Nebuchadnezzar was humbled.'),
  (:L5, 'Melchizedek the priest of the most high God.');
insert into public.lesson_resources (lesson_id, title, storage_path) values (:L2, 'Study Guide', 'c1/l2/guide.pdf');
insert into public.reflection_questions (id, lesson_id, prompt) values
  ('20000000-0000-0000-0000-000000000001', :L2, 'Where do you need faith this week?');

insert into public.quizzes (id, lesson_id, published) values ('40000000-0000-0000-0000-000000000001', :L2, true);
insert into public.quiz_questions (id, quiz_id, prompt, explanation) values
  ('41000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'Faith is compared to a grain of...', 'Matthew 17:20.');
insert into public.quiz_options (id, question_id, body, is_correct, position) values
  ('42000000-0000-0000-0000-000000000001', '41000000-0000-0000-0000-000000000001', 'Mustard seed', true, 0),
  ('42000000-0000-0000-0000-000000000002', '41000000-0000-0000-0000-000000000001', 'Sand', false, 1);

-- complimentary/scholarship access as seed rows (purchases go through fulfillment below)
insert into public.enrollments (user_id, course_id, source, granted_by) values
  (:s1, :faith, 'complimentary', :admin),
  (:s1, :old, 'scholarship', :admin),
  (:s3, :faith, 'scholarship', :admin);

insert into public.reflection_responses (user_id, question_id, response) values
  (:s1, '20000000-0000-0000-0000-000000000001', 'My private journal entry.');
insert into public.questions (id, lesson_id, user_id, body, is_public) values
  ('30000000-0000-0000-0000-000000000001', :L2, :s1, 'Private question from s1', false),
  ('30000000-0000-0000-0000-000000000002', :L2, :s1, 'Public question from s1', true);
insert into public.answers (id, question_id, body) values
  ('31000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', 'Public answer.'),
  ('31000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 'Private answer.');
insert into public.certificates (user_id, course_id, certificate_number, recipient_name, course_title) values
  (:s1, :old, 'JDA-AAAA-BBBB', 'Student One', 'Retired Course');

select public._t((select status from public.questions where id = '30000000-0000-0000-0000-000000000002') = 'answered', 'answer marks question answered');
select public._t((select count(*) from public.email_outbox where kind = 'question_received') = 2, 'outbox: each new question queues an email to the admin');
select public._t((select count(*) from public.email_outbox where kind = 'answer_posted' and user_id = :s1) = 2, 'outbox: each answer queues an email to the asker');

-- expected search score for the locked lesson = title/description rank only
select ts_rank(search_tsv, websearch_to_tsquery('english', 'mustard')) as exp_locked_score from public.lessons where id = :L2 \gset

-- =============================================================================
-- Anonymous visitor
-- =============================================================================
set role anon; set request.jwt.claims = '';
select public._t((select count(*) from public.courses) = 2, 'anon: sees only published courses');
select public._t((select count(*) from public.lessons) = 3, 'anon: sees published outline of published courses only');
select public._t(public._denied('select 1 from public.lesson_media'), 'anon: no privilege on lesson_media');
select public._t(public._denied('select 1 from public.lesson_transcripts'), 'anon: no privilege on lesson_transcripts');
select public._t(public._denied('select 1 from public.lesson_resources'), 'anon: no privilege on lesson_resources');
select public._t(public._denied('select 1 from public.enrollments'), 'anon: no privilege on enrollments');
select public._t(public._denied('select 1 from public.profiles'), 'anon: no privilege on profiles');
select public._t(public._denied('select 1 from public.audit_log'), 'anon: no privilege on audit_log');
select public._t(public._denied('select 1 from public.email_outbox'), 'anon: no privilege on email_outbox');
select public._t(public._denied('select 1 from public.certificates'), 'anon: no privilege on certificates');
select public._t((select count(*) from public.app_settings) = 3, 'anon: non-secret settings readable');
select public._t((select is_valid from public.verify_certificate('jda-aaaa-bbbb')), 'anon: can verify a certificate by number');
select public._t((select bool_and(locked) from public.search_catalog('mustard') where result_type = 'lesson'), 'anon: lesson matched by title shows as locked');
select public._t((select count(*) from public.search_catalog('mustard') where snippet ilike '%grain%' or snippet ilike '%impossible%') = 0, 'anon: locked hit snippet never comes from the transcript');
select public._t((select count(*) from public.search_catalog('Nebuchadnezzar')) = 0, 'anon: word only in a locked transcript returns NO result (no existence leak)');
select public._t((select abs(score - :exp_locked_score) < 1e-6 from public.search_catalog('mustard') where lesson_id = :L2), 'anon: locked lesson rank ignores transcript (no ranking leak)');
select public._t((select count(*) from public.search_catalog('draft')) = 0, 'anon: search never returns draft content');
select public._t((select count(*) from public.search_catalog('Melchizedek')) = 0, 'anon: archived course content not searchable');
do $$ begin perform public.user_has_course_access('00000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001');
  perform public._t(false, 'anon: cannot call user_has_course_access');
exception when insufficient_privilege then perform public._t(true, 'anon: cannot call user_has_course_access'); end $$;
do $$ begin perform public.save_lesson_progress('10000000-0000-0000-0000-000000000001', 10);
  perform public._t(false, 'anon: free preview still needs an account');
exception when insufficient_privilege then perform public._t(true, 'anon: free preview still needs an account'); end $$;
reset role;

-- =============================================================================
-- Student 2: signed in, owns nothing yet
-- =============================================================================
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002"}';
select public._t(not public.has_course_access('c0000000-0000-0000-0000-000000000001'), 's2: no access to paid course');
select public._t((select count(*) from public.profiles) = 1, 's2: reads only own profile');
select public._t((select count(*) from public.enrollments) = 0, 's2: cannot see other students enrollments');
select public._t((select count(*) from public.orders) = 0, 's2: cannot see other students orders');
select public._t((select count(*) from public.lesson_transcripts) = 0, 's2: cannot read locked transcript');
select public._t((select count(*) from public.lesson_resources) = 0, 's2: cannot read locked resources');
select public._t((select count(*) from public.reflection_questions) = 0, 's2: cannot read locked reflection questions');
select public._t((select count(*) from public.reflection_responses) = 0, 's2: cannot read s1 reflections');
select public._t((select count(*) from public.questions) = 0, 's2: cannot see Q&A on locked lesson (even public)');
select public._t((select count(*) from public.answers) = 0, 's2: cannot see answers on locked lesson');
select public._t((select count(*) from public.lesson_media) = 0, 's2: no lesson_media');
select public._t((select count(*) from public.quizzes) = 0, 's2: no quiz on locked lesson');
select public._t((select count(*) from public.audit_log) = 0, 's2: no audit log');
select public._t((select count(*) from public.courses where status = 'archived') = 0, 's2: archived course hidden');
select public._t((select count(*) from public.lesson_progress) = 0, 's2: no one else''s progress');
select public._t((select count(*) from public.search_catalog('Nebuchadnezzar')) = 0, 's2: locked transcript not searchable when signed in either');
select (public.save_lesson_progress(:L1, 120)).last_position_seconds;
select public._t((select last_position_seconds from public.lesson_progress where lesson_id = :L1) = 120, 's2: free preview works with a free account');
do $$ begin perform public.save_lesson_progress('10000000-0000-0000-0000-000000000002', 10);
  perform public._t(false, 's2: cannot save progress on locked lesson');
exception when insufficient_privilege then perform public._t(true, 's2: cannot save progress on locked lesson'); end $$;
do $$ begin insert into public.enrollments (user_id, course_id, source, granted_by) values ('00000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'complimentary', '00000000-0000-0000-0000-000000000002');
  perform public._t(false, 's2: cannot self-enroll');
exception when insufficient_privilege then perform public._t(true, 's2: cannot self-enroll'); end $$;
do $$ begin update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000002';
  perform public._t(false, 's2: cannot promote self to admin (column not granted)');
exception when insufficient_privilege then perform public._t(true, 's2: cannot promote self to admin (column not granted)'); end $$;
do $$ begin update public.profiles set email = 'x@evil.test' where id = '00000000-0000-0000-0000-000000000002';
  perform public._t(false, 's2: cannot change profile email directly');
exception when insufficient_privilege then perform public._t(true, 's2: cannot change profile email directly'); end $$;
update public.profiles set full_name = 'Student Two', marketing_opt_in = true where id = :s2;
select public._t((select full_name from public.profiles) = 'Student Two', 's2: can update own name and email preferences');
do $$ begin insert into public.questions (lesson_id, user_id, body) values ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', 'sneaky');
  perform public._t(false, 's2: cannot ask on locked lesson');
exception when insufficient_privilege then perform public._t(true, 's2: cannot ask on locked lesson'); end $$;
do $$ begin insert into public.reflection_responses (user_id, question_id, response) values ('00000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'x');
  perform public._t(false, 's2: cannot answer reflection on locked lesson');
exception when insufficient_privilege then perform public._t(true, 's2: cannot answer reflection on locked lesson'); end $$;
do $$ begin perform public.fulfill_checkout_session('cs_fake', 'pi_fake', '00000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'usd', 0, 0, 0, null, 'acct_x', false);
  perform public._t(false, 's2: cannot call fulfill_checkout_session');
exception when insufficient_privilege then perform public._t(true, 's2: cannot call fulfill_checkout_session'); end $$;
do $$ begin perform public.set_admin_role('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', true);
  perform public._t(false, 's2: cannot call set_admin_role');
exception when insufficient_privilege then perform public._t(true, 's2: cannot call set_admin_role'); end $$;
do $$ begin perform public.bootstrap_first_admin('00000000-0000-0000-0000-000000000002');
  perform public._t(false, 's2: cannot call bootstrap_first_admin');
exception when insufficient_privilege then perform public._t(true, 's2: cannot call bootstrap_first_admin'); end $$;
do $$ begin perform public.grant_course_access('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'complimentary');
  perform public._t(false, 's2: cannot call grant_course_access');
exception when insufficient_privilege then perform public._t(true, 's2: cannot call grant_course_access'); end $$;
do $$ begin perform public.apply_dispute_state('pi_x', 'dp_x', 'won');
  perform public._t(false, 's2: cannot call apply_dispute_state');
exception when insufficient_privilege then perform public._t(true, 's2: cannot call apply_dispute_state'); end $$;
reset role;

-- =============================================================================
-- Student 1: complimentary faith + scholarship on the archived course
-- =============================================================================
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001"}';
select public._t(public.has_course_access('c0000000-0000-0000-0000-000000000001'), 's1: has access via complimentary grant');
select public._t((select count(*) from public.lesson_transcripts) = 2, 's1: reads transcripts of owned lessons (incl. archived course)');
select public._t((select count(*) from public.lesson_resources) = 1, 's1: reads study guide row');
select public._t((select count(*) from public.lesson_media) = 0, 's1: still never sees lesson_media (server signs URLs)');
select public._t((select count(*) from public.lessons where id = '10000000-0000-0000-0000-000000000003') = 0, 's1: unpublished lesson hidden');
select public._t((select count(*) from public.courses where status = 'archived') = 1, 's1: archived course still visible to its student');
select public._t((select count(*) from public.lessons where course_id = 'c0000000-0000-0000-0000-000000000003') = 1, 's1: archived course lessons visible to its student');
select public._t((select count(*) from public.questions) = 2, 's1: sees own private + public questions');
select public._t((select count(*) from public.answers) = 2, 's1: sees answers to own questions');
select public._t((select count(*) from public.search_catalog('Nebuchadnezzar') where not locked and snippet ilike '%Nebuchadnezzar%') = 1, 's1: transcript search finds spoken phrase with snippet');
select public._t((select score > :exp_locked_score from public.search_catalog('mustard') where lesson_id = :L2), 's1: transcript boosts rank only for a student with access');
select public._t((select count(*) from public.search_catalog('Melchizedek') where not locked) = 1, 's1: archived course transcript searchable by its student');
-- quizzes are off by default
select public._t((select count(*) from public.quizzes) = 0, 's1: quizzes hidden while the quizzes_enabled flag is off');
do $$ begin perform public.submit_quiz_attempt('40000000-0000-0000-0000-000000000001', '{}'::jsonb);
  perform public._t(false, 's1: cannot submit a quiz while the flag is off');
exception when insufficient_privilege then perform public._t(true, 's1: cannot submit a quiz while the flag is off'); end $$;
-- progress
select (public.save_lesson_progress(:L2, 500)).last_position_seconds;
select public._t((select completed_at is null from public.lesson_progress where lesson_id = :L2), 's1: 50% watched is not complete');
select (public.save_lesson_progress(:L2, 905)).last_position_seconds;
select public._t((select completed_via = 'watched' from public.lesson_progress where lesson_id = :L2), 's1: 90% watched marks complete');
select (public.save_lesson_progress(:L2, 30)).last_position_seconds;
select public._t((select last_position_seconds = 30 and max_position_seconds = 905 and completed_at is not null from public.lesson_progress where lesson_id = :L2), 's1: rewatching keeps max + completion, updates resume point');
select (public.save_lesson_progress(:L2, 999999)).last_position_seconds;
select public._t((select last_position_seconds = 1000 from public.lesson_progress where lesson_id = :L2), 's1: position clamped to duration');
select public._t((select watched_seconds = 105 from public.lesson_progress where lesson_id = :L2), 's1: seeking ahead never inflates hours studied (35s cap per save)');
-- certificate
do $$ begin perform public.issue_my_certificate('c0000000-0000-0000-0000-000000000001');
  perform public._t(false, 's1: no certificate before every published lesson is complete');
exception when raise_exception then perform public._t(sqlerrm = 'course_not_complete', 's1: no certificate before every published lesson is complete'); end $$;
select (public.set_lesson_complete(:L1, true)).completed_via;
select public._t((select completed_via = 'manual' from public.lesson_progress where lesson_id = :L1), 's1: manual mark-complete works');
do $$ begin perform public.issue_my_certificate('c0000000-0000-0000-0000-000000000001');
  perform public._t(false, 's1: certificate needs a name');
exception when raise_exception then perform public._t(sqlerrm = 'name_required', 's1: certificate needs a name'); end $$;
update public.profiles set full_name = 'Student One' where id = :s1;
select (public.issue_my_certificate(:faith)).certificate_number like 'JDA-%' as cert_ok \gset
select public._t(:'cert_ok'::boolean, 's1: certificate issued when complete (unpublished lesson ignored)');
select public._t((public.issue_my_certificate(:faith)).id = (select id from public.certificates where course_id = :faith), 's1: re-issuing returns the same certificate');
-- questions
do $$ begin insert into public.questions (lesson_id, user_id, body, is_public) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'make me public', true);
  perform public._t(false, 's1: cannot self-publish a question');
exception when insufficient_privilege then perform public._t(true, 's1: cannot self-publish a question'); end $$;
insert into public.questions (lesson_id, user_id, body) values (:L2, :s1, 'q3'), (:L2, :s1, 'q4'), (:L2, :s1, 'q5');
do $$ begin insert into public.questions (lesson_id, user_id, body) values ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'q6');
  perform public._t(false, 's1: 6th question in an hour is rate-limited');
exception when raise_exception then perform public._t(true, 's1: 6th question in an hour is rate-limited'); end $$;
reset role;
select public._t((select count(*) from public.email_outbox where kind = 'course_completed' and user_id = :s1) = 1, 'outbox: exactly one completion email per certificate');

-- quizzes switched on
update public.app_settings set value = 'true' where key = 'quizzes_enabled';
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001"}';
select public._t((select count(*) from public.quizzes) = 1 and (select count(*) from public.quiz_options) = 2, 's1: sees quiz and options once enabled');
do $$ begin perform (select bool_or(is_correct) from public.quiz_options);
  perform public._t(false, 's1: answer key column is not readable');
exception when insufficient_privilege then perform public._t(true, 's1: answer key column is not readable'); end $$;
do $$ begin perform (select explanation from public.quiz_questions limit 1);
  perform public._t(false, 's1: explanations hidden until submission');
exception when insufficient_privilege then perform public._t(true, 's1: explanations hidden until submission'); end $$;
select public._t((public.submit_quiz_attempt('40000000-0000-0000-0000-000000000001',
  '{"41000000-0000-0000-0000-000000000001":"42000000-0000-0000-0000-000000000001"}'::jsonb) ->> 'passed')::boolean, 's1: correct answer graded on the server and passes');
select public._t((public.submit_quiz_attempt('40000000-0000-0000-0000-000000000001',
  '{"41000000-0000-0000-0000-000000000001":"42000000-0000-0000-0000-000000000002"}'::jsonb) ->> 'score_percent')::int = 0, 's1: wrong answer scores 0');
select public._t((select count(*) from public.quiz_attempts) = 2, 's1: attempts recorded');
reset role;

-- =============================================================================
-- Student 3: enrolled in faith, didn't ask
-- =============================================================================
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003"}';
select public._t((select count(*) from public.questions) = 1, 's3: sees only the PUBLIC question on a lesson they own');
select public._t((select count(*) from public.answers) = 1, 's3: sees only the public answer');
select public._t((select count(*) from public.reflection_responses) = 0, 's3: cannot read s1 reflections');
select public._t((select count(*) from public.quiz_attempts) = 0, 's3: cannot read s1 quiz attempts');
select public.save_lesson_progress(:L2, p) from unnest(array[0, 15, 30, 45]) p;
select public._t((select watched_seconds = 45 from public.lesson_progress where lesson_id = :L2), 's3: normal playback counts toward hours studied');
select public._t((select count(*) from public.lesson_progress where user_id <> :s3) = 0, 's3: cannot read s1 progress');
select public._t((select count(*) from public.certificates) = 0, 's3: cannot read s1 certificates');
reset role;

-- =============================================================================
-- Admin (browser session, publishable key)
-- =============================================================================
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000aa"}';
select public._t((select count(*) from public.courses) = 4, 'admin: sees drafts and archived');
select public._t((select count(*) from public.lesson_media) = 6, 'admin: reads lesson_media');
select public._t((select count(*) from public.reflection_responses) = 0, 'admin: reflections stay private to the student');
select public._t((select count(*) from public.audit_log) >= 1, 'admin: reads audit log');
select public._t(public._denied('select 1 from public.email_outbox'), 'admin: outbox (contains recipient emails) is server-only (no privilege)');
select public._t(public._denied('update public.courses set title = ''hacked'' where slug = ''faith'''), 'admin: no direct writes from the browser (server code only; no privilege)');
reset role;

-- =============================================================================
-- Admin management (service role; server calls requireAdmin() first)
-- =============================================================================
set role service_role;
select public.set_admin_role(:admin, :s2, true);
select public._t(public.user_is_admin(:s2), 'admins: an admin can add an admin');
do $$ begin perform public.set_admin_role('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000003', true);
  perform public._t(false, 'admins: a student cannot make anyone admin (actor re-checked in the DB)');
exception when insufficient_privilege then perform public._t(true, 'admins: a student cannot make anyone admin (actor re-checked in the DB)'); end $$;
select public.set_admin_role(:s2, :admin, false);
select public._t(not public.user_is_admin(:admin), 'admins: all admins are equal (new admin removed the original one)');
do $$ begin perform public.set_admin_role('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', false);
  perform public._t(false, 'admins: the last admin cannot be removed');
exception when raise_exception then perform public._t(sqlerrm = 'cannot_remove_last_admin', 'admins: the last admin cannot be removed'); end $$;
reset role;
do $$ begin delete from auth.users where id = '00000000-0000-0000-0000-000000000002';
  perform public._t(false, 'admins: the last admin''s account cannot be deleted');
exception when raise_exception then perform public._t(true, 'admins: the last admin''s account cannot be deleted'); end $$;
set role service_role;
select public.set_admin_role(:s2, :admin, true);
select public.set_admin_role(:admin, :s2, false);
select public._t(not public.user_is_admin(:s2), 'admins: removal takes effect immediately (next DB check)');
reset role;
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002"}';
select public._t((select count(*) from public.profiles) = 1 and (select count(*) from public.courses) = 2, 'admins: removed admin is back to student visibility on the next query');
reset role;
select public._t((select count(*) from public.audit_log where action in ('admin.add', 'admin.remove')) = 4, 'admins: every role change audited');
do $$ begin update public.audit_log set action = 'x';
  perform public._t(false, 'audit log is append-only (update)');
exception when insufficient_privilege then perform public._t(true, 'audit log is append-only (update)'); end $$;
do $$ begin delete from public.audit_log;
  perform public._t(false, 'audit log is append-only (delete)');
exception when insufficient_privilege then perform public._t(true, 'audit log is append-only (delete)'); end $$;

-- =============================================================================
-- Purchases, refunds, repurchase (service role, called from verified webhooks)
-- =============================================================================
set role service_role;
select * from public.fulfill_checkout_session('cs_1', 'pi_1', :s2, :faith, 'usd', 4900, 1000, 3900, 'CONF26', 'acct_test', false);
select public._t((select created from public.fulfill_checkout_session('cs_1', 'pi_1', :s2, :faith, 'usd', 4900, 1000, 3900, 'CONF26', 'acct_test', false)) = false, 'webhook replay: second fulfillment is a no-op');
select public._t((select count(*) from public.orders where stripe_checkout_session_id = 'cs_1') = 1, 'webhook replay: exactly one order');
select public._t((select count(*) from public.enrollments where user_id = :s2 and revoked_at is null) = 1, 'webhook replay: exactly one enrollment');
select public._t((select count(*) from public.email_outbox where kind = 'purchase_receipt' and user_id = :s2) = 1, 'webhook replay: exactly one receipt email queued');
select public._t((select source from public.enrollments where user_id = :s2) = 'coupon', 'discounted purchase recorded as coupon source');
select public._t(public.user_has_course_access(:s2, :faith), 'purchase grants access');
reset role;
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002"}';
select (public.save_lesson_progress(:L2, 300)).last_position_seconds;
reset role;
set role service_role;
select public._t(public.apply_refund_state('pi_missing', 100) = 'order_not_found', 'refund before fulfillment reports order_not_found (webhook retries)');
select public._t(public.apply_refund_state('pi_1', 500) = 'partially_refunded', 'partial refund recorded');
select public._t(public.user_has_course_access(:s2, :faith), 'partial refund keeps access');
select public._t(public.apply_refund_state('pi_1', 3900) = 'refunded', 'full refund recorded');
select public._t(not public.user_has_course_access(:s2, :faith), 'full refund revokes access');
select public._t(not public.user_can_view_lesson(:s2, :L2), 'full refund: paid lesson no longer viewable');
select public._t(public.apply_refund_state('pi_1', 3900) = 'refunded', 'refund replay is idempotent');
select public._t((select count(*) from public.email_outbox where kind = 'refund_processed' and user_id = :s2) = 2, 'one refund email per refund amount (partial + full), none on replay');
select public._t((select last_position_seconds from public.lesson_progress where user_id = :s2 and lesson_id = :L2) = 300, 'refund keeps learning progress');
select public._t(public.apply_refund_state('pi_1', 0) = 'paid', 'refund reversed by Stripe (amount back to 0) recorded');
select public._t(public.user_has_course_access(:s2, :faith), 'refund reversal restores access');
select public.apply_refund_state('pi_1', 3900);
select * from public.fulfill_checkout_session('cs_1b', 'pi_1b', :s2, :faith, 'usd', 4900, 0, 4900, null, 'acct_test', false);
select public._t(public.user_has_course_access(:s2, :faith), 'repurchase after refund grants access again');
select public._t((select last_position_seconds from public.lesson_progress where user_id = :s2 and lesson_id = :L2) = 300, 'repurchase: previous progress is restored');
select public._t((select count(*) from public.enrollments where user_id = :s2 and course_id = :faith) = 2
             and (select count(*) from public.enrollments where user_id = :s2 and course_id = :faith and revoked_at is null) = 1, 'repurchase: history kept, one active enrollment');
select public.apply_refund_state('pi_1', 0);
select public._t((select count(*) from public.enrollments where user_id = :s2 and course_id = :faith and revoked_at is null) = 1, 'late refund reversal on the OLD order never creates a second active enrollment');

-- =============================================================================
-- Disputes: open suspends, won restores, lost revokes
-- =============================================================================
select * from public.fulfill_checkout_session('cs_3', 'pi_3', :s1, :hope, 'usd', 2900, 0, 2900, null, 'acct_test', false);
select public._t(public.apply_dispute_state('pi_nope', 'dp_0', 'needs_response') = 'order_not_found', 'dispute before fulfillment reports order_not_found');
select public.apply_dispute_state('pi_3', 'dp_1', 'needs_response');
select public._t(not public.user_has_course_access(:s1, :hope), 'open dispute suspends access');
select public._t((select suspended_at is not null and revoked_at is null from public.enrollments where user_id = :s1 and course_id = :hope), 'suspension is not a revocation');
select public.apply_dispute_state('pi_3', 'dp_1', 'under_review');
select public.apply_dispute_state('pi_3', 'dp_1', 'won');
select public._t(public.user_has_course_access(:s1, :hope), 'won dispute restores access');
select * from public.fulfill_checkout_session('cs_4', 'pi_4', :s3, :hope, 'usd', 2900, 0, 2900, null, 'acct_test', false);
select public.apply_dispute_state('pi_4', 'dp_2', 'needs_response');
select public.apply_dispute_state('pi_4', 'dp_2', 'lost');
select public._t(not public.user_has_course_access(:s3, :hope)
             and (select revoked_reason from public.enrollments where user_id = :s3 and course_id = :hope) = 'dispute_lost', 'lost dispute revokes access');
select public.apply_dispute_state('pi_4', 'dp_2', 'lost');
select public._t((select count(*) from public.enrollments where user_id = :s3 and course_id = :hope) = 1, 'dispute replay is idempotent');
select public.apply_dispute_state('pi_3', 'dp_3', 'warning_needs_response');
select public._t(not public.user_has_course_access(:s1, :hope), 'inquiry (warning_*) suspends access');
select public.apply_dispute_state('pi_3', 'dp_3', 'warning_closed');
select public._t(public.user_has_course_access(:s1, :hope), 'inquiry closed restores access');
select public.apply_dispute_state('pi_3', 'dp_4', 'appeal_needs_response');
select public._t(not public.user_has_course_access(:s1, :hope), 'dispute under appeal keeps access suspended');
select public.apply_dispute_state('pi_3', 'dp_4', 'prevented');
select public._t(public.user_has_course_access(:s1, :hope), 'prevented dispute restores access');
do $$ begin perform public.apply_dispute_state('pi_3', 'dp_3', 'bogus');
  perform public._t(false, 'unknown dispute status is rejected');
exception when invalid_parameter_value then perform public._t(true, 'unknown dispute status is rejected'); end $$;

-- =============================================================================
-- Complimentary access vs. purchase; duplicates; admin grant/revoke
-- =============================================================================
select public._t(public.grant_course_access(:admin, :s2, :hope, 'complimentary', 'conference guest') = 'granted', 'admin grants complimentary access');
select public._t(public.grant_course_access(:admin, :s2, :hope, 'complimentary') = 'already_has_access', 'granting twice is a no-op');
select public._t((select count(*) from public.audit_log where action = 'access.grant') = 1, 'grant audited once');
do $$ begin perform public.grant_course_access('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000004', 'purchase');
  perform public._t(false, 'admin cannot fabricate a purchase enrollment');
exception when invalid_parameter_value then perform public._t(true, 'admin cannot fabricate a purchase enrollment'); end $$;
-- student was granted access while already in checkout (race): purchase replaces the free grant
select * from public.fulfill_checkout_session('cs_5', 'pi_5', :s2, :hope, 'usd', 2900, 0, 2900, null, 'acct_test', false);
select public._t((select source from public.enrollments where user_id = :s2 and course_id = :hope and revoked_at is null) = 'purchase', 'purchase supersedes a complimentary grant');
select public._t((select not needs_review from public.orders where stripe_checkout_session_id = 'cs_5'), 'superseding purchase is not flagged for review');
select public._t((select revoked_reason from public.enrollments where user_id = :s2 and course_id = :hope and source = 'complimentary') = 'superseded', 'free grant kept as history (superseded)');
-- second tab: a second paid checkout for an owned course
select * from public.fulfill_checkout_session('cs_6', 'pi_6', :s2, :hope, 'usd', 2900, 0, 2900, null, 'acct_test', false);
select public._t((select needs_review and review_reason = 'already_enrolled' from public.orders where stripe_checkout_session_id = 'cs_6'), 'duplicate paid purchase flagged needs_review');
select public._t((select count(*) from public.enrollments where user_id = :s2 and course_id = :hope and revoked_at is null) = 1, 'duplicate purchase: course still appears once');
select public.apply_refund_state('pi_6', 2900);
select public._t(public.user_has_course_access(:s2, :hope), 'refunding the duplicate order does not remove access from the first');
-- admin revoke
select public.revoke_course_access(:admin, (select id from public.enrollments where user_id = :s2 and course_id = :hope and revoked_at is null), 'test');
select public._t(not public.user_has_course_access(:s2, :hope), 'admin revoke removes access');
select public._t((select count(*) from public.audit_log where action = 'access.revoke') = 1, 'revoke audited');
reset role;

-- =============================================================================
-- Orders visibility (Decision 7: every admin sees financial info)
-- =============================================================================
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000aa"}';
select public._t((select count(*) from public.orders) = 6, 'admin: sees all orders');
reset role;
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001"}';
select public._t((select count(*) from public.orders) = 1, 's1: sees only own orders');
select public._t((select count(*) from public.enrollments) = 3, 's1: sees own enrollments only');
reset role;

-- =============================================================================
-- Email outbox: dedupe, claim/lock, retry, preferences
-- =============================================================================
set role service_role;
insert into public.announcements (id, subject, body, created_by) values ('50000000-0000-0000-0000-000000000001', 'New course', 'Living Hope is here.', :admin);
select public._t(public.queue_announcement(:admin, '50000000-0000-0000-0000-000000000001') = 1, 'announcement goes to opted-in students only');
select public._t(public.queue_announcement(:admin, '50000000-0000-0000-0000-000000000001') = 1
             and (select count(*) from public.email_outbox where kind = 'announcement') = 1, 'sending an announcement twice queues nothing new');
reset role;
update public.profiles set marketing_opt_in = false where id = :s2;  -- opts out before the worker runs
set role service_role;
select count(*) as claimed from public.claim_email_jobs(100) \gset
select public._t(:'claimed'::int > 0, 'worker claims due emails');
select public._t((select status from public.email_outbox where kind = 'announcement') = 'suppressed', 'preference re-checked at send time (opt-out suppresses)');
select public._t((select count(*) from public.claim_email_jobs(100)) = 0, 'claimed jobs are locked from a second worker');
select id as retry_job from public.email_outbox where dedupe_key = 'receipt:' || (select id from public.orders where stripe_checkout_session_id = 'cs_1') \gset
select public.fail_email_job(:'retry_job', 'resend 500', true);
select public._t((select status = 'queued' and next_attempt_at > now() and attempts = 1 from public.email_outbox where id = :'retry_job'), 'retryable failure is re-queued with backoff');
select public.complete_email_job(id, 'msg_' || left(id::text, 8)) from public.email_outbox where status = 'sending';
select public._t((select count(*) from public.email_outbox where status = 'sent') = :'claimed'::int - 1, 'completed jobs marked sent');
reset role;
select public._t((select count(*) from public.email_outbox where kind = 'purchase_receipt' and user_id = :s2)
               = (select count(*) from public.orders where user_id = :s2)
             and (select count(distinct dedupe_key) from public.email_outbox) = (select count(*) from public.email_outbox), 'dedupe keys are unique (no duplicate emails)');

-- =============================================================================
-- Data safety
-- =============================================================================
do $$ begin delete from public.lessons where id = '10000000-0000-0000-0000-000000000002';
  perform public._t(false, 'a lesson with student progress cannot be deleted (unpublish instead)');
exception when foreign_key_violation then perform public._t(true, 'a lesson with student progress cannot be deleted (unpublish instead)'); end $$;
do $$ begin delete from public.reflection_questions where id = '20000000-0000-0000-0000-000000000001';
  perform public._t(false, 'an answered reflection prompt cannot be deleted');
exception when foreign_key_violation then perform public._t(true, 'an answered reflection prompt cannot be deleted'); end $$;
do $$ begin insert into public.enrollments (user_id, course_id, source) values ('00000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', 'purchase');
  perform public._t(false, 'a purchase enrollment must reference an order');
exception when check_violation then perform public._t(true, 'a purchase enrollment must reference an order'); end $$;
-- lesson added after a certificate does not affect it
insert into public.lessons (course_id, title, position, published) values (:faith, 'Bonus', 9, true);
select public._t((select revoked_at is null from public.certificates where user_id = :s1 and course_id = :faith), 'new lesson after completion leaves the certificate valid');

set role service_role;
select public.reorder_lessons(:admin, :faith, (select array_agg(id order by case when id = :L3 then -1 else position end) from public.lessons where course_id = :faith));
select public._t((select position from public.lessons where id = :L3) = 0, 'reorder_lessons reorders atomically');
do $$ begin perform public.reorder_lessons('00000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', array[]::uuid[]);
  perform public._t(false, 'reorder requires an admin actor');
exception when insufficient_privilege then perform public._t(true, 'reorder requires an admin actor'); end $$;
reset role;

-- =============================================================================
-- Fixes from the independent review (finding IDs in brackets)
-- =============================================================================
\set s4    '''00000000-0000-0000-0000-000000000004'''
\set s5    '''00000000-0000-0000-0000-000000000005'''
\set s6    '''00000000-0000-0000-0000-000000000006'''
\set s7    '''00000000-0000-0000-0000-000000000007'''
\set grace '''c0000000-0000-0000-0000-000000000005'''
\set empty '''c0000000-0000-0000-0000-000000000006'''
\set G1    '''10000000-0000-0000-0000-000000000011'''
\set G2    '''10000000-0000-0000-0000-000000000012'''
\set G3    '''10000000-0000-0000-0000-000000000013'''
\set GQ    '''40000000-0000-0000-0000-000000000011'''
insert into auth.users (id, email) values
  (:s4, 'student4@example.com'), (:s5, 'student5@example.com'),
  (:s6, 'student6@example.com'), (:s7, 'student7@example.com');
insert into public.courses (id, slug, title, status, price_cents) values
  (:grace, 'grace', 'Amazing Grace', 'published', 3900),
  (:empty, 'empty', 'No Students Yet', 'published', 1900);
insert into public.lessons (id, course_id, title, position, duration_seconds, published) values
  (:G1, :grace, 'Grace One', 0, 1000, true),
  (:G2, :grace, 'Audio Only', 1, null, true),
  (:G3, :grace, 'Still Processing', 2, null, true);
insert into public.lesson_media (lesson_id, audio_duration_seconds) values (:G2, 1000);
insert into public.quizzes (id, lesson_id, published) values (:GQ, :G1, true);
insert into public.quiz_questions (id, quiz_id, prompt, explanation, position) values
  ('41000000-0000-0000-0000-000000000011', :GQ, 'Q one', 'Because one.', 0),
  ('41000000-0000-0000-0000-000000000012', :GQ, 'Q two', 'Because two.', 1);
insert into public.quiz_options (id, question_id, body, is_correct, position) values
  ('42000000-0000-0000-0000-000000000011', '41000000-0000-0000-0000-000000000011', 'right', true, 0),
  ('42000000-0000-0000-0000-000000000012', '41000000-0000-0000-0000-000000000011', 'wrong', false, 1),
  ('42000000-0000-0000-0000-000000000013', '41000000-0000-0000-0000-000000000012', 'right', true, 0),
  ('42000000-0000-0000-0000-000000000014', '41000000-0000-0000-0000-000000000012', 'wrong', false, 1);
insert into public.enrollments (user_id, course_id, source, granted_by) values
  (:s4, :grace, 'complimentary', :admin),
  (:s5, :draft, 'complimentary', :admin);
update public.app_settings set value = 'true' where key = 'quizzes_enabled';

-- [DB-01 / TEST-01] privilege inventory: exactly the intended grants exist -----
select public._t((select string_agg(table_name || ':' || privilege_type, ',' order by table_name, privilege_type)
                    from information_schema.role_table_grants
                   where grantee = 'anon' and table_schema = 'public')
                 = 'app_settings:SELECT,courses:SELECT,lessons:SELECT', '[DB-01] anon: SELECT on courses, lessons, app_settings only');
select public._t((select string_agg(table_name || ':' || privilege_type, ',' order by table_name, privilege_type)
                    from information_schema.role_table_grants
                   where grantee = 'authenticated' and table_schema = 'public' and privilege_type <> 'SELECT')
                 = 'reflection_responses:DELETE', '[DB-01] authenticated: no table-wide write privilege except deleting own reflections');
select public._t((select string_agg(table_name || '.' || column_name || ':' || privilege_type, ',' order by table_name, privilege_type, column_name)
                    from information_schema.column_privileges
                   where grantee = 'authenticated' and table_schema = 'public' and privilege_type <> 'SELECT')
                 = 'profiles.full_name:UPDATE,profiles.marketing_opt_in:UPDATE,profiles.reminder_emails:UPDATE,'
                   'questions.body:INSERT,questions.lesson_id:INSERT,questions.user_id:INSERT,'
                   'reflection_responses.question_id:INSERT,reflection_responses.response:INSERT,reflection_responses.user_id:INSERT,'
                   'reflection_responses.response:UPDATE', '[DB-01] authenticated: column write grants are exactly the student-editable columns');
select public._t(not exists (select 1 from information_schema.role_table_grants
                              where grantee = 'authenticated' and table_schema = 'public'
                                and table_name in ('email_outbox', 'stripe_events', 'stripe_catalog', 'quiz_options', 'quiz_questions')),
                 '[DB-01] authenticated: no table-wide access to outbox, Stripe tables or the quiz answer key');
select public._t((select string_agg(p.proname, ',' order by p.proname) from pg_proc p
                   where p.pronamespace = 'public'::regnamespace and p.proname not like '\_%'
                     and has_function_privilege('anon', p.oid, 'execute'))
                 = 'search_catalog,verify_certificate', '[DB-01] anon can execute only search_catalog and verify_certificate');
select public._t((select string_agg(p.proname, ',' order by p.proname) from pg_proc p
                   where p.pronamespace = 'public'::regnamespace and p.proname not like '\_%'
                     and has_function_privilege('authenticated', p.oid, 'execute'))
                 = 'has_course_access,issue_my_certificate,save_lesson_progress,search_catalog,set_lesson_complete,submit_quiz_attempt,verify_certificate',
                 '[DB-01] authenticated can execute only the student RPCs');
select public._t((select count(*) from pg_proc p where p.pronamespace = 'private'::regnamespace
                     and has_function_privilege('authenticated', p.oid, 'execute')) = 4,
                 '[DB-01] only the 4 RLS helpers in private are executable by API roles');
select public._t(not exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace
                              and c.relkind = 'r' and not c.relrowsecurity),
                 '[DB-01] every public table has RLS enabled');
select public._t((select bool_and(has_function_privilege('service_role', p.oid, 'execute'))
                    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname not like '\_%'),
                 '[DB-01] server (service_role) can execute every public RPC');

-- [DB-03] a grantee of a DRAFT course never sees its lessons --------------------
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005"}';
select public._t((select count(*) from public.lessons where course_id = 'c0000000-0000-0000-0000-000000000002') = 0, '[DB-03] grantee of a draft course does not see its lessons');
select public._t((select count(*) from public.courses where id = 'c0000000-0000-0000-0000-000000000002') = 0, '[DB-03] ...consistent with the course row being hidden');
reset role;

-- [SEC-01] questions: created_at can't be spoofed --------------------------------
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000004"}';
select public._t(public._denied('insert into public.questions (lesson_id, user_id, body, created_at) values (''10000000-0000-0000-0000-000000000011'', ''00000000-0000-0000-0000-000000000004'', ''old'', ''2000-01-01'')'),
                 '[SEC-01] student cannot set questions.created_at (no column privilege)');
reset role;
set role service_role;
insert into public.questions (id, lesson_id, user_id, body, created_at) values
  ('30000000-0000-0000-0000-000000000011', :G1, :s4, 'backdated', '2000-01-01');
select public._t((select created_at > now() - interval '1 minute' from public.questions where id = '30000000-0000-0000-0000-000000000011'), '[SEC-01] created_at is always set by the database (backdating ignored)');
reset role;

-- [SEC-02] quiz: no answer key without a complete attempt -------------------------
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000004"}';
do $$ begin perform public.submit_quiz_attempt('40000000-0000-0000-0000-000000000011', '{}'::jsonb);
  perform public._t(false, '[SEC-02] empty quiz submission is rejected');
exception when raise_exception then perform public._t(sqlerrm = 'incomplete_attempt', '[SEC-02] empty quiz submission is rejected'); end $$;
do $$ begin perform public.submit_quiz_attempt('40000000-0000-0000-0000-000000000011', '{"41000000-0000-0000-0000-000000000011":"42000000-0000-0000-0000-000000000011"}'::jsonb);
  perform public._t(false, '[SEC-02] partial quiz submission is rejected');
exception when raise_exception then perform public._t(sqlerrm = 'incomplete_attempt', '[SEC-02] partial quiz submission is rejected'); end $$;
do $$ begin perform public.submit_quiz_attempt('40000000-0000-0000-0000-000000000011',
    '{"41000000-0000-0000-0000-000000000011":"42000000-0000-0000-0000-000000000011","41000000-0000-0000-0000-000000000012":"42000000-0000-0000-0000-000000000011"}'::jsonb);
  perform public._t(false, '[SEC-02] an option from another question does not count as an answer');
exception when raise_exception then perform public._t(sqlerrm = 'incomplete_attempt', '[SEC-02] an option from another question does not count as an answer'); end $$;
select public._t((select count(*) from public.quiz_attempts where quiz_id = :GQ) = 0, '[SEC-02] rejected submissions record nothing');
select public._t((public.submit_quiz_attempt(:GQ,
    '{"41000000-0000-0000-0000-000000000011":"42000000-0000-0000-0000-000000000011","41000000-0000-0000-0000-000000000012":"42000000-0000-0000-0000-000000000014"}'::jsonb) ->> 'score_percent')::int = 50,
    '[SEC-02] a complete submission is scored');

-- [DB-06] audio-only / still-processing lessons ---------------------------------
select (public.save_lesson_progress(:G2, 999999)).last_position_seconds;
select public._t((select last_position_seconds = 1000 and completed_via = 'watched' from public.lesson_progress where lesson_id = '10000000-0000-0000-0000-000000000012'),
                 '[DB-06] audio-only lesson: position clamped to audio length and auto-completes at 90%');
select (public.save_lesson_progress(:G3, 500)).last_position_seconds;
select public._t((select last_position_seconds = 500 and completed_at is null from public.lesson_progress where lesson_id = '10000000-0000-0000-0000-000000000013'),
                 '[DB-06] no known duration: position saved, no auto-complete');
select (public.set_lesson_complete(:G3, true)).completed_via;
select public._t((select completed_via = 'manual' from public.lesson_progress where lesson_id = '10000000-0000-0000-0000-000000000013'), '[DB-06] ...manual completion still works');
reset role;

-- [DB-02] a course with students can't go back to draft -------------------------
set role service_role;
do $$ begin update public.courses set status = 'draft' where id = 'c0000000-0000-0000-0000-000000000005';
  perform public._t(false, '[DB-02] published -> draft blocked while students have access');
exception when raise_exception then perform public._t(sqlerrm = 'course_has_students', '[DB-02] published -> draft blocked while students have access'); end $$;
update public.courses set status = 'draft' where id = :empty;
select public._t((select status from public.courses where id = :empty) = 'draft', '[DB-02] a course without students can still go back to draft');
update public.courses set status = 'archived' where id = :grace;
select public._t(public.user_can_view_lesson(:s4, :G1), '[DB-02] archiving keeps student access');
update public.courses set status = 'published' where id = :grace;
reset role;

-- [DB-04] quiz attempts are history: deleting the lesson/quiz is blocked ----------
do $$ begin delete from public.lessons where id = '10000000-0000-0000-0000-000000000011';
  perform public._t(false, '[DB-04] a lesson whose quiz has attempts cannot be deleted');
exception when foreign_key_violation then perform public._t(true, '[DB-04] a lesson whose quiz has attempts cannot be deleted'); end $$;
do $$ begin delete from public.quizzes where id = '40000000-0000-0000-0000-000000000011';
  perform public._t(false, '[DB-04] a quiz with attempts cannot be deleted');
exception when foreign_key_violation then perform public._t(true, '[DB-04] a quiz with attempts cannot be deleted'); end $$;

-- [DB-05] certificate numbers -----------------------------------------------------
select public._t((select count(distinct n) = 5000 and bool_and(n ~ '^JDA-[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$')
                    from (select private.new_certificate_number() as n from generate_series(1, 5000)) x),
                 '[DB-05] 5,000 numbers: all unique, readable alphabet, JDA-XXXX-XXXX');
select public._t((select certificate_number ~ '^JDA-[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$' from public.certificates where user_id = :s1 and course_id = :faith),
                 '[DB-05] issued certificate uses the new format');
select public._t((select count(distinct substr(private.new_certificate_number(), 10, 1)) from generate_series(1, 500)) > 20,
                 '[DB-05] second block varies (no fixed UUID version digit)');

-- [DOC-01c] revoking a certificate that doesn't exist ------------------------------
set role service_role;
select count(*) as audit_before from public.audit_log \gset
do $$ begin perform public.revoke_certificate('00000000-0000-0000-0000-0000000000aa', gen_random_uuid(), 'typo');
  perform public._t(false, '[DOC-01] revoking an unknown certificate raises');
exception when no_data_found then perform public._t(true, '[DOC-01] revoking an unknown certificate raises'); end $$;
select public._t((select count(*) from public.audit_log) = :'audit_before'::int, '[DOC-01] ...and writes no audit entry');

-- [PAY-02 / ADV-6] duplicate purchase, first refunded -> access moves to the second
select * from public.fulfill_checkout_session('cs_g1', 'pi_g1', :s6, :grace, 'usd', 3900, 0, 3900, null, 'acct_test', false);
select * from public.fulfill_checkout_session('cs_g2', 'pi_g2', :s6, :grace, 'usd', 3900, 0, 3900, null, 'acct_test', false);
select public._t((select review_reason = 'already_enrolled' from public.orders where stripe_checkout_session_id = 'cs_g2'), '[PAY-02] second tab purchase flagged');
select public.apply_refund_state('pi_g1', 3900);
select public._t(public.user_has_course_access(:s6, :grace)
             and (select o.stripe_checkout_session_id from public.enrollments e join public.orders o on o.id = e.order_id
                   where e.user_id = :s6 and e.course_id = :grace and e.revoked_at is null) = 'cs_g2',
                 '[PAY-02] refunding the first order moves access to the second paid order');
select public._t((select not needs_review and review_reason = 'access_transferred' from public.orders where stripe_checkout_session_id = 'cs_g2'), '[PAY-02] ...and clears its review flag');
select public._t((select count(*) from public.audit_log where action = 'access.transferred') = 1, '[PAY-02] ...audited');
select public.apply_refund_state('pi_g2', 3900);
select public._t(not public.user_has_course_access(:s6, :grace)
             and not exists (select 1 from public.enrollments where user_id = :s6 and course_id = :grace and revoked_at is null),
                 '[PAY-02] both orders refunded -> no access');
select public.apply_refund_state('pi_g1', 3900);
select public._t(not public.user_has_course_access(:s6, :grace), '[PAY-02] refund replay does not resurrect access');

-- [PAY-02 / ADV-7] buy again while a dispute is open; dispute lost -> access via the new order
select * from public.fulfill_checkout_session('cs_d1', 'pi_d1', :s7, :grace, 'usd', 3900, 0, 3900, null, 'acct_test', false);
select public.apply_dispute_state('pi_d1', 'dp_d1', 'needs_response');
select * from public.fulfill_checkout_session('cs_d2', 'pi_d2', :s7, :grace, 'usd', 3900, 0, 3900, null, 'acct_test', false);
select public._t(not public.user_has_course_access(:s7, :grace), '[PAY-02] (open dispute keeps the course suspended meanwhile)');
select public.apply_dispute_state('pi_d1', 'dp_d1', 'lost');
select public._t(public.user_has_course_access(:s7, :grace), '[PAY-02] lost dispute moves access to the other paid order');

-- [PAY-06] a second dispute never overrides one that is still open -----------------
select public.apply_dispute_state('pi_d2', 'dp_x', 'needs_response');
select public._t(public.apply_dispute_state('pi_d2', 'dp_y', 'won') = 'ignored_other_dispute_open', '[PAY-06] event for another dispute ignored while one is open');
select public._t(not public.user_has_course_access(:s7, :grace)
             and (select needs_review and review_reason = 'multiple_disputes' and stripe_dispute_id = 'dp_x' from public.orders where stripe_checkout_session_id = 'cs_d2'),
                 '[PAY-06] ...access stays suspended and the order is flagged');
select public.apply_dispute_state('pi_d2', 'dp_x', 'won');
select public._t(public.user_has_course_access(:s7, :grace), '[PAY-06] the open dispute still controls access (won restores)');

-- [PAY-05] the account was deleted between checkout and payment ---------------------
select public._t((select created and not already_enrolled
                    from public.fulfill_checkout_session('cs_ghost', 'pi_ghost', gen_random_uuid(), :grace, 'usd', 3900, 0, 3900, null, 'acct_test', false)),
                 '[PAY-05] unknown user: fulfillment does not raise (webhook returns 200)');
select public._t((select user_id is null and needs_review and review_reason = 'unknown_user' from public.orders where stripe_checkout_session_id = 'cs_ghost'),
                 '[PAY-05] ...order recorded and flagged for an admin refund');
select public._t((select count(*) from public.email_outbox where dedupe_key = 'receipt:' || (select id from public.orders where stripe_checkout_session_id = 'cs_ghost')) = 0,
                 '[PAY-05] ...no email to a deleted account');
select public.apply_refund_state('pi_ghost', 3900);
select public._t((select status = 'refunded' and not needs_review from public.orders where stripe_checkout_session_id = 'cs_ghost'),
                 '[PAY-05] refunding it clears the review flag');

-- [PAY-01] identity/price mismatch: flag, never withhold access ----------------------
select * from public.fulfill_checkout_session('cs_pm', 'pi_pm', :s5, :grace, 'usd', 2900, 0, 2900, null, 'acct_test', false, 'price_mismatch');
select public._t(public.user_has_course_access(:s5, :grace)
             and (select needs_review and review_reason = 'price_mismatch' from public.orders where stripe_checkout_session_id = 'cs_pm'),
                 '[PAY-01] paid session with a mismatched price still grants access, flagged for review');

-- [EMAIL-01 / EMAIL-02] outbox worker ----------------------------------------------
reset role;
update public.email_outbox set status = 'sent' where status in ('queued', 'sending');
insert into public.email_outbox (id, kind, user_id, to_email, dedupe_key, status, attempts, locked_until) values
  ('60000000-0000-0000-0000-000000000001', 'purchase_receipt', :s4, 'x@example.com', 'test:stuck8', 'sending', 8, now() - interval '1 minute'),
  ('60000000-0000-0000-0000-000000000002', 'purchase_receipt', :s4, 'x@example.com', 'test:stuck3', 'sending', 3, now() - interval '1 minute');
insert into public.email_outbox (id, kind, user_id, to_email, dedupe_key) values
  ('60000000-0000-0000-0000-000000000003', 'purchase_receipt', :s4, 'old-address@example.com', 'test:moved');
set role service_role;
select count(*) as reclaimed from public.claim_email_jobs(100) \gset
select public._t((select status = 'failed' and last_error = 'abandoned_after_max_attempts' from public.email_outbox where id = '60000000-0000-0000-0000-000000000001'),
                 '[EMAIL-01] a job that crashed the worker 8 times is failed, not reclaimed forever');
select public._t((select status = 'sending' and attempts = 4 from public.email_outbox where id = '60000000-0000-0000-0000-000000000002') and :'reclaimed'::int = 2,
                 '[EMAIL-01] a stale job under the cap is reclaimed');
select public._t((select to_email from public.email_outbox where id = '60000000-0000-0000-0000-000000000003') = 'student4@example.com',
                 '[EMAIL-02] recipient address is re-read from the profile at send time');
update public.email_outbox set provider_message_id = 'msg_bounce', status = 'sent' where id = '60000000-0000-0000-0000-000000000003';
select public.record_email_delivery('msg_bounce', 'bounced');
insert into public.email_outbox (id, kind, user_id, to_email, dedupe_key) values
  ('60000000-0000-0000-0000-000000000004', 'study_reminder', :s4, 'student4@example.com', 'test:reminder-after-bounce'),
  ('60000000-0000-0000-0000-000000000005', 'refund_processed', :s4, 'student4@example.com', 'test:transactional-after-bounce');
select count(*) from public.claim_email_jobs(100);
select public._t((select status = 'suppressed' and last_error = 'address_bounced_or_complained' from public.email_outbox where id = '60000000-0000-0000-0000-000000000004'),
                 '[EMAIL-02] reminders/announcements skip an address that bounced');
select public._t((select status = 'sending' from public.email_outbox where id = '60000000-0000-0000-0000-000000000005'),
                 '[EMAIL-02] transactional email (receipt, refund) is still attempted');
reset role;
```

## 6.3 supabase/tests/concurrency_test.sh — two real sessions racing

```bash
#!/usr/bin/env bash
# Two real database sessions racing each other. Session A opens a transaction,
# does the operation and holds it open; session B does the conflicting
# operation while A is still open. Called by run.sh.
set -euo pipefail
DB=jda_conc
psql_q() { su postgres -c "psql -X -q -t -A -v ON_ERROR_STOP=1 -d $DB" ; }
pass=0; fail=0
check() { if [ "$1" = "$2" ]; then echo "PASS concurrency: $3"; pass=$((pass+1)); else echo "FAIL concurrency: $3 (got '$1', want '$2')"; fail=$((fail+1)); fi; }

su postgres -c "dropdb --if-exists $DB && createdb $DB"
files="supabase/tests/supabase_stubs.sql $(ls supabase/migrations/*.sql | tr '\n' ' ')"
su postgres -c "psql -X -q -v ON_ERROR_STOP=1 -d $DB $(for f in $files; do printf -- '-f %s ' "$f"; done)" >/dev/null 2>&1

psql_q <<'SQL'
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'a1@x.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'a2@x.test'),
  ('00000000-0000-0000-0000-000000000001', 's1@x.test');
insert into public.courses (id, slug, title, status, price_cents) values
  ('c0000000-0000-0000-0000-000000000001', 'faith', 'Faith', 'published', 4900);
SQL

# race SQL_A SQL_B EXPECT_B
# A runs inside a transaction it holds open for 1.5 s; B starts 0.5 s later.
# A must always succeed. EXPECT_B is "ok" or the error text B must fail with,
# so a session that fails for an unexpected reason is reported, never mistaken
# for "the other session won".
race() {
  local errA errB rcA=0 rcB=0
  errA=$(mktemp); errB=$(mktemp); chmod 666 "$errA" "$errB"
  (echo "set role service_role; begin; $1; select pg_sleep(1.5); commit;" | psql_q >/dev/null 2>"$errA") & local pidA=$!
  sleep 0.5
  echo "set role service_role; $2;" | psql_q >/dev/null 2>"$errB" || rcB=$?
  wait "$pidA" || rcA=$?
  if [ "$rcA" -ne 0 ]; then echo "FAIL concurrency: session A failed: $(cat "$errA")"; fail=$((fail+1)); fi
  if [ "$3" = "ok" ]; then
    if [ "$rcB" -ne 0 ]; then echo "FAIL concurrency: session B failed: $(cat "$errB")"; fail=$((fail+1)); fi
  elif [ "$rcB" -eq 0 ] || ! grep -q "$3" "$errB"; then
    echo "FAIL concurrency: session B should fail with '$3' (exit $rcB: $(cat "$errB"))"; fail=$((fail+1))
  fi
  rm -f "$errA" "$errB"
}

# 1. Two first-admin bootstraps at once -> exactly one admin.
race "select public.bootstrap_first_admin('00000000-0000-0000-0000-0000000000a1')" \
     "select public.bootstrap_first_admin('00000000-0000-0000-0000-0000000000a2')" ok
check "$(echo "select count(*) from public.profiles where role='admin'" | psql_q)" "1" "simultaneous bootstraps create exactly one admin"

# 2. Same Checkout Session delivered twice at the same moment -> one order, one enrollment.
F="select public.fulfill_checkout_session('cs_1','pi_1','00000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','usd',4900,0,4900,null,'acct',false)"
race "$F" "$F" ok
check "$(echo "select count(*) from public.orders" | psql_q)" "1" "duplicate webhook in parallel creates one order"
check "$(echo "select count(*) from public.enrollments" | psql_q)" "1" "duplicate webhook in parallel creates one enrollment"

# 3. Two different paid sessions for the same course at once -> one active enrollment, other order flagged.
F2="select public.fulfill_checkout_session('cs_2','pi_2','00000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','usd',4900,0,4900,null,'acct',false)"
F3="select public.fulfill_checkout_session('cs_3','pi_3','00000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','usd',4900,0,4900,null,'acct',false)"
echo "update public.enrollments set revoked_at = now(), revoked_reason = 'refund'" | psql_q
race "$F2" "$F3" ok
check "$(echo "select count(*) from public.enrollments where revoked_at is null" | psql_q)" "1" "two purchases in parallel leave one active enrollment"
check "$(echo "select count(*) from public.orders where needs_review" | psql_q)" "1" "the losing parallel purchase is flagged for review"

# 4. Two admins removing each other at the same moment -> at least one admin remains.
echo "set role service_role; select public.set_admin_role('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2',true)" | psql_q >/dev/null
race "select public.set_admin_role('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2',false)" \
     "select public.set_admin_role('00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000a1',false)" cannot_remove_last_admin
check "$(echo "select count(*) from public.profiles where role='admin'" | psql_q)" "1" "admins removing each other in parallel cannot leave zero admins"

# 5. Ten questions from one student at the same moment -> exactly 5 accepted
#    (5/hour limit), and only those 5 notify the admin.
psql_q >/dev/null <<'SQL'
insert into public.lessons (id, course_id, title, position, duration_seconds, published) values
  ('10000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'L1', 0, 600, true);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000002', 's2@x.test');
insert into public.enrollments (user_id, course_id, source) values
  ('00000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'complimentary');
SQL
before=$(echo "select count(*) from public.email_outbox where kind = 'question_received'" | psql_q)
for i in $(seq 1 10); do
  (echo "set role authenticated; set request.jwt.claims = '{\"sub\":\"00000000-0000-0000-0000-000000000002\"}';
         begin;
         insert into public.questions (lesson_id, user_id, body) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'parallel $i');
         select pg_sleep(0.5); commit;" \
     | psql_q >/dev/null 2>&1 || true) &
done
wait
check "$(echo "select count(*) from public.questions where user_id = '00000000-0000-0000-0000-000000000002'" | psql_q)" "5" "10 parallel questions: exactly 5 accepted"
after=$(echo "select count(*) from public.email_outbox where kind = 'question_received'" | psql_q)
check "$((after - before))" "$((5 * $(echo "select count(*) from public.profiles where role='admin'" | psql_q)))" "10 parallel questions: admin emails only for the accepted ones"

# 6. Student paid twice (order B flagged). Refunds of A and B arrive at the same
#    moment -> no active enrollment (access must not survive on a refunded order).
psql_q >/dev/null <<'SQL'
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000003', 's3@x.test');
set role service_role;
select public.fulfill_checkout_session('cs_ra','pi_ra','00000000-0000-0000-0000-000000000003','c0000000-0000-0000-0000-000000000001','usd',4900,0,4900,null,'acct',false);
select public.fulfill_checkout_session('cs_rb','pi_rb','00000000-0000-0000-0000-000000000003','c0000000-0000-0000-0000-000000000001','usd',4900,0,4900,null,'acct',false);
SQL
race "select public.apply_refund_state('pi_ra', 4900)" "select public.apply_refund_state('pi_rb', 4900)" ok
check "$(echo "select count(*) from public.enrollments where user_id = '00000000-0000-0000-0000-000000000003' and revoked_at is null" | psql_q)" "0" "parallel refunds of both orders leave no access"
check "$(echo "select count(*) from public.orders where user_id = '00000000-0000-0000-0000-000000000003' and status = 'refunded'" | psql_q)" "2" "parallel refunds: both orders recorded as refunded"

# 7. Same pair, reverse order (refund of the flagged order B first, then A).
psql_q >/dev/null <<'SQL'
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000004', 's4@x.test');
set role service_role;
select public.fulfill_checkout_session('cs_rc','pi_rc','00000000-0000-0000-0000-000000000004','c0000000-0000-0000-0000-000000000001','usd',4900,0,4900,null,'acct',false);
select public.fulfill_checkout_session('cs_rd','pi_rd','00000000-0000-0000-0000-000000000004','c0000000-0000-0000-0000-000000000001','usd',4900,0,4900,null,'acct',false);
SQL
race "select public.apply_refund_state('pi_rd', 4900)" "select public.apply_refund_state('pi_rc', 4900)" ok
check "$(echo "select count(*) from public.enrollments where user_id = '00000000-0000-0000-0000-000000000004' and revoked_at is null" | psql_q)" "0" "parallel refunds (reverse order) leave no access"

# 8. A duplicate purchase (order B) is being fulfilled while order A is refunded.
#    The refund must see order B and move access to it; otherwise the student
#    holds a paid order with no access.
psql_q >/dev/null <<'SQL'
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000005', 's5@x.test'),
                                          ('00000000-0000-0000-0000-000000000006', 's6@x.test');
set role service_role;
select public.fulfill_checkout_session('cs_fa','pi_fa','00000000-0000-0000-0000-000000000005','c0000000-0000-0000-0000-000000000001','usd',4900,0,4900,null,'acct',false);
select public.fulfill_checkout_session('cs_ga','pi_ga','00000000-0000-0000-0000-000000000006','c0000000-0000-0000-0000-000000000001','usd',4900,0,4900,null,'acct',false);
SQL
active_order() { echo "select o.stripe_checkout_session_id from public.enrollments e join public.orders o on o.id = e.order_id where e.user_id = '$1' and e.revoked_at is null" | psql_q; }
race "select public.fulfill_checkout_session('cs_fb','pi_fb','00000000-0000-0000-0000-000000000005','c0000000-0000-0000-0000-000000000001','usd',4900,0,4900,null,'acct',false)" \
     "select public.apply_refund_state('pi_fa', 4900)" ok
check "$(active_order 00000000-0000-0000-0000-000000000005)" "cs_fb" "refund during a duplicate purchase's fulfillment moves access to the new order"
race "select public.apply_refund_state('pi_ga', 4900)" \
     "select public.fulfill_checkout_session('cs_gb','pi_gb','00000000-0000-0000-0000-000000000006','c0000000-0000-0000-0000-000000000001','usd',4900,0,4900,null,'acct',false)" ok
check "$(active_order 00000000-0000-0000-0000-000000000006)" "cs_gb" "purchase during a refund of the earlier order gets access"
check "$(echo "select count(*) from public.orders where stripe_checkout_session_id in ('cs_fb','cs_gb') and needs_review" | psql_q)" "0" "neither new order is left flagged without access"

EXPECTED=14
echo "---- concurrency: $pass passed, $fail failed (expected $EXPECTED checks)"
if [ "$pass" -ne "$EXPECTED" ]; then echo "FAIL concurrency: ran $pass passing checks, expected $EXPECTED"; fail=$((fail + 1)); fi
[ "$fail" -eq 0 ]
```

## 6.4 supabase/tests/run.sh — runner

```bash
#!/usr/bin/env bash
# Usage: supabase/tests/run.sh   (needs a local Postgres 15+; runs as the postgres user)
# Applies supabase_stubs.sql + migrations to a fresh database, runs rls_test.sql,
# then the two-session concurrency tests. Exits non-zero on any FAIL or ERROR,
# or if the number of checks that ran differs from the expected total (a check
# that silently stops running must not look like a pass).
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=jda_test
EXPECTED_SQL=227
PSQL=(psql -v ON_ERROR_STOP=1 -X -q)
su postgres -c "dropdb --if-exists $DB && createdb $DB"
files="supabase/tests/supabase_stubs.sql $(ls supabase/migrations/*.sql | tr '\n' ' ') supabase/tests/rls_test.sql"
out=$(su postgres -c "${PSQL[*]} -d $DB $(for f in $files; do printf -- '-f %s ' "$f"; done)" 2>&1 >/dev/null || true)
echo "$out" | grep -E 'PASS|FAIL|ERROR' | sed -E 's/^.*(PASS|FAIL|ERROR)/\1/'
pass=$(echo "$out" | grep -c 'PASS' || true); fail=$(echo "$out" | grep -cE 'FAIL|ERROR' || true)
echo "---- sql: $pass passed, $fail failed (expected $EXPECTED_SQL checks)"
if [ "$pass" -ne "$EXPECTED_SQL" ]; then echo "FAIL sql: ran $pass passing checks, expected $EXPECTED_SQL"; fail=$((fail + 1)); fi
bash supabase/tests/concurrency_test.sh || fail=$((fail + 1))
[ "$fail" -eq 0 ]
```

---

# PART 7 — Actual test output (captured when this package was generated)

```text
Generated: 2026-12-03 06:59 UTC
Database:  PostgreSQL 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1) on x86_64-pc-linux-gnu
Command:   supabase/tests/run.sh

PASS new users default to student
PASS profile email lowercased
PASS bootstrap: first admin created when none exist
PASS bootstrap: refused once an admin exists (env cannot keep overriding)
PASS bootstrap: second call changed nothing
PASS bootstrap: audited
PASS answer marks question answered
PASS outbox: each new question queues an email to the admin
PASS outbox: each answer queues an email to the asker
PASS anon: sees only published courses
PASS anon: sees published outline of published courses only
PASS anon: no privilege on lesson_media
PASS anon: no privilege on lesson_transcripts
PASS anon: no privilege on lesson_resources
PASS anon: no privilege on enrollments
PASS anon: no privilege on profiles
PASS anon: no privilege on audit_log
PASS anon: no privilege on email_outbox
PASS anon: no privilege on certificates
PASS anon: non-secret settings readable
PASS anon: can verify a certificate by number
PASS anon: lesson matched by title shows as locked
PASS anon: locked hit snippet never comes from the transcript
PASS anon: word only in a locked transcript returns NO result (no existence leak)
PASS anon: locked lesson rank ignores transcript (no ranking leak)
PASS anon: search never returns draft content
PASS anon: archived course content not searchable
PASS anon: cannot call user_has_course_access
PASS anon: free preview still needs an account
PASS s2: no access to paid course
PASS s2: reads only own profile
PASS s2: cannot see other students enrollments
PASS s2: cannot see other students orders
PASS s2: cannot read locked transcript
PASS s2: cannot read locked resources
PASS s2: cannot read locked reflection questions
PASS s2: cannot read s1 reflections
PASS s2: cannot see Q&A on locked lesson (even public)
PASS s2: cannot see answers on locked lesson
PASS s2: no lesson_media
PASS s2: no quiz on locked lesson
PASS s2: no audit log
PASS s2: archived course hidden
PASS s2: no one else's progress
PASS s2: locked transcript not searchable when signed in either
PASS s2: free preview works with a free account
PASS s2: cannot save progress on locked lesson
PASS s2: cannot self-enroll
PASS s2: cannot promote self to admin (column not granted)
PASS s2: cannot change profile email directly
PASS s2: can update own name and email preferences
PASS s2: cannot ask on locked lesson
PASS s2: cannot answer reflection on locked lesson
PASS s2: cannot call fulfill_checkout_session
PASS s2: cannot call set_admin_role
PASS s2: cannot call bootstrap_first_admin
PASS s2: cannot call grant_course_access
PASS s2: cannot call apply_dispute_state
PASS s1: has access via complimentary grant
PASS s1: reads transcripts of owned lessons (incl. archived course)
PASS s1: reads study guide row
PASS s1: still never sees lesson_media (server signs URLs)
PASS s1: unpublished lesson hidden
PASS s1: archived course still visible to its student
PASS s1: archived course lessons visible to its student
PASS s1: sees own private + public questions
PASS s1: sees answers to own questions
PASS s1: transcript search finds spoken phrase with snippet
PASS s1: transcript boosts rank only for a student with access
PASS s1: archived course transcript searchable by its student
PASS s1: quizzes hidden while the quizzes_enabled flag is off
PASS s1: cannot submit a quiz while the flag is off
PASS s1: 50% watched is not complete
PASS s1: 90% watched marks complete
PASS s1: rewatching keeps max + completion, updates resume point
PASS s1: position clamped to duration
PASS s1: seeking ahead never inflates hours studied (35s cap per save)
PASS s1: no certificate before every published lesson is complete
PASS s1: manual mark-complete works
PASS s1: certificate needs a name
PASS s1: certificate issued when complete (unpublished lesson ignored)
PASS s1: re-issuing returns the same certificate
PASS s1: cannot self-publish a question
PASS s1: 6th question in an hour is rate-limited
PASS outbox: exactly one completion email per certificate
PASS s1: sees quiz and options once enabled
PASS s1: answer key column is not readable
PASS s1: explanations hidden until submission
PASS s1: correct answer graded on the server and passes
PASS s1: wrong answer scores 0
PASS s1: attempts recorded
PASS s3: sees only the PUBLIC question on a lesson they own
PASS s3: sees only the public answer
PASS s3: cannot read s1 reflections
PASS s3: cannot read s1 quiz attempts
PASS s3: normal playback counts toward hours studied
PASS s3: cannot read s1 progress
PASS s3: cannot read s1 certificates
PASS admin: sees drafts and archived
PASS admin: reads lesson_media
PASS admin: reflections stay private to the student
PASS admin: reads audit log
PASS admin: outbox (contains recipient emails) is server-only (no privilege)
PASS admin: no direct writes from the browser (server code only; no privilege)
PASS admins: an admin can add an admin
PASS admins: a student cannot make anyone admin (actor re-checked in the DB)
PASS admins: all admins are equal (new admin removed the original one)
PASS admins: the last admin cannot be removed
PASS admins: the last admin's account cannot be deleted
PASS admins: removal takes effect immediately (next DB check)
PASS admins: removed admin is back to student visibility on the next query
PASS admins: every role change audited
PASS audit log is append-only (update)
PASS audit log is append-only (delete)
PASS webhook replay: second fulfillment is a no-op
PASS webhook replay: exactly one order
PASS webhook replay: exactly one enrollment
PASS webhook replay: exactly one receipt email queued
PASS discounted purchase recorded as coupon source
PASS purchase grants access
PASS refund before fulfillment reports order_not_found (webhook retries)
PASS partial refund recorded
PASS partial refund keeps access
PASS full refund recorded
PASS full refund revokes access
PASS full refund: paid lesson no longer viewable
PASS refund replay is idempotent
PASS one refund email per refund amount (partial + full), none on replay
PASS refund keeps learning progress
PASS refund reversed by Stripe (amount back to 0) recorded
PASS refund reversal restores access
PASS repurchase after refund grants access again
PASS repurchase: previous progress is restored
PASS repurchase: history kept, one active enrollment
PASS late refund reversal on the OLD order never creates a second active enrollment
PASS dispute before fulfillment reports order_not_found
PASS open dispute suspends access
PASS suspension is not a revocation
PASS won dispute restores access
PASS lost dispute revokes access
PASS dispute replay is idempotent
PASS inquiry (warning_*) suspends access
PASS inquiry closed restores access
PASS dispute under appeal keeps access suspended
PASS prevented dispute restores access
PASS unknown dispute status is rejected
PASS admin grants complimentary access
PASS granting twice is a no-op
PASS grant audited once
PASS admin cannot fabricate a purchase enrollment
PASS purchase supersedes a complimentary grant
PASS superseding purchase is not flagged for review
PASS free grant kept as history (superseded)
PASS duplicate paid purchase flagged needs_review
PASS duplicate purchase: course still appears once
PASS refunding the duplicate order does not remove access from the first
PASS admin revoke removes access
PASS revoke audited
PASS admin: sees all orders
PASS s1: sees only own orders
PASS s1: sees own enrollments only
PASS announcement goes to opted-in students only
PASS sending an announcement twice queues nothing new
PASS worker claims due emails
PASS preference re-checked at send time (opt-out suppresses)
PASS claimed jobs are locked from a second worker
PASS retryable failure is re-queued with backoff
PASS completed jobs marked sent
PASS dedupe keys are unique (no duplicate emails)
PASS a lesson with student progress cannot be deleted (unpublish instead)
PASS an answered reflection prompt cannot be deleted
PASS a purchase enrollment must reference an order
PASS new lesson after completion leaves the certificate valid
PASS reorder_lessons reorders atomically
PASS reorder requires an admin actor
PASS [DB-01] anon: SELECT on courses, lessons, app_settings only
PASS [DB-01] authenticated: no table-wide write privilege except deleting own reflections
PASS [DB-01] authenticated: column write grants are exactly the student-editable columns
PASS [DB-01] authenticated: no table-wide access to outbox, Stripe tables or the quiz answer key
PASS [DB-01] anon can execute only search_catalog and verify_certificate
PASS [DB-01] authenticated can execute only the student RPCs
PASS [DB-01] only the 4 RLS helpers in private are executable by API roles
PASS [DB-01] every public table has RLS enabled
PASS [DB-01] server (service_role) can execute every public RPC
PASS [DB-03] grantee of a draft course does not see its lessons
PASS [DB-03] ...consistent with the course row being hidden
PASS [SEC-01] student cannot set questions.created_at (no column privilege)
PASS [SEC-01] created_at is always set by the database (backdating ignored)
PASS [SEC-02] empty quiz submission is rejected
PASS [SEC-02] partial quiz submission is rejected
PASS [SEC-02] an option from another question does not count as an answer
PASS [SEC-02] rejected submissions record nothing
PASS [SEC-02] a complete submission is scored
PASS [DB-06] audio-only lesson: position clamped to audio length and auto-completes at 90%
PASS [DB-06] no known duration: position saved, no auto-complete
PASS [DB-06] ...manual completion still works
PASS [DB-02] published -> draft blocked while students have access
PASS [DB-02] a course without students can still go back to draft
PASS [DB-02] archiving keeps student access
PASS [DB-04] a lesson whose quiz has attempts cannot be deleted
PASS [DB-04] a quiz with attempts cannot be deleted
PASS [DB-05] 5,000 numbers: all unique, readable alphabet, JDA-XXXX-XXXX
PASS [DB-05] issued certificate uses the new format
PASS [DB-05] second block varies (no fixed UUID version digit)
PASS [DOC-01] revoking an unknown certificate raises
PASS [DOC-01] ...and writes no audit entry
PASS [PAY-02] second tab purchase flagged
PASS [PAY-02] refunding the first order moves access to the second paid order
PASS [PAY-02] ...and clears its review flag
PASS [PAY-02] ...audited
PASS [PAY-02] both orders refunded -> no access
PASS [PAY-02] refund replay does not resurrect access
PASS [PAY-02] (open dispute keeps the course suspended meanwhile)
PASS [PAY-02] lost dispute moves access to the other paid order
PASS [PAY-06] event for another dispute ignored while one is open
PASS [PAY-06] ...access stays suspended and the order is flagged
PASS [PAY-06] the open dispute still controls access (won restores)
PASS [PAY-05] unknown user: fulfillment does not raise (webhook returns 200)
PASS [PAY-05] ...order recorded and flagged for an admin refund
PASS [PAY-05] ...no email to a deleted account
PASS [PAY-05] refunding it clears the review flag
PASS [PAY-01] paid session with a mismatched price still grants access, flagged for review
PASS [EMAIL-01] a job that crashed the worker 8 times is failed, not reclaimed forever
PASS [EMAIL-01] a stale job under the cap is reclaimed
PASS [EMAIL-02] recipient address is re-read from the profile at send time
PASS [EMAIL-02] reminders/announcements skip an address that bounced
PASS [EMAIL-02] transactional email (receipt, refund) is still attempted
---- sql: 227 passed, 0 failed (expected 227 checks)
PASS concurrency: simultaneous bootstraps create exactly one admin
PASS concurrency: duplicate webhook in parallel creates one order
PASS concurrency: duplicate webhook in parallel creates one enrollment
PASS concurrency: two purchases in parallel leave one active enrollment
PASS concurrency: the losing parallel purchase is flagged for review
PASS concurrency: admins removing each other in parallel cannot leave zero admins
PASS concurrency: 10 parallel questions: exactly 5 accepted
PASS concurrency: 10 parallel questions: admin emails only for the accepted ones
PASS concurrency: parallel refunds of both orders leave no access
PASS concurrency: parallel refunds: both orders recorded as refunded
PASS concurrency: parallel refunds (reverse order) leave no access
PASS concurrency: refund during a duplicate purchase's fulfillment moves access to the new order
PASS concurrency: purchase during a refund of the earlier order gets access
PASS concurrency: neither new order is left flagged without access
---- concurrency: 14 passed, 0 failed (expected 14 checks)

Exit code: 0
```

Mutation check (run separately, Dec 3): 11 deliberate bugs (first round) and 17 more after the first independent review, injected one at a time, were each caught by at least one failing check — see Part 4 §8.

---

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

---

# PART 9 — Response to the first independent review (docs/REVIEW_RESPONSE.md, verbatim)

## Response to the independent review (Grok, Dec 3, 2026)

**Review verdict:** approved with revisions. No Critical findings. Four High: DB-01, AUTH-01, PAY-01, PAY-02.

**How each finding was handled:**
1. Read against the actual migration, tests and plan.
2. Where possible, reproduced on local Postgres 16 before changing anything.
3. Checked against official docs where this environment allows. Supabase docs come through Supabase's doc search tool. Stripe, Bunny, Resend, Vercel and GitHub docs sites are blocked here (see PLAN §1), so claims about them are marked **reviewer-cited** and are re-checked at build time or in the day-1 spike.
4. Accepted, partially accepted or rejected, with reasons.
5. Where accepted:
   - Schema-level fixes were made in the migration, with a regression test that fails without the fix (mutation-checked).
   - Plan-level fixes were made in [`PLAN.md`](PLAN.md).

No approved product decision was changed. Four items need the owner's decision; see the end of this document.

## Results after the changes (actually run)

**`supabase/tests/run.sh` on Postgres 16:**

| Run | Result |
|---|---|
| SQL checks | **227 passed, 0 failed**, previously 175. `run.sh` now fails if the count differs from the expected total. |
| Two-session concurrency checks | **14 passed, 0 failed**, previously 6. Every session's exit code is checked. |

The stub now mirrors Supabase's current platform. Tables get no automatic grants, so every privilege comes from the migration.

**Mutation check:**
- 17 of 17 deliberate regressions were caught, one injected at a time. There is one for each schema fix below.
- 2 were initially missed: the purchase lock and the question-limit lock. In both cases the test was too weak, not the schema wrong:
  - The question race didn't overlap. Each insert is now held open in a transaction.
  - The refund-vs-refund race is already covered by row locks. The race that really needs the purchase lock is "a duplicate purchase is fulfilled while the first order is refunded", and a test for it was added.

## Findings: verdicts

| ID | Sev. | Verdict | What was done / why |
|---|---|---|---|
| **DB-01** default grants | High | **Accept** | **Verified:** Supabase changelog 45329, via doc search; reproduced locally. All scattered grants and the lockdown block were replaced by **one explicit least-privilege "Privileges" section** at the end of the migration. The stub mirrors the new defaults. New **privilege-inventory tests** assert the exact table, column and function grants for anon and authenticated, that every table has RLS, and that service_role can run every RPC. Tests that expected "0 rows" now expect "permission denied", which is stricter. Grok's sample grants were adjusted to the real columns: `questions` insert is `(lesson_id, user_id, body)`, `is_public` stays admin-only, and `reflection_responses` updates only `response`. |
| **AUTH-01** auth/email limits | High | **Accept** | **Verified (Supabase docs):** verify and OTP limits are per IP; the auth-email limit is project-wide per hour and adjustable; `Sb-Forwarded-For` works only with a secret key, and only once enabled. Resend free-tier quota is reviewer-cited. Plan change: OTP send and verify run from the **browser** client (`@supabase/ssr`), so Supabase sees each attendee's own IP. Raise the auth-email limit, OTP limits and per-IP limits before Dec 29. Resend's paid tier for December needs **owner approval (cost)**. There is a new **conference-day checklist** (PLAN §4.9). |
| **PAY-01** price check rejects valid payments | High | **Accept** | The identity check is `metadata.course_id` + the course's Stripe **Product ID** (never replaced). A different Price, amount or currency **flags** the order (`review_reason='price_mismatch'`, via the new optional `p_review_reason` parameter) and **still grants access**. A paid session is never refused. Tested. |
| **PAY-02** paid order left without access | High | **Accept** (reproduced) | Two parts. (1) `private.transfer_access_to_other_paid_order` runs after a full refund or a lost dispute. If the student has another paid, unrefunded, undisputed order for the course with no enrollment, access moves to it. The move is audited and the review flag cleared. (2) `private.lock_purchase(user, course)`, an advisory lock, now serializes fulfillment, refunds and disputes per student and course. That closes a race the reviewer didn't list: a refund running while a duplicate purchase is being fulfilled. Tests: ADV-6, ADV-7, both refunded → no access, and three concurrency races. |
| **PAY-03** idempotency key vs `expires_at` | Med | **Accept** (reviewer-cited; matches Stripe's documented rule that a repeated key with different parameters is an error) | `expires_at` = end of the 10-minute window + 31 min. That keeps it identical inside the window and always ≥ 30 min after creation. On an idempotency or conflict error, wait 1 s and retry once. The "reuse open session" alternative was not chosen, because it needs a new column. |
| **SEC-01** question limit bypass/race | Med | **Accept** (reproduced) | The trigger forces `created_at = now()` and takes a per-student advisory lock before counting. Students can't write `created_at` at all (column grant). Tests: spoofing denied, backdating ignored, and 10 parallel inserts give exactly 5, with exactly 5 admin emails. The optional email digest was **rejected**: the limit already caps it at 5 per hour per student. |
| **SEC-02** empty quiz returns the key | Med | **Accept** (reproduced) | Raises `incomplete_attempt` unless every question has a valid option of *that* question. Nothing is recorded. Tests: empty, partial, and an option from another question. |
| **AUTH-02** secure email change = two codes | Med | **Accept; decision needed (Q9)** | The Change Email and Reauthentication templates become code-only, alongside Magic Link and Confirm signup. Whether secure email change stays on (two codes) is the owner's call. The "lost old inbox" support path is documented. |
| **MEDIA-01** expiring URLs, CDN token type | Med | **Accept** (reviewer-cited Bunny docs; confirmed in the day-1 spike) | On media `error`, or a stall after resume: fetch a fresh signed URL, restore the position and play. Audio URL lifetime is duration + 6 h. Bunny **Advanced** CDN token with `token_path=/{videoId}/` for HLS and MP4. Direct files rely on tokens, not referrer rules. |
| **MEDIA-02** GitHub Actions audio job | Med | **Accept the risk; the replacement needs a decision (Q3, revised)** | Agreed: GitHub secrets, a dispatch token and ToS ambiguity are the riskiest moving parts. But SPEC §4 requires audio to be "upload[ed], or generate[d] from the video", so simply dropping generation would change an approved requirement. Recommendation: generate with a **Vercel Function** stream-copy remux (`ffmpeg -vn -c:a copy`), triggered on Bunny "Finished" and by an admin button. The MP4 rendition serves as audio until the file exists. |
| **TEST-01** test environment | Med | **Accept** | Done: the stub mirrors current defaults, expected totals are asserted, concurrency sessions are exit-code-checked, and races are made to overlap. Planned (PLAN §8): run the suite against `supabase start`, plus a staging PostgREST smoke test with real JWTs before launch. The stubs still run as superuser; that remaining limit is documented. |
| **DB-02** published→draft cuts students off | Low | **Accept** | A trigger raises `course_has_students` if a course with active enrollments goes back to draft. Archive instead. Tested both ways. |
| **DB-03** grantee sees draft outline | Low | **Accept** | The "archived" lesson policy now requires the course to actually be archived. A grantee of a draft course sees neither the course nor its lessons. The Dec 10 demo course must be published, or demoed by an admin. |
| **DB-04** quiz attempts cascade | Low | **Accept** | `quiz_attempts.quiz_id … on delete restrict`, the same rule as progress. Tested on both the lesson and the quiz. |
| **DB-05** certificate numbers | Low | **Accept** | `JDA-XXXX-XXXX` from the alphabet `23456789ABCDEFGHJKMNPQRSTVWXYZ` (no 0/O/1/I/L/U), built from random UUID bytes with the version byte skipped. Retries a collision up to 3 times. Tested on 5,000 numbers. |
| **DB-06** null duration | Low | **Accept** | `coalesce(lessons.duration_seconds, lesson_media.audio_duration_seconds)`. With no known duration, the position is saved and manual completion works. Tested. |
| **SEC-03** other students' `user_id` | Low | **Reject** | The impact is pseudonymous UUIDs, with no names or emails. Hiding the column breaks the student's own "my questions" filter unless we add a view, which is extra surface for no real privacy gain: a question's text identifies its author more than the UUID does. `answers.author_id` only reveals which admin answered, which isn't secret. Recorded as a known limitation. |
| **PAY-04** payment methods | Low | **Accept** (reviewer-cited) | Checkout passes `payment_method_types: ['card']`. Apple Pay and Google Pay come through card wallets. Verify in test mode, and in Instagram/Facebook in-app browsers (fallback to card entry). |
| **PAY-05** deleted user at webhook | Low | **Accept** (reproduced) | The order is recorded with `user_id null`, `needs_review`, `'unknown_user'`, and audited. No enrollment, no email, and the webhook returns 200. Refunding it clears the flag. Tested. |
| **PAY-06** second dispute | Low | **Accept** | An event for a different dispute while one is open returns `ignored_other_dispute_open` and flags the order (`multiple_disputes`). The open dispute keeps control. Tested. |
| **EMAIL-01** endless reclaim | Low | **Accept** (reproduced) | Stale `sending` rows with `attempts ≥ 8` become `failed` (`abandoned_after_max_attempts`). Tested. |
| **EMAIL-02** worker details | Low | **Accept a–d; e partially** | (a) Throttle about 8 sends/s and honor 429 `retry-after` (plan). (b) The recipient is re-read from `profiles` at claim time (schema, tested). (c) Announcements and reminders skip addresses that bounced or complained (schema, tested; no new column). Transactional mail is still attempted. (d) The one-click `List-Unsubscribe-Post` header on announcements and reminders (plan). (e) The admin "retry" re-queues only `failed` rows with no `provider_message_id`. Abandoned ones show a warning that they may have been sent. |
| **EMAIL-03** announcement comment | Low | **Accept** (comment fix) | The comment now matches the code: all opted-in students. Course-scoped sends were **not added**, since no requirement asks for them. The sign-up and profile flow offers the announcements opt-in. |
| **MEDIA-03** missed Bunny webhook | Low | **Accept** (reviewer-cited) | A cron every 10 min re-fetches `lesson_media` stuck in uploading or processing for over 15 min. Unknown Bunny statuses are ignored. |
| **AUTH-03** getClaims, reload | Opt. | **Accept** | Enable asymmetric JWT signing keys on new projects. The code screen keeps the pending email in `sessionStorage` and the URL, so an in-app-browser reload doesn't lose it. |
| **OPS-01** backups/reconcile | Low | **Accept** | Storage originals (audio, PDFs) are copied outside the project. Stripe reconciliation looks back **7 days**. Manual migration runs use `psql -1`. Restore drill before launch (already planned). |
| **DOC-01** docs/comments | Low | **Accept a, c, d; correct b** | (a) The outbox comment no longer mentions the Send Email Hook. (c) `revoke_certificate` raises `certificate_not_active` for an unknown or already-revoked ID, with no audit row (tested). (d) Bunny transcription is now in the cost table (reviewer-cited $0.10 per language-minute). (b) Supabase's page (doc search, Dec 3) says legacy keys are being deprecated, **without a firm date** in what we could read. Grok's "early 2027" isn't confirmed either, so the wording now says "being deprecated; date not fixed". |
| **TEST-02** permanent probes | Opt. | **Accept** | Every reproduced probe is now a permanent check: 52 new SQL checks and 8 new concurrency checks. |

## Not adopted (scope or overengineering)
- Course-scoped announcements (EMAIL-03 alternative): no requirement.
- A digest for admin question notifications (SEC-01 option): the 5/hour limit already bounds it.
- Column-hiding views for Q&A (SEC-03): see above.
- Keeping old Price IDs in `stripe_catalog` (PAY-01 option): not needed once the check uses the Product.

## Remaining limitations (honest)
- **Stubs, not Supabase.** The tests run on plain Postgres as a superuser, with no PostgREST, JWT, Storage or Auth. A `supabase start` run and a staging smoke test are planned before launch (PLAN §8).
- **Docs access.** Stripe, Bunny, Resend, Vercel and GitHub claims couldn't be re-read here (blocked hosts). They are marked reviewer-cited and checked at build time.
- **Not yet built:** the auth rate-limit behavior, Resend quotas and Bunny token behavior are verified only in staging or the day-1 spike, because no application code exists yet.
- **SEC-03:** pseudonymous asker IDs stay visible to other students on public questions.

## Decisions needed from the owner
1. **Q3 (revised): audio from video.** Recommended: an automatic Vercel Function remux, with MP4 fallback until it's ready, plus direct upload. The alternative is MP4 fallback plus direct upload only. It's simpler, but listeners stream the smallest video file, several times larger than audio, which matters on phone data. It also doesn't really "generate" audio as SPEC §4 requires. The GitHub Actions job is no longer recommended.
2. **Q9 (new): secure email change.** Recommended: **keep it on.** It is Supabase's default, and the student confirms with a code from the old and the new address, which prevents account takeover through a stolen session. A student who lost the old inbox goes through support: an admin changes the email with the Admin API, audited. The alternative is off: one code to the new address, plus a notice to the old address.
3. **Resend paid tier for December** (about $20/month). Per the reviewer, the free tier allows 100 emails/day (confirm at signup), and a conference day would exceed it.
4. **Supabase limits:** raise them in the dashboard before Dec 29 (auth emails/hour, OTP sends and verifies per IP). This is a settings change, not a cost.
