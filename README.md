# Joshua David Academy

Online course academy for a preaching ministry (joshuadavidacademy.com).

**Status: planning.** No application code yet. The plan and schema are under independent review.

| Document | What it is |
|---|---|
| [`docs/SPEC.md`](docs/SPEC.md) | Revised specification (final scope) |
| [`docs/PLAN.md`](docs/PLAN.md) | Build plan, architecture, decisions, open questions |
| [`docs/GROK_REVIEW.md`](docs/GROK_REVIEW.md) | Self-contained review package (generated) |
| [`docs/SPEC_ORIGINAL.md`](docs/SPEC_ORIGINAL.md) | Original specification, verbatim |
| [`supabase/migrations/`](supabase/migrations/) | Proposed database schema with RLS |
| [`supabase/tests/`](supabase/tests/) | Database access, payment and concurrency tests |

## Running the database tests

Needs a local PostgreSQL 15+ server and runs as the `postgres` user:

```bash
supabase/tests/run.sh
```

## Rebuilding the review package

This runs the tests and then assembles `docs/GROK_REVIEW.md` from the real files:

```bash
scripts/build-grok-review.sh
```

Setup instructions for Supabase, Bunny Stream, Stripe and Resend, and the full environment variable list (see `docs/SPEC.md` §10), will be added here when the build starts.
