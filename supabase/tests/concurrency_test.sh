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
