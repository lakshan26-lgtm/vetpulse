-- The original constructor remains available only inside trusted database code.
revoke execute on function public.onboard_clinic(text,uuid,timestamptz,timestamptz) from authenticated;

create table vetpulse_private.onboarding_requests (
  actor uuid not null references public.profiles,
  request_id uuid not null,
  tenant uuid not null unique references public.clinics,
  administrator uuid not null references public.profiles,
  hospital_name text not null,
  trial_days integer not null,
  primary key (actor,request_id)
);
alter table vetpulse_private.onboarding_requests enable row level security;
revoke all on vetpulse_private.onboarding_requests from public,anon,authenticated,service_role;

create function public.platform_onboard(hospital_name text, admin_email text, trial_days integer, request_id uuid)
returns uuid language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
  administrator uuid;
  prior vetpulse_private.onboarding_requests;
  tenant uuid;
  starts timestamptz;
begin
  if not vetpulse_private.is_super() or auth.jwt()->>'aal' is distinct from 'aal2' then
    raise insufficient_privilege;
  end if;
  if request_id is null or coalesce(length(btrim(hospital_name)),0) not between 1 and 150
     or trial_days is null or trial_days not between 1 and 3650 then
    raise invalid_parameter_value;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(request_id::text,19));
  begin
    select u.id into strict administrator from auth.users u join public.profiles p on p.id=u.id
    where lower(u.email)=lower(btrim(admin_email)) and u.invited_at is not null
      and u.email_confirmed_at is not null and u.last_sign_in_at is not null
      and u.deleted_at is null and (u.banned_until is null or u.banned_until<=statement_timestamp())
      and p.enabled and not p.is_owner and u.id<>auth.uid()
      and not exists(select from public.platform_admins a where a.user_id=u.id and a.active)
    for update of u,p;
  exception when no_data_found or too_many_rows then
    raise exception 'Administrator unavailable' using errcode='P0002';
  end;
  select * into prior from vetpulse_private.onboarding_requests r
    where r.actor=auth.uid() and r.request_id=platform_onboard.request_id;
  if found then
    if prior.administrator<>administrator or prior.hospital_name<>btrim(hospital_name)
       or prior.trial_days<>trial_days then raise invalid_parameter_value; end if;
    return prior.tenant;
  end if;
  starts:=clock_timestamp();
  tenant:=public.onboard_clinic(btrim(hospital_name),administrator,starts,starts+make_interval(days=>trial_days));
  insert into vetpulse_private.onboarding_requests values
    (auth.uid(),request_id,tenant,administrator,btrim(hospital_name),trial_days);
  return tenant;
end $$;
revoke all on function public.platform_onboard(text,text,integer,uuid) from public,anon,service_role;
grant execute on function public.platform_onboard(text,text,integer,uuid) to authenticated;

-- Authorize and audit each email request using the caller's own signed JWT.
create table vetpulse_private.administrator_invite_requests (
 id uuid primary key default gen_random_uuid(),
 actor uuid not null references public.profiles,
 email text not null,
 created_at timestamptz not null default now()
);
alter table vetpulse_private.administrator_invite_requests enable row level security;
revoke all on vetpulse_private.administrator_invite_requests from public,anon,authenticated,service_role;
create trigger audit after insert on vetpulse_private.administrator_invite_requests
 for each row execute function vetpulse_private.audit_change();

create function public.request_administrator_invite(recipient text) returns text
language plpgsql security definer set search_path='' as $$
declare address text := lower(btrim(recipient));
begin
 if vetpulse_private.is_super() is not true or auth.jwt()->>'aal' is distinct from 'aal2' then
   raise insufficient_privilege;
 end if;
 if address is null or length(address)>254 or address !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
   raise invalid_parameter_value;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(address,21));
 if exists(select from vetpulse_private.administrator_invite_requests r
    where r.email=address and r.created_at>now()-interval '60 seconds') then
   raise exception 'Retry later' using errcode='P0001';
 end if;
 insert into vetpulse_private.administrator_invite_requests(actor,email) values(auth.uid(),address);
 return address;
end $$;
revoke all on function public.request_administrator_invite(text) from public,anon,service_role;
grant execute on function public.request_administrator_invite(text) to authenticated;
