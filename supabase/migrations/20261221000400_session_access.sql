-- Account controls are provisioned only by trusted administration.
alter table public.profiles
  add column enabled boolean not null default true,
  add column is_owner boolean not null default false;

create function vetpulse_private.session_valid() returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select from auth.sessions s
    where s.user_id=auth.uid() and s.id=(auth.jwt()->>'session_id')::uuid
      and (s.not_after is null or s.not_after>statement_timestamp())
  )
$$;

create function vetpulse_private.enabled() returns boolean
language sql stable security definer set search_path='' as $$
  select vetpulse_private.session_valid() and exists (
    select from public.profiles p join auth.users u on u.id=p.id
    where p.id=auth.uid() and p.enabled and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=statement_timestamp())
  )
$$;
revoke all on function vetpulse_private.session_valid(), vetpulse_private.enabled()
  from public, anon, authenticated, service_role;
grant execute on function vetpulse_private.enabled() to authenticated;

-- Definer operations bypass table policies, so enforce the same gate in both helpers.
create or replace function vetpulse_private.is_super() returns boolean
language sql stable security definer set search_path='' as $$
  select vetpulse_private.enabled() and exists (
    select from public.platform_admins where user_id=auth.uid() and active)
$$;
create or replace function vetpulse_private.member_role(tenant uuid) returns text
language sql stable security definer set search_path='' as $$
  select role from public.clinic_members
  where clinic_id=tenant and user_id=auth.uid() and active and vetpulse_private.enabled()
$$;

do $$
declare t text;
begin
  foreach t in array array['profiles','platform_admins','clinics','clinic_members','clinic_settings',
    'subscription_plans','subscriptions','payments','audit_logs'] loop
    execute format('create policy require_live_account on public.%I as restrictive for all to authenticated
      using ((select vetpulse_private.enabled())) with check ((select vetpulse_private.enabled()))',t);
  end loop;
end $$;

-- No client-provided identity or clinic. The only non-member result is a status row.
create function public.my_access()
returns table(account_state text, display_name text, super_admin boolean, owner_reserved boolean,
  clinic_id uuid, hospital text, staff_role text, entitlement text, expires_at timestamptz)
language sql stable security definer set search_path='' as $$
  with identity_state as (
    select case when not vetpulse_private.session_valid() then 'expired'
      when not vetpulse_private.enabled() then 'disabled' else 'enabled' end as state
  )
  select i.state, p.display_name, vetpulse_private.is_super(), coalesce(p.is_owner,false),
    c.id,c.name,m.role,
    case when c.id is null then null when paid.until_at is not null then 'subscription'
      when c.trial_start<=statement_timestamp() and statement_timestamp()<c.trial_end then 'trial'
      else 'read_only' end,
    coalesce(paid.until_at,c.trial_end)
  from identity_state i
  left join public.profiles p on i.state='enabled' and p.id=auth.uid()
  left join public.clinic_members m on m.user_id=p.id and m.active
  left join public.clinics c on c.id=m.clinic_id
  left join lateral (
    select max(s.ends_at) as until_at from public.subscriptions s
    where s.clinic_id=c.id and s.status='active'
      and s.starts_at<=statement_timestamp() and s.ends_at>statement_timestamp()
  ) paid on true
  order by c.name,c.id
$$;
revoke all on function public.my_access() from public,anon,service_role;
grant execute on function public.my_access() to authenticated;
