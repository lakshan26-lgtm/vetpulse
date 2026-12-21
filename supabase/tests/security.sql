-- Run against the disposable local seed only. Roll back even successful mutations.
begin;
create function pg_temp.check_ok(result boolean, label text) returns void language plpgsql as $$
begin
  if result is not true then raise exception 'FAIL %', label; end if;
  raise notice 'PASS %', label;
end $$;
create function pg_temp.denied(stmt text, label text) returns void language plpgsql as $$
declare n bigint;
begin
  begin
    execute stmt;
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FAIL % allowed % rows',label,n; end if;
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS %',label;
end $$;

select pg_temp.check_ok((select count(*)=9 and bool_and(relrowsecurity) from pg_class
 where relnamespace='public'::regnamespace and relkind='r'),'nine tables protected');
select pg_temp.check_ok((select not public from storage.buckets where id='payment-evidence'),'private bucket');

-- Composite foreign key must reject even a trusted writer using a foreign subscription.
do $$
begin
  insert into public.payments(clinic_id,subscription_id,submitted_by)
    select '10000000-0000-4000-8000-000000000001',id,'00000000-0000-4000-8000-000000000002'
    from public.subscriptions where clinic_id='10000000-0000-4000-8000-000000000002';
  raise exception 'FAIL mixed tenant reference';
exception when foreign_key_violation then raise notice 'PASS mixed tenant reference';
end $$;

select pg_temp.check_ok(not exists (
  select from pg_class where relnamespace='public'::regnamespace and relkind='r'
    and (has_table_privilege('anon',oid,'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')
      or has_table_privilege('authenticated',oid,'DELETE, TRUNCATE'))
),'no accidental broad grants');
insert into auth.sessions(id,user_id) select id,id from public.profiles
  where id between '00000000-0000-4000-8000-000000000001' and '00000000-0000-4000-8000-000000000007';
create function pg_temp.as_user(subject uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub',subject::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',subject,'session_id',subject,
    'user_metadata',jsonb_build_object('role','SUPER_ADMIN'))::text,true);
end $$;
set local role anon;
select pg_temp.denied('select * from public.my_access()','anonymous access snapshot');
select pg_temp.denied('select public.onboard_clinic(''fake'',null,now(),now())','anonymous onboarding');
select pg_temp.denied('select * from public.clinics','anonymous');
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');

select pg_temp.check_ok((select count(*)=1 and bool_and(staff_role='CLINIC_ADMIN' and entitlement='trial' and not super_admin) from public.my_access()),'trusted membership and active trial');
select pg_temp.denied('update public.profiles set is_owner=true','cannot assign owner flag');
select pg_temp.check_ok(not vetpulse_private.is_super(),'ignore untrusted role claims');
select pg_temp.check_ok((select count(*)=1 and min(name)='Willow Test Hospital' from public.clinics),'own clinic only');
select pg_temp.check_ok((select count(*)=1 from public.profiles),'profile isolation');
select pg_temp.check_ok((select count(*)=1 from public.subscriptions),'billing isolation');
select pg_temp.denied('update public.clinic_members set role=''VET''','membership mutation');
select pg_temp.denied('insert into public.platform_admins(user_id) values(auth.uid())','self promotion');
select pg_temp.denied('update public.clinics set trial_end=now()+interval ''1 year''','trial extension');
select pg_temp.denied('update public.subscriptions set status=''active''','self activation');
select pg_temp.denied('select public.onboard_clinic(''fake'',auth.uid(),now(),now()+interval ''1 day'')','non-platform onboarding');
select pg_temp.denied('update public.clinic_settings set display_name=''foreign'' where clinic_id=''10000000-0000-4000-8000-000000000002''','cross-clinic update');
with changed as (update public.clinic_settings set display_name='updated' returning *)
select pg_temp.check_ok((select count(*)=1 from changed),'active admin write');
select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
select pg_temp.check_ok((select count(*)=1 from public.clinic_settings),'vet settings read');
select pg_temp.denied('update public.clinic_settings set display_name=''test''','vet write');
select pg_temp.denied('select * from public.subscriptions','vet billing read');
select pg_temp.denied('update public.clinic_members set role=''CLINIC_ADMIN''','vet escalation');
select pg_temp.as_user('00000000-0000-4000-8000-000000000004');
select pg_temp.check_ok((select count(*)=1 from public.clinics),'receptionist scope');
select pg_temp.denied('update public.clinic_settings set display_name=''test''','receptionist write');

