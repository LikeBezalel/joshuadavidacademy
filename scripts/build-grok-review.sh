#!/usr/bin/env bash
# Assembles docs/GROK_REVIEW.md (the self-contained independent-review package)
# from the repo's real files, after running the database tests so the package
# always contains the actual SQL, the actual tests and their actual output.
# Usage: scripts/build-grok-review.sh   (needs local Postgres; see supabase/tests/run.sh)
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=docs/GROK_REVIEW.md
RESULTS=docs/review/07-test-results.txt

{
  echo "Generated: $(date -u '+%Y-%m-%d %H:%M UTC')"
  echo "Database:  $(su postgres -c 'psql -X -t -A -c "select version()"' | cut -d, -f1)"
  echo "Command:   supabase/tests/run.sh"
  echo
  set +e; bash supabase/tests/run.sh 2>&1; code=$?; set -e
  echo
  echo "Exit code: $code"
} > "$RESULTS"
grep -q '^Exit code: 0$' "$RESULTS" || { echo "Tests failed; not building the package." >&2; cat "$RESULTS" >&2; exit 1; }

fence() { echo; echo "\`\`\`$1"; cat "$2"; echo "\`\`\`"; echo; }
{
  echo "# Joshua David Academy — Independent Technical Review Package"
  echo
  echo "> Self-contained. Paste this whole document into the reviewer. Parts: 1 Instructions · 2 Background · 3 Revised spec · 4 Build plan & architecture · 5 SQL migration · 6 Database tests · 7 Test results · 8 Documentation · 9 Response to the first review."
  echo
  cat docs/review/00-instructions.md; echo; echo "---"; echo
  cat docs/review/01-background.md;   echo; echo "---"; echo
  echo "# PART 3 — Revised specification (docs/SPEC.md, verbatim)"; echo
  sed -e 's/^# /## /' docs/SPEC.md;  echo; echo "---"; echo
  echo "# PART 4 — Build plan and architecture (docs/PLAN.md, verbatim)"; echo
  sed -e 's/^# /## /' docs/PLAN.md;  echo; echo "---"; echo
  echo "# PART 5 — Proposed SQL migration (supabase/migrations/20261203000000_initial_schema.sql, verbatim)"
  fence sql supabase/migrations/20261203000000_initial_schema.sql
  echo "---"; echo
  echo "# PART 6 — Database tests (verbatim)"; echo
  echo "## 6.1 supabase/tests/supabase_stubs.sql — minimal stand-ins for Supabase's roles, auth schema and storage schema"
  fence sql supabase/tests/supabase_stubs.sql
  echo "## 6.2 supabase/tests/rls_test.sql — access, RLS, payment, admin and outbox checks"
  fence sql supabase/tests/rls_test.sql
  echo "## 6.3 supabase/tests/concurrency_test.sh — two real sessions racing"
  fence bash supabase/tests/concurrency_test.sh
  echo "## 6.4 supabase/tests/run.sh — runner"
  fence bash supabase/tests/run.sh
  echo "---"; echo
  echo "# PART 7 — Actual test output (captured when this package was generated)"
  fence text "$RESULTS"
  echo "Mutation check (run separately, Dec 3): 11 deliberate bugs (first round) and 17 more after the first independent review, injected one at a time, were each caught by at least one failing check — see Part 4 §8."
  echo; echo "---"; echo
  cat docs/review/08-documentation.md
  echo; echo "---"; echo
  echo "# PART 9 — Response to the first independent review (docs/REVIEW_RESPONSE.md, verbatim)"; echo
  sed -e 's/^# /## /' docs/REVIEW_RESPONSE.md
} > "$OUT"
echo "Wrote $OUT ($(wc -c < "$OUT") bytes, $(wc -l < "$OUT") lines)"
