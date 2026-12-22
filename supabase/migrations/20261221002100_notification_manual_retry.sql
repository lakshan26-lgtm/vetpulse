alter table public.notification_queue add manual_retried boolean not null default false;
update public.notification_queue q set manual_retried=true where exists (
 select from public.notification_logs l where l.clinic_id=q.clinic_id and l.queue_id=q.id and l.event='RETRY');
grant select(manual_retried) on public.notification_queue to authenticated;
create or replace function public.manage_notification(tenant uuid,operation text,job uuid default null,channel text default 'EMAIL') returns uuid
language plpgsql security definer set search_path='' as $$
begin
 if vetpulse_private.member_role(tenant) is distinct from 'CLINIC_ADMIN' or not vetpulse_private.can_write(tenant) then raise insufficient_privilege;end if;
 if operation='test' then
  perform from public.clinics where id=tenant for update;
  if (select count(*) from public.notification_queue where clinic_id=tenant and mock_test and created_at>now()-interval '1 hour')>=10
  then raise exception 'test_rate_limit';end if;
  insert into public.notification_queue(clinic_id,rule,channel,scheduled_at,available_at,mock_test)
   values(tenant,'MOCK_TEST',channel,now(),now(),true) returning id into job;
 elsif operation='retry' then
  update public.notification_queue set status='PENDING',available_at=now(),updated_at=clock_timestamp(),
   max_attempts=attempts+1,manual_retried=true,failure_reason=null where clinic_id=tenant and id=job and status='FAILED' and not manual_retried;
  if not found then raise insufficient_privilege;end if;
 else raise insufficient_privilege;
 end if;
 insert into public.notification_logs(clinic_id,queue_id,actor,event) values(tenant,job,auth.uid(),upper(operation));
 return job;
end $$;
