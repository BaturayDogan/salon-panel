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
create role service_role nologin;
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
# A past appointment fixture for receipt races; never run against customer data.
psql_test -q <<'SQL'
update public.appointments set start_at=now()-interval '2 hours',end_at=now()-interval '90 minutes' where id='10000000-0000-4000-8000-000000000001';
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select public.finish_appointment('10000000-0000-4000-8000-000000000001',org,'completed',1) from public.race_fixture;
SQL
payment() {
 printf "select public.save_payment('%s',org,'10000000-0000-4000-8000-000000000001',%s,'%s',%s,%s) from public.race_fixture;" "$1" "$2" "$3" "$4" "$5"
}
run_race "$(payment '20000000-0000-4000-8000-000000000001' 45050 cash 0 null)" "$(payment '20000000-0000-4000-8000-000000000002' 45050 cash 0 null)" 23505
run_race "$(payment '20000000-0000-4000-8000-000000000001' 47525 card 1 "'both'")" "$(payment '20000000-0000-4000-8000-000000000001' 47525 card 1 "'both'")" success
run_race "$(payment '20000000-0000-4000-8000-000000000001' 50000 card 2 "'amount'")" "$(payment '20000000-0000-4000-8000-000000000001' 55000 card 2 "'amount'")" 40001
[[ "$(psql_test -Atc 'select count(*) from public.transactions')" == 1 ]]
[[ "$(psql_test -Atc 'select amount_kurus from public.transactions')" == 50000 ]]
[[ "$(psql_test -Atc 'select count(*) from private.transaction_revisions')" == 2 ]]
echo 'PASS: duplicate receipts, exact correction retry and conflicting corrections'
# Duplicate Meta deliveries must commit exactly one inbox row.
psql_test -q <<'SQL'
insert into public.whatsapp_channels(organization_id,location_id,waba_id,phone_number_id,active)
select org,loc,'100','200',true from public.race_fixture;
SQL
inbound="reset role;set local role service_role;select public.receive_whatsapp_messages('[{\"waba_id\":\"100\",\"phone_number_id\":\"200\",\"message_id\":\"wamid.race\",\"sender\":\"905551112233\",\"message_type\":\"text\",\"body\":\"test\",\"sent_at\":\"2026-10-07T10:00:00Z\"}]'::jsonb);"
run_race "$inbound" "$inbound" success
[[ "$(psql_test -Atc 'select count(*) from public.whatsapp_inbox')" == 1 ]]
echo 'PASS: concurrent identical Meta webhook deliveries'

# Public requests do not reserve time; competing owner approvals must still serialize.
psql_test -q <<'SQL'
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select public.save_booking_page(org,loc,true,0) page from public.race_fixture \gset
select public.submit_booking_request('30000000-0000-4000-8000-000000000001',:'page','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000004',(now() at time zone 'Europe/Istanbul')::date+1,600,'First request','+905551110001',50000,30);
select public.submit_booking_request('30000000-0000-4000-8000-000000000002',:'page','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000004',(now() at time zone 'Europe/Istanbul')::date+1,600,'Second request','+905551110002',50000,30);
SQL
review_request() {
 printf "select public.review_booking_request('%s',org,true,true) from public.race_fixture;" "$1"
}
run_race "$(review_request '30000000-0000-4000-8000-000000000001')" "$(review_request '30000000-0000-4000-8000-000000000002')" 23P01
run_race "$(review_request '30000000-0000-4000-8000-000000000001')" "$(review_request '30000000-0000-4000-8000-000000000001')" success
[[ "$(psql_test -Atc "select count(*) from public.appointments where source='online'")" == 1 ]]
[[ "$(psql_test -Atc "select count(*) from public.customers where phone='+905551110002'")" == 0 ]]
echo 'PASS: competing public-request approvals and exact approval retry'

# One confirmed WhatsApp message creates one request and one notification under retries.
psql_test -q <<'SQL'
insert into public.whatsapp_inbox(id,organization_id,channel_id,message_id,sender,message_type,body,sent_at)
select '40000000-0000-4000-8000-000000000001',organization_id,id,'wamid.booking.race','905551118888','text','Onaylıyorum',now() from public.whatsapp_channels;
SQL
wa_request="reset role;set local role service_role;select public.submit_whatsapp_booking_request('40000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000004',(now() at time zone 'Europe/Istanbul')::date+1,660,'WhatsApp test',50000,30,true);"
run_race "$wa_request" "$wa_request" success
[[ "$(psql_test -Atc "select count(*) from public.booking_requests where source='whatsapp'")" == 1 ]]
[[ "$(psql_test -Atc 'select count(*) from public.whatsapp_outbox')" == 1 ]]
# The first worker holds its row lock while the second must skip the claimed item.
claim_first='reset role;set local role service_role;select public.claim_whatsapp_booking_notification();'
claim_second='reset role;set local role service_role;do $$begin if public.claim_whatsapp_booking_notification() is not null then raise exception '\''duplicate_claim'\''; end if;end$$;'
run_race "$claim_first" "$claim_second" success
[[ "$(psql_test -Atc "select count(*) from public.whatsapp_outbox where state='sending'")" == 1 ]]
echo 'PASS: WhatsApp request retry and exclusive outbox claim'

# Conversation opt-in ignores historical inbox entries; concurrent workers cannot
# advance the same incoming message twice or duplicate its durable reply.
psql_test -q <<'SQL'
select public.configure_whatsapp_automation(id,true) from public.whatsapp_channels;
insert into public.whatsapp_inbox(id,organization_id,channel_id,message_id,sender,message_type,body,sent_at)
select '50000000-0000-4000-8000-000000000001',organization_id,id,'wamid.conversation.race','905551117777','text','randevu',now() from public.whatsapp_channels;
SQL
conversation_claim='reset role;set local role service_role;select public.claim_whatsapp_conversation_message();'
conversation_second='reset role;set local role service_role;do $$begin if public.claim_whatsapp_conversation_message() is not null then raise exception '\''duplicate_conversation_claim'\'';end if;end$$;'
run_race "$conversation_claim" "$conversation_second" success
conversation_token=$(psql_test -Atc "select processing_token from public.whatsapp_inbox where id='50000000-0000-4000-8000-000000000001'")
conversation_commit="reset role;set local role service_role;select public.commit_whatsapp_conversation_message('50000000-0000-4000-8000-000000000001','$conversation_token','{}'::jsonb,'Test reply',false);"
run_race "$conversation_commit" "$conversation_commit" success
[[ "$(psql_test -Atc 'select count(*) from public.whatsapp_conversation_outbox')" == 1 ]]
echo 'PASS: conversation claim and exact commit retry'
