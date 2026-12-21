create schema vetpulse_private;
revoke all on schema vetpulse_private from public;
grant usage on schema vetpulse_private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id),
  display_name text not null check (btrim(display_name) <> '')
);
create table public.platform_admins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles,
  active boolean not null default true
);
create table public.clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  trial_start timestamptz not null,
  trial_end timestamptz not null,
  check (isfinite(trial_start) and isfinite(trial_end) and trial_start < trial_end)
);
create table public.clinic_members (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics,
  user_id uuid not null references public.profiles,
  role text not null check (role in ('CLINIC_ADMIN','VET','RECEPTIONIST')),
  active boolean not null default true,
  unique (clinic_id,user_id)
);
create index members_by_user on public.clinic_members(user_id,clinic_id);
create table public.clinic_settings (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null unique references public.clinics,
  display_name text not null check (btrim(display_name) <> '')
);
create table public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (btrim(name) <> ''),
  term text not null check (term in ('monthly','yearly'))
);
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics,
  plan_id uuid not null references public.subscription_plans,
  status text not null default 'pending' check (status in ('pending','active','cancelled')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  check (isfinite(starts_at) and isfinite(ends_at) and starts_at < ends_at),
  unique (clinic_id,id)
);
create index subscriptions_by_plan on public.subscriptions(plan_id);
create index active_terms on public.subscriptions(clinic_id,ends_at,starts_at) where status='active';

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics,
  subscription_id uuid not null,
  submitted_by uuid not null default auth.uid(),
  status text not null default 'pending' check (status in ('pending','verified','rejected')),
  reviewed_by uuid references public.profiles,
  reviewed_at timestamptz,
  foreign key (clinic_id,subscription_id) references public.subscriptions(clinic_id,id),
  foreign key (clinic_id,submitted_by) references public.clinic_members(clinic_id,user_id),
  check ((status='pending' and reviewed_by is null and reviewed_at is null)
    or (status<>'pending' and reviewed_by is not null and reviewed_at is not null and reviewed_by<>submitted_by))
);
create index payments_by_subscription on public.payments(clinic_id,subscription_id);
create index payments_by_submitter on public.payments(clinic_id,submitted_by);
create index payments_by_reviewer on public.payments(reviewed_by);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid references public.clinics,
  actor_id uuid references auth.users,
  action text not null check (action in ('INSERT','UPDATE','DELETE')),
  target_table text not null,
  target_id uuid not null
);

create function vetpulse_private.touch() returns trigger language plpgsql
set search_path = '' as $$
begin
  if new.id <> old.id or to_jsonb(new)->>'clinic_id' is distinct from to_jsonb(old)->>'clinic_id' then
    raise exception 'Immutable identity' using errcode='23514';
  end if;
  new.created_at := old.created_at;
  new.updated_at := clock_timestamp();
  return new;
end $$;

create function vetpulse_private.audit_change() returns trigger language plpgsql security definer
set search_path = '' as $$
declare
  item jsonb := case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  insert into public.audit_logs(clinic_id,actor_id,action,target_table,target_id)
  values (case when tg_table_name='clinics' then (item->>'id')::uuid else (item->>'clinic_id')::uuid end,
          auth.uid(),tg_op,tg_table_name,(item->>'id')::uuid);
  return null;
end $$;

do $$
declare
  t text;
begin
  foreach t in array array['profiles','platform_admins','clinics','clinic_members','clinic_settings',
    'subscription_plans','subscriptions','payments','audit_logs'] loop
    execute format('alter table public.%I add created_at timestamptz not null default clock_timestamp(),
      add updated_at timestamptz not null default clock_timestamp()',t);
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
    execute format('grant select on public.%I to authenticated',t);
    if t <> 'audit_logs' then
      execute format('create trigger set_time before update on public.%I for each row execute function vetpulse_private.touch()',t);
      execute format('create trigger audit after insert or update or delete on public.%I for each row execute function vetpulse_private.audit_change()',t);
    end if;
  end loop;
end $$;
create index audit_by_clinic on public.audit_logs(clinic_id,created_at desc);
create index audit_by_actor on public.audit_logs(actor_id,created_at desc);
revoke execute on all functions in schema vetpulse_private from public,anon,authenticated,service_role;
