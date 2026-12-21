-- Only the current authenticated identity can be checked. No role claims are trusted.
create function vetpulse_private.is_super() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select from public.platform_admins where user_id=auth.uid() and active)
$$;
create function vetpulse_private.member_role(tenant uuid) returns text
language sql stable security definer set search_path = '' as $$
  select role from public.clinic_members where clinic_id=tenant and user_id=auth.uid() and active
$$;
create function vetpulse_private.can_write(tenant uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select vetpulse_private.member_role(tenant) is not null and (
    exists(select from public.clinics where id=tenant
      and trial_start <= statement_timestamp() and statement_timestamp() < trial_end)
    or exists(select from public.subscriptions where clinic_id=tenant and status='active'
      and starts_at <= statement_timestamp() and statement_timestamp() < ends_at))
$$;
revoke execute on all functions in schema vetpulse_private from public, anon, authenticated, service_role;
grant execute on function vetpulse_private.is_super(), vetpulse_private.member_role(uuid),
  vetpulse_private.can_write(uuid) to authenticated;

create policy self_profile on public.profiles for select to authenticated using (id=auth.uid());
create policy own_grant on public.platform_admins for select to authenticated using (user_id=auth.uid());
create policy tenant_directory on public.clinics for select to authenticated using (
  vetpulse_private.is_super() or vetpulse_private.member_role(id) is not null);
create policy own_membership on public.clinic_members for select to authenticated using (
  active and user_id=auth.uid());
create policy read_settings on public.clinic_settings for select to authenticated using (
  vetpulse_private.member_role(clinic_id) is not null);
create policy read_plans on public.subscription_plans for select to authenticated using (
  vetpulse_private.is_super() or exists(select from public.clinic_members where role='CLINIC_ADMIN'));
create policy read_terms on public.subscriptions for select to authenticated using (
  vetpulse_private.member_role(clinic_id)='CLINIC_ADMIN');
create policy read_payments on public.payments for select to authenticated using (
  vetpulse_private.member_role(clinic_id)='CLINIC_ADMIN');

grant update(name) on public.clinics to authenticated;
create policy platform_rename on public.clinics for update to authenticated
  using (vetpulse_private.is_super()) with check (vetpulse_private.is_super());

grant update(display_name) on public.clinic_settings to authenticated;
create policy change_settings on public.clinic_settings for update to authenticated
  using (vetpulse_private.member_role(clinic_id)='CLINIC_ADMIN' and vetpulse_private.can_write(clinic_id))
  with check (vetpulse_private.member_role(clinic_id)='CLINIC_ADMIN' and vetpulse_private.can_write(clinic_id));

-- Payment intake is the narrow exception to tenant read-only mode.
grant insert(clinic_id, subscription_id) on public.payments to authenticated;
create policy submit_payment on public.payments for insert to authenticated with check (
  submitted_by=auth.uid() and status='pending' and reviewed_at is null and reviewed_by is null
  and vetpulse_private.member_role(clinic_id)='CLINIC_ADMIN'
  and exists(select from public.subscriptions s where s.id=payments.subscription_id
    and s.clinic_id=payments.clinic_id and s.status='pending'));

-- Only a new tenant can receive a first administrator through this operation.
create function public.onboard_clinic(hospital_name text, first_admin uuid, starts_at timestamptz, ends_at timestamptz)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  tenant uuid;
begin
  if not vetpulse_private.is_super() then
    raise insufficient_privilege;
  end if;
  insert into public.clinics(name,trial_start,trial_end) values(hospital_name,starts_at,ends_at)
    returning id into tenant;
  insert into public.clinic_members(clinic_id,user_id,role) values(tenant,first_admin,'CLINIC_ADMIN');
  insert into public.clinic_settings(clinic_id,display_name) values(tenant,hospital_name);
  return tenant;
end $$;
revoke all on function public.onboard_clinic(text,uuid,timestamptz,timestamptz) from public,anon,service_role;
grant execute on function public.onboard_clinic(text,uuid,timestamptz,timestamptz) to authenticated;

-- Audit reads and review authority are unassigned. No API grants for mutation.
revoke select on public.audit_logs from authenticated;
