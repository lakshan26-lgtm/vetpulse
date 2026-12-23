-- Installation only. No grant is issued by applying this migration.
create table vetpulse_private.initial_admin_log (
 singleton boolean primary key default true check(singleton),
 grant_id uuid not null unique references public.platform_admins(id),
 account_id uuid not null references public.profiles(id),
 db_operator name not null default session_user,
 approval_ref text not null check(approval_ref ~ '^[A-Za-z0-9_-]{3,80}$'),
 provisioned_at timestamptz not null default clock_timestamp()
);
alter table vetpulse_private.initial_admin_log enable row level security;
revoke all on vetpulse_private.initial_admin_log from public,anon,authenticated,service_role;

-- SECURITY INVOKER requires a trusted database operator with existing table rights.
create function vetpulse_private.bootstrap_super_admin(account uuid, approval text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare granted uuid;
begin
 lock table public.platform_admins in share row exclusive mode;
 if exists(select from public.platform_admins) or exists(select from vetpulse_private.initial_admin_log)
 then raise exception 'bootstrap already closed'; end if;
 perform 1 from auth.users u join public.profiles p on p.id=u.id
 where u.id=account and u.invited_at is not null and u.email_confirmed_at is not null
 and u.last_sign_in_at is not null and u.deleted_at is null and p.enabled and not p.is_owner
 and (u.banned_until is null or u.banned_until<=statement_timestamp())
 and not exists(select from public.clinic_members where user_id=u.id)
 and exists(select from auth.mfa_factors f where f.user_id=u.id and f.status='verified' and f.factor_type='totp')
 for update of p,u;
 if not found then raise insufficient_privilege;end if;
 insert into public.platform_admins(user_id) values(account) returning id into granted;
 insert into vetpulse_private.initial_admin_log(grant_id,account_id,approval_ref)
 values(granted,account,approval);
 return granted;
end $$;
revoke all on function vetpulse_private.bootstrap_super_admin(uuid,text) from public,anon,authenticated,service_role;
