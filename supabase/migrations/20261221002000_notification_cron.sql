create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create or replace function vetpulse_private.run_notification_worker() returns void
language plpgsql security definer set search_path='' as $$
declare endpoint text; secret text;
begin
 select decrypted_secret into endpoint from vault.decrypted_secrets where name='notification_worker_url';
 select decrypted_secret into secret from vault.decrypted_secrets where name='notification_worker_secret';
 if endpoint ~ '^https://[^/]+/functions/v1/notifications$' and nullif(secret,'') is not null then
  perform net.http_post(url=>endpoint,headers=>jsonb_build_object('Authorization','Bearer '||secret,'Content-Type','application/json'),
   body=>'{}'::jsonb,timeout_milliseconds=>30000);
 end if;
end $$;
revoke all on function vetpulse_private.run_notification_worker() from public,anon,authenticated,service_role;
select cron.schedule('vetpulse-notifications','*/5 * * * *','select vetpulse_private.run_notification_worker()');
select cron.schedule('vetpulse-notification-retention','23 3 * * *','select public.prune_notification_logs()');
