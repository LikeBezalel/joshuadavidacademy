#!/usr/bin/env bash
# Usage: supabase/tests/run.sh   (needs a local Postgres; runs as the postgres user)
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=jda_test
PSQL=(psql -v ON_ERROR_STOP=1 -X -q)
su postgres -c "dropdb --if-exists $DB && createdb $DB"
files="supabase/tests/supabase_stubs.sql $(ls supabase/migrations/*.sql | tr '\n' ' ') supabase/tests/rls_test.sql"
out=$(su postgres -c "${PSQL[*]} -d $DB $(for f in $files; do printf -- '-f %s ' "$f"; done)" 2>&1 >/dev/null)
echo "$out" | grep -E 'PASS|FAIL|ERROR' | sed -E 's/^.*(PASS|FAIL|ERROR)/\1/'
pass=$(echo "$out" | grep -c 'PASS' || true); fail=$(echo "$out" | grep -cE 'FAIL|ERROR' || true)
echo "---- $pass passed, $fail failed"
[ "$fail" -eq 0 ]