select pg_temp.as_user('00000000-0000-4000-8000-000000000005');
select pg_temp.check_ok((select entitlement='read_only' from public.my_access()),'expired snapshot');
select pg_temp.check_ok((select count(*)=1 from public.clinic_settings),'expired reads');
select pg_temp.denied('update public.clinic_settings set display_name=''test''','expired writes');
select pg_temp.denied('insert into public.payments(clinic_id,subscription_id,status) select clinic_id,id,''verified'' from public.subscriptions','forged verification');
insert into public.payments(clinic_id,subscription_id) select clinic_id,id from public.subscriptions;
select pg_temp.check_ok((select count(*)=1 and bool_and(status='pending' and submitted_by=auth.uid()) from public.payments),'expired pending submission');
insert into storage.objects(bucket_id,name,owner_id)
select 'payment-evidence',clinic_id::text||'/'||id::text,auth.uid()::text from public.payments;
select pg_temp.check_ok((select count(*)=1 from storage.objects where bucket_id='payment-evidence'),'expired evidence upload and read');
select pg_temp.denied('insert into storage.objects(bucket_id,name,owner_id) values(''payment-evidence'',''arbitrary'',auth.uid()::text)','unbound evidence');
select pg_temp.denied('update storage.objects set name=''replacement'' where bucket_id=''payment-evidence''','immutable evidence');
select pg_temp.denied('insert into storage.objects(bucket_id,name,owner_id) select ''payment-evidence'',clinic_id::text||''/''||id::text,''00000000-0000-4000-8000-000000000002'' from public.payments','forged evidence owner');
select pg_temp.denied('update public.payments set status=''verified''','self review');
select pg_temp.denied('update public.clinic_settings set display_name=''test''','pending evidence cannot unlock writes');
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
select pg_temp.denied('select * from storage.objects where bucket_id=''payment-evidence''','foreign evidence');
select pg_temp.denied('select * from public.payments','foreign payment');
select pg_temp.as_user('00000000-0000-4000-8000-000000000006');
select pg_temp.denied('select * from storage.objects where bucket_id=''payment-evidence''','same-clinic vet evidence');
select pg_temp.denied('insert into public.payments(clinic_id,subscription_id) values(''10000000-0000-4000-8000-000000000002'',gen_random_uuid())','vet payment submission');
reset role;
update public.subscriptions set status='active',starts_at=now()-interval '1 day'
 where clinic_id='10000000-0000-4000-8000-000000000002';
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-000000000005');
select pg_temp.check_ok((select entitlement='subscription' from public.my_access()),'active term snapshot');
with changed as (update public.clinic_settings set display_name='renewed' returning *)
select pg_temp.check_ok((select count(*)=1 from changed),'active subscription restores write');
reset role;
update public.subscriptions set ends_at=now() where clinic_id='10000000-0000-4000-8000-000000000002';
set local role authenticated;
select pg_temp.denied('update public.clinic_settings set display_name=''test''','lapsed term');
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select pg_temp.check_ok((select count(*)=2 from public.clinics),'platform directory');
select pg_temp.denied('select * from public.clinic_settings','no inherited hospital access');
select pg_temp.denied('update public.audit_logs set action=''DELETE''','audit update');
select pg_temp.denied('delete from public.audit_logs','audit deletion');
select pg_temp.denied('insert into public.audit_logs default values','audit forgery');
select pg_temp.denied('insert into public.clinic_members(clinic_id,user_id,role) select id,auth.uid(),''CLINIC_ADMIN'' from public.clinics','platform self assignment to existing clinic');
with changed as (update public.clinics set name='Renamed' where name='Willow Test Hospital' returning *)
select pg_temp.check_ok((select count(*)=1 from changed),'platform tenant management');
select public.onboard_clinic('Test onboard','00000000-0000-4000-8000-000000000003',now(),now()+interval '2 days');
reset role;
select pg_temp.check_ok(exists(select from public.clinic_members m join public.clinics c on c.id=m.clinic_id
 where c.name='Test onboard' and m.role='CLINIC_ADMIN' and m.user_id='00000000-0000-4000-8000-000000000003'),'first administrator');
select pg_temp.check_ok(exists(select from public.audit_logs where actor_id=auth.uid() and target_table='clinics' and action='INSERT'),'onboarding audit actor');
update public.clinic_members set active=false where user_id='00000000-0000-4000-8000-000000000002';
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
select pg_temp.denied('select * from public.clinics','revoked membership');
reset role;
update public.profiles set enabled=false where id='00000000-0000-4000-8000-000000000001';
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select pg_temp.check_ok((select account_state='disabled' and not super_admin and clinic_id is null from public.my_access()),'disabled platform account');
select pg_temp.denied('select * from public.clinics','disabled platform reads');
select pg_temp.denied('select public.onboard_clinic(''blocked'',auth.uid(),now(),now()+interval ''1 day'')','disabled platform RPC');
reset role;
update public.profiles set enabled=true where id=auth.uid();
update public.platform_admins set active=false;
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select pg_temp.denied('select public.onboard_clinic(''blocked'',auth.uid(),now(),now()+interval ''1 day'')','revoked platform grant');
reset role;
update public.profiles set is_owner=true where id=auth.uid();
set local role authenticated;
select pg_temp.check_ok((select owner_reserved and not super_admin and staff_role is null from public.my_access()),'reserved owner');
select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
select pg_temp.check_ok((select count(*)=2 from public.my_access()),'multiple active memberships');
reset role;
update auth.users set banned_until=now()+interval '1 hour' where id=auth.uid();
set local role authenticated;
select pg_temp.denied('select * from public.clinic_settings','banned user settings');
select pg_temp.check_ok((select account_state='disabled' and staff_role is null from public.my_access()),'banned user snapshot');
reset role;
update auth.users set banned_until=null where id=auth.uid();
update auth.sessions set not_after=now()-interval '1 hour' where user_id=auth.uid();
set local role authenticated;
select pg_temp.denied('select * from public.clinics','expired session denies tenant reads');
reset role;
delete from auth.sessions where user_id=auth.uid();
set local role authenticated;
select pg_temp.check_ok((select account_state='expired' from public.my_access()),'revoked session');
select pg_temp.denied('select * from public.clinics','stale JWT denied by RLS');
reset role;
insert into auth.users(id,invited_at,raw_user_meta_data) values ('00000000-0000-4000-8000-000000000099',now(),'{"role":"SUPER_ADMIN"}');
select pg_temp.check_ok(exists(select from public.profiles where id='00000000-0000-4000-8000-000000000099' and not is_owner)
  and not exists(select from public.platform_admins where user_id='00000000-0000-4000-8000-000000000099')
  and not exists(select from public.clinic_members where user_id='00000000-0000-4000-8000-000000000099'),'invitation creates identity without grants');
rollback;
