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
