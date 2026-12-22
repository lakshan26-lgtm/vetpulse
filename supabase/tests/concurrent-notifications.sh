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
insert into public.notification_queue(clinic_id,rule,channel,scheduled_at,available_at,mock_test)
select id,'MOCK_TEST','EMAIL',now(),now(),true from public.clinics where name like 'Willow%';
SQL
ready_file=$(mktemp)
trap 'docker exec "$container" dropdb -U postgres "$db"; unlink "$ready_file"' EXIT
run_sql >"$ready_file" <<'SQL' &
begin;
set local role service_role;
select id from public.claim_notifications();
select pg_sleep(3);
commit;
SQL
worker=$!
for _ in {1..30}; do
  if test -s "$ready_file"; then break; fi
  sleep 0.1
done
test -s "$ready_file"
second=$(printf 'set role service_role; select count(*) from public.claim_notifications();\n' | run_sql)
wait "$worker"
test "$second" = 0
test "$(printf "select count(*) from public.notification_queue where status='PROCESSING';\n" | run_sql)" = 1
echo 'PASS concurrent notification claim'
