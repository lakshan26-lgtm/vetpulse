-- Logo files are provisioned by trusted operators. No client writes.
insert into storage.buckets(id,name,public,allowed_mime_types,file_size_limit)
values ('hospital-logos','hospital-logos',false,array['image/png'],2097152);

create policy member_logo on storage.objects for select to authenticated using (
 bucket_id='hospital-logos' and exists (
   select from public.clinic_members m
   where storage.objects.name=m.clinic_id::text||'/logo.png'
   and vetpulse_private.member_role(m.clinic_id) in ('CLINIC_ADMIN','VET')
 ));

create function public.clinic_dashboard(tenant uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare staff text := vetpulse_private.member_role(tenant);
begin
 if staff is null or staff not in ('CLINIC_ADMIN','VET') then raise insufficient_privilege; end if;
 return jsonb_build_object(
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
