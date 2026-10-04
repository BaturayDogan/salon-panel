#!/usr/bin/env bash
# CI-only: requires an EMPTY, disposable PostgreSQL database named salon_test.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${TEST_DATABASE_URL:?Set TEST_DATABASE_URL to the disposable salon_test database}"
export PGCONNECT_TIMEOUT=5
psql_test() { psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 "$@"; }
[[ "$(psql_test -Atc 'select current_database()')" == salon_test ]] || { echo 'Refusing non-test database'; exit 1; }
[[ "$(psql_test -Atc "select count(*) from pg_tables where schemaname='public'")" == 0 ]] || { echo 'Test database must be empty'; exit 1; }
race_tmp=$(mktemp -d)
trap 'rm -rf "$race_tmp"' EXIT
psql_test -q <<'SQL'
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated,anon;
SQL
for migration in supabase/migrations/*.sql; do psql_test -q -f "$migration" > /dev/null; done
psql_test -q <<'SQL'
insert into auth.users values('00000000-0000-4000-8000-000000000001',now());
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select public.create_organization('00000000-0000-4000-8000-000000000002','Race salon','Merkez') org \gset
select id loc from public.locations where organization_id=:'org' \gset
select public.save_catalog_item('employees','00000000-0000-4000-8000-000000000003',:'org',:'loc','Test worker',true,0);
select public.save_catalog_item('services','00000000-0000-4000-8000-000000000004',:'org',:'loc','Kesim',true,0,30,50000);
select public.save_customer('00000000-0000-4000-8000-000000000005',:'org','Test customer','+905000000000',true,0);
select public.save_employee_service('00000000-0000-4000-8000-000000000006',:'org',:'loc','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000004',true,0);
select jsonb_agg(jsonb_build_object('day',d,'slots','[[540,1080]]'::jsonb) order by d) week from generate_series(1,7) d \gset
select public.save_work_schedule(:'org',:'loc',null,:'week',0);
select public.save_work_schedule(:'org',:'loc','00000000-0000-4000-8000-000000000003',:'week',0);
reset role;
create table public.race_fixture as select :'org'::uuid org,:'loc'::uuid loc;
grant select on public.race_fixture to authenticated;
SQL
booking() {
 printf "select public.save_appointment('%s',org,loc,'00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000004','2090-01-02',%s,0) from public.race_fixture;" "$1" "$2"
}
block() {
 printf "select public.save_time_block('%s',org,loc,'00000000-0000-4000-8000-000000000003','2090-01-02',%s,%s,'meal',true,0) from public.race_fixture;" "$1" "$2" "$3"
}
run_race() {
 local first="$1" second="$2" expected="$3"
 rm -f "$race_tmp/ready"
 cat > "$race_tmp/first.sql" <<SQL
\set VERBOSITY sqlstate
begin;
set local statement_timeout='15s';
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
$first
\! touch "$race_tmp/ready"
select pg_sleep(2);
commit;
SQL
 cat > "$race_tmp/second.sql" <<SQL
\set VERBOSITY sqlstate
begin;
set local statement_timeout='15s';
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
$second
commit;
SQL
 psql_test -q -f "$race_tmp/first.sql" > "$race_tmp/first.log" 2>&1 &
 local first_pid=$!
 for ((i=0;i<100;i++)); do
  [[ -f "$race_tmp/ready" ]] && break
  if ! kill -0 "$first_pid" 2>/dev/null; then cat "$race_tmp/first.log"; wait "$first_pid"; exit 1; fi
  sleep 0.05
 done
 [[ -f "$race_tmp/ready" ]] || { echo 'First transaction did not reach lock barrier'; wait "$first_pid"; exit 1; }
 local second_status=0
 psql_test -q -f "$race_tmp/second.sql" > "$race_tmp/second.log" 2>&1 || second_status=$?
 wait "$first_pid"
 if [[ "$expected" == success ]]; then
  [[ "$second_status" == 0 ]] || { cat "$race_tmp/second.log"; exit 1; }
 else
  [[ "$second_status" != 0 && "$(cat "$race_tmp/second.log")" == *"$expected"* ]] || { cat "$race_tmp/second.log"; echo 'Unexpected concurrent outcome'; exit 1; }
 fi
}
run_race "$(booking '10000000-0000-4000-8000-000000000001' 600)" "$(booking '10000000-0000-4000-8000-000000000002' 600)" 23P01
run_race "$(booking '10000000-0000-4000-8000-000000000003' 660)" "$(booking '10000000-0000-4000-8000-000000000003' 660)" success
run_race "$(block '10000000-0000-4000-8000-000000000004' 900 930)" "$(booking '10000000-0000-4000-8000-000000000005' 900)" 23P01
run_race "$(booking '10000000-0000-4000-8000-000000000006' 930)" "$(block '10000000-0000-4000-8000-000000000007' 930 960)" 23P01
[[ "$(psql_test -Atc 'select count(*) from public.appointments')" == 3 ]]
[[ "$(psql_test -Atc 'select count(*) from public.time_blocks')" == 1 ]]
[[ "$(psql_test -Atc "select count(*) from public.audit_logs where target_id='10000000-0000-4000-8000-000000000003'")" == 1 ]]
echo 'PASS: concurrent bookings, exact retry, and both block/booking orders'
