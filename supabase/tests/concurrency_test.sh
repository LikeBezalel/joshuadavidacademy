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

race() {  # $1 = SQL for A (run inside a held transaction), $2 = SQL for B
  (echo "set role service_role; begin; $1; select pg_sleep(1.5); commit;" | psql_q >/dev/null 2>&1) &
  sleep 0.5
  (echo "set role service_role; $2;" | psql_q >/dev/null 2>&1) || true
  wait
}

# 1. Two first-admin bootstraps at once -> exactly one admin.
race "select public.bootstrap_first_admin('00000000-0000-0000-0000-0000000000a1')" \
     "select public.bootstrap_first_admin('00000000-0000-0000-0000-0000000000a2')"
check "$(echo "select count(*) from public.profiles where role='admin'" | psql_q)" "1" "simultaneous bootstraps create exactly one admin"

# 2. Same Checkout Session delivered twice at the same moment -> one order, one enrollment.
F="select public.fulfill_checkout_session('cs_1','pi_1','00000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','usd',4900,0,4900,null,'acct',false)"
race "$F" "$F"
check "$(echo "select count(*) from public.orders" | psql_q)" "1" "duplicate webhook in parallel creates one order"
check "$(echo "select count(*) from public.enrollments" | psql_q)" "1" "duplicate webhook in parallel creates one enrollment"

# 3. Two different paid sessions for the same course at once -> one active enrollment, other order flagged.
F2="select public.fulfill_checkout_session('cs_2','pi_2','00000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','usd',4900,0,4900,null,'acct',false)"
F3="select public.fulfill_checkout_session('cs_3','pi_3','00000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','usd',4900,0,4900,null,'acct',false)"
echo "update public.enrollments set revoked_at = now(), revoked_reason = 'refund'" | psql_q
race "$F2" "$F3"
check "$(echo "select count(*) from public.enrollments where revoked_at is null" | psql_q)" "1" "two purchases in parallel leave one active enrollment"
check "$(echo "select count(*) from public.orders where needs_review" | psql_q)" "1" "the losing parallel purchase is flagged for review"

# 4. Two admins removing each other at the same moment -> at least one admin remains.
echo "set role service_role; select public.set_admin_role('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2',true)" | psql_q >/dev/null
race "select public.set_admin_role('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2',false)" \
     "select public.set_admin_role('00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000a1',false)"
check "$(echo "select count(*) from public.profiles where role='admin'" | psql_q)" "1" "admins removing each other in parallel cannot leave zero admins"

echo "---- concurrency: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
