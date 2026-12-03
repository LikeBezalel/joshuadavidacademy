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
