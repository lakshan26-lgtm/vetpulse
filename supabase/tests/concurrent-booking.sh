#!/usr/bin/env bash
# Local CLI stack only. Clone schema without data and seed an isolated temporary database.
set -euo pipefail
db=vp_race_$RANDOM$$
container=supabase_db_vetpulse
docker exec "$container" createdb -U postgres -T template0 "$db"
trap 'docker exec "$container" dropdb -U postgres "$db"' EXIT
run_sql(){ docker exec -i "$container" psql -v ON_ERROR_STOP=1 -XqAt -U postgres -d "$db"; }
echo "alter schema public rename to unused_public; create schema extensions;create extension btree_gist schema extensions;create extension pgcrypto schema extensions;create extension \"uuid-ossp\" schema extensions;"|run_sql
docker exec "$container" pg_dump -U postgres -d postgres --schema-only --no-owner -n auth -n storage -n vetpulse_private -n public | sed '/^ALTER DEFAULT PRIVILEGES/d' |run_sql
cat supabase/local/seed.sql |run_sql
run_sql <<'SQL'
insert into auth.sessions(id,user_id) select id,id from public.profiles;
update auth.sessions set aal='aal2' where user_id='00000000-0000-4000-8000-000000000001';
insert into public.pet_owners(clinic_id,first_name,last_name) select id,'Test','Owner' from public.clinics where name like 'Willow%';
begin;
insert into public.pets(clinic_id,name,species,primary_owner_id)select clinic_id,'Test','Dog',id from public.pet_owners;
insert into public.pet_owner_links(clinic_id,pet_id,owner_id) select clinic_id,id,primary_owner_id from public.pets;
commit;
insert into public.veterinarian_schedules(clinic_id,vet_id,weekday,opens,closes)
 select clinic_id,v,1,'08:00','17:00' from public.pets cross join unnest(array[null::uuid,'00000000-0000-4000-8000-000000000003']) v;
SQL
book(){
run_sql <<SQL
begin;
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000000002","session_id":"00000000-0000-4000-8000-000000000002"}';
select public.book_appointment(p.clinic_id,jsonb_build_object('pet_id',p.id,'owner_id',p.primary_owner_id,'type_id',t.id,
 'vet_id','00000000-0000-4000-8000-000000000003','local_start','2030-01-07T09:00','reason','Test','priority','Routine'))
 from public.pets p join public.appointment_types t using(clinic_id) where t.name='Surgery';
select pg_sleep($1);
commit;
SQL
}
book 2 & pid=$!
sleep 0.5
if result=$(book 0 2>&1);then echo 'Both requests succeeded';exit 1;fi
wait "$pid"
echo "$result"|grep 'violates exclusion constraint'
test "$(echo 'select count(*) from public.appointments'|run_sql)" = 1
echo 'PASS concurrent booking'

# Reuse only this disposable clone and its synthetic sessions. Hold the first
# approval open while a second reviewer request waits on the same payment.
payment=$(run_sql <<'SQL'
update public.subscription_plans set price=10,currency='EUR',instructions='test',available=true where term='monthly';
set request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000000002","session_id":"00000000-0000-4000-8000-000000000002"}';
select public.start_payment('10000000-0000-4000-8000-000000000001',id,updated_at)
 from public.subscription_plans where term='monthly';
SQL
)
[[ $payment =~ ^[a-f0-9-]{36}$ ]]
run_sql <<SQL
-- The schema-only dump omits bucket rows created by the evidence migration.
insert into storage.buckets(id,name,public) values ('payment-evidence','payment-evidence',false);
insert into storage.objects(bucket_id,name,owner_id)
 select 'payment-evidence',clinic_id::text||'/'||id::text,submitted_by::text
 from public.payments where id='$payment';
SQL
approve(){
run_sql <<SQL
begin;
set local role service_role;
select public.review_payment('$payment','00000000-0000-4000-8000-000000000001',
 '00000000-0000-4000-8000-000000000001',true,null);
select pg_sleep($1);
commit;
SQL
}
approve 3 & reviewer=$!
sleep 0.5
if second=$(approve 0 2>&1); then echo 'Both approvals succeeded'; exit 1; fi
wait "$reviewer"
echo "$second" | grep -i 'insufficient_privilege\|insufficient privilege'
test "$(echo "select count(*) from public.subscriptions where status='active'" | run_sql)" = 1
echo 'PASS concurrent manual payment approval'
