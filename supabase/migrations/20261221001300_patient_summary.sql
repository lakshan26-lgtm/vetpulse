create or replace function public.clinic_dashboard(tenant uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare staff text := vetpulse_private.member_role(tenant);
begin
 if staff is null or staff not in ('CLINIC_ADMIN','VET') then raise insufficient_privilege; end if;
 return jsonb_build_object(
  'patients',(select count(*) from public.pets where clinic_id=tenant and not archived),
  'owners',(select count(*) from public.pet_owners where clinic_id=tenant and not archived),
  'recent_patients',array(select jsonb_build_object('id',id,'name',name,'species',species)
    from public.pets where clinic_id=tenant and not archived order by created_at desc,id limit 5),
  'distribution',array(select jsonb_build_object('species',species,'total',count(*))
    from public.pets where clinic_id=tenant and not archived group by species order by count(*) desc,species),
  'has_logo',exists(select from storage.objects where bucket_id='hospital-logos' and name=tenant::text||'/logo.png'),
  'vets',(select count(*) from public.clinic_members m
    join public.profiles p on p.id=m.user_id join auth.users u on u.id=p.id
    where m.clinic_id=tenant and m.active and m.role='VET' and p.enabled and u.deleted_at is null
    and (u.banned_until is null or u.banned_until<=statement_timestamp())),
  'trial_days',(select case when trial_start<=statement_timestamp() then
    greatest(0,ceil(extract(epoch from trial_end-statement_timestamp())/86400)) else 0 end
    from public.clinics where id=tenant),
  'activity',case when staff='CLINIC_ADMIN' then array(
    select jsonb_build_object('topic',target_table,'action',action,'at',created_at)
    from public.audit_logs where clinic_id=tenant and action in ('INSERT','UPDATE','DELETE')
    and target_table in ('clinics','clinic_settings','subscriptions','payments')
    order by created_at desc,id desc limit 5) end);
end $$;
revoke all on function public.clinic_dashboard(uuid) from public,anon,service_role;
grant execute on function public.clinic_dashboard(uuid) to authenticated;
