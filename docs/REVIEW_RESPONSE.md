# Response to the independent review (Grok, Dec 3, 2026)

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
