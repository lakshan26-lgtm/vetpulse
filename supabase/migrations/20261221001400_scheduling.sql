create extension if not exists btree_gist with schema extensions;
alter table public.clinic_settings add time_zone text not null default 'UTC';

create table public.appointment_types(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null references public.clinics,
 name text not null check(btrim(name)<>''),minutes integer not null check(minutes between 1 and 1439),
 colour text not null check(colour ~ '^#[0-9a-fA-F]{6}$'),unique(clinic_id,name),unique(clinic_id,id)
);
-- A null veterinarian denotes hospital hours. ISO Monday is 1.
create table public.veterinarian_schedules(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null references public.clinics,
 vet_id uuid, weekday integer not null check(weekday between 1 and 7),opens time not null, closes time not null,
 is_break boolean not null default false,check(opens<closes),
 foreign key(clinic_id,vet_id) references public.clinic_members(clinic_id,user_id),
 unique nulls not distinct(clinic_id,vet_id,weekday,opens,closes,is_break)
);
create table public.veterinarian_unavailability(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null references public.clinics,
 vet_id uuid not null,starts_at timestamptz not null,ends_at timestamptz not null,
 check(isfinite(starts_at) and isfinite(ends_at) and starts_at<ends_at),
 foreign key(clinic_id,vet_id) references public.clinic_members(clinic_id,user_id)
);
create index vet_leave on public.veterinarian_unavailability(clinic_id,vet_id,starts_at,ends_at);

create table public.appointments(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null references public.clinics,
 pet_id uuid not null,owner_id uuid not null,vet_id uuid not null,type_id uuid not null,
 starts_at timestamptz not null, ends_at timestamptz not null,
 check(isfinite(starts_at) and isfinite(ends_at) and starts_at<ends_at),
 reason text not null check(btrim(reason)<>''),priority text not null check(btrim(priority)<>''),
 notes text,walk_in boolean not null default false,
 status text not null check(status in ('SCHEDULED','CONFIRMED','CHECKED_IN','IN_PROGRESS','COMPLETED','CANCELLED','NO_SHOW')),
 cancellation_reason text,check(status<>'CANCELLED' or nullif(btrim(cancellation_reason),'') is not null),
 created_by uuid not null,unique(clinic_id,id),
 foreign key(clinic_id,created_by) references public.clinic_members(clinic_id,user_id),
 foreign key(clinic_id,vet_id) references public.clinic_members(clinic_id,user_id),
 foreign key(clinic_id,pet_id) references public.pets(clinic_id,id),
 foreign key(clinic_id,owner_id) references public.pet_owners(clinic_id,id),
 foreign key(clinic_id,type_id) references public.appointment_types(clinic_id,id),
 exclude using gist(clinic_id with =,vet_id with =,tstzrange(starts_at,ends_at,'[)') with &&)
 where(status not in ('CANCELLED','NO_SHOW')),
 exclude using gist(clinic_id with =,pet_id with =,tstzrange(starts_at,ends_at,'[)') with &&)
 where(status not in ('CANCELLED','NO_SHOW'))
);
create index calendar_range on public.appointments(clinic_id,starts_at);
create index patient_schedule on public.appointments(clinic_id,pet_id,starts_at);
create index vet_schedule on public.appointments(clinic_id,vet_id,starts_at);
create table public.appointment_status_history(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null references public.clinics,
 appointment_id uuid not null,previous_status text,status text not null,changed_by uuid not null,cancellation_reason text,
 foreign key(clinic_id,appointment_id) references public.appointments(clinic_id,id),
 foreign key(clinic_id,changed_by) references public.clinic_members(clinic_id,user_id)
);

do $$
declare t text;
begin
 foreach t in array array['appointment_types','veterinarian_schedules','veterinarian_unavailability','appointments','appointment_status_history'] loop
  execute format('alter table public.%I add created_at timestamptz not null default clock_timestamp(),add updated_at timestamptz not null default clock_timestamp()',t);
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create trigger set_time before update on public.%I for each row execute function vetpulse_private.touch()',t);
  execute format('create trigger audit after insert or update or delete on public.%I for each row execute function vetpulse_private.audit_change()',t);
 end loop;
end $$;
create index appointment_events on public.appointment_status_history(clinic_id,appointment_id,created_at);
create policy types_read on public.appointment_types for select to authenticated using(vetpulse_private.member_role(clinic_id) is not null);
create policy shift_read on public.veterinarian_schedules for select to authenticated using(
 vetpulse_private.member_role(clinic_id) in ('CLINIC_ADMIN','RECEPTIONIST') or
 (vetpulse_private.member_role(clinic_id)='VET' and (vet_id is null or vet_id=auth.uid())));
create policy leave_read on public.veterinarian_unavailability for select to authenticated using(
 vetpulse_private.member_role(clinic_id) in ('CLINIC_ADMIN','RECEPTIONIST') or
 (vetpulse_private.member_role(clinic_id)='VET' and vet_id=auth.uid()));
create policy booking_read on public.appointments for select to authenticated using(
 vetpulse_private.member_role(clinic_id) in ('CLINIC_ADMIN','RECEPTIONIST') or
 (vetpulse_private.member_role(clinic_id)='VET' and vet_id=auth.uid()));
create policy history_read on public.appointment_status_history for select to authenticated using(
 exists(select from public.appointments a where a.id=appointment_id));

create function vetpulse_private.default_types(c uuid) returns void language sql security definer set search_path='' as $$
 insert into public.appointment_types(clinic_id,name,minutes,colour)
 select c,n,30,'#11768F' from unnest(array['General consultation','Vaccination','Follow-up','Surgery','Dental care','Emergency','Health checkup','Other']) n
$$;
select vetpulse_private.default_types(id) from public.clinics;
create function vetpulse_private.seed_types() returns trigger language plpgsql security definer set search_path='' as $$
begin perform vetpulse_private.default_types(new.id);return new;end $$;
create trigger create_types after insert on public.clinics for each row execute function vetpulse_private.seed_types();

create function vetpulse_private.record_status() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' or new.status<>old.status then
 insert into public.appointment_status_history(clinic_id,appointment_id,previous_status,status,changed_by,cancellation_reason)
 values(new.clinic_id,new.id,old.status,new.status,auth.uid(),new.cancellation_reason);
 end if;return new;
end $$;
create trigger record_status after insert or update on public.appointments for each row execute function vetpulse_private.record_status();

create function public.calendar_vets(tenant uuid) returns table(id uuid,name text,available boolean)
language sql stable security definer set search_path='' as $$
 select m.user_id,coalesce(nullif(btrim(concat_ws(' ',m.staff_info->>'first',m.staff_info->>'last')),''),p.display_name),
 m.role='VET' and m.active and p.enabled and u.deleted_at is null and (u.banned_until is null or u.banned_until<=statement_timestamp())
 from public.clinic_members m join public.profiles p on p.id=m.user_id join auth.users u on u.id=p.id
 where m.clinic_id=tenant and (m.role='VET' or exists(select from public.appointments a where a.clinic_id=tenant and a.vet_id=m.user_id))
 and (vetpulse_private.member_role(tenant) in ('CLINIC_ADMIN','RECEPTIONIST') or
 (vetpulse_private.member_role(tenant)='VET' and m.user_id=auth.uid()))
$$;

create function vetpulse_private.in_hours(c uuid,v uuid,s timestamptz,e timestamptz,z text)
returns boolean language sql stable set search_path='' as $$
 with local_time as (select s at time zone z as a,e at time zone z as b),
 blocks as (select * from public.veterinarian_schedules,local_time where clinic_id=c and weekday=extract(isodow from a))
 select a::date=b::date and a<b and b-a=e-s
 and exists(select from blocks where vet_id is null and not is_break and opens<=a::time and closes>=b::time)
 and exists(select from blocks where vet_id=v and not is_break and opens<=a::time and closes>=b::time)
 and not exists(select from blocks where (vet_id=v or vet_id is null) and is_break and opens<b::time and closes>a::time)
 and not exists(select from public.veterinarian_unavailability where clinic_id=c and vet_id=v and starts_at<e and ends_at>s)
 from local_time
$$;

create function public.configure_calendar(tenant uuid,operation text,details jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare v uuid:=(details->>'vet_id')::uuid; target uuid:=(details->>'id')::uuid; z text;
begin
 perform from public.clinics where id=tenant for update;
 if vetpulse_private.member_role(tenant) is distinct from 'CLINIC_ADMIN' or not vetpulse_private.can_write(tenant) then raise insufficient_privilege; end if;
 select time_zone into strict z from public.clinic_settings where clinic_id=tenant;
 if v is not null and not exists(select from public.calendar_vets(tenant) where id=v and available) then raise insufficient_privilege; end if;
 case operation
 when 'timezone' then
  z:=details->>'zone';
  if not exists(select from pg_catalog.pg_timezone_names where name=z) then raise exception 'invalid_zone';end if;
  update public.clinic_settings set time_zone=z where clinic_id=tenant;
 when 'type' then
  update public.appointment_types set minutes=(details->>'minutes')::int,colour=details->>'colour' where id=target and clinic_id=tenant;
 when 'hours' then
  insert into public.veterinarian_schedules(clinic_id,vet_id,weekday,opens,closes,is_break)
  values(tenant,v,(details->>'weekday')::int,(details->>'opens')::time,(details->>'closes')::time,(details->>'is_break')::boolean);
 when 'leave' then
  insert into public.veterinarian_unavailability(clinic_id,vet_id,starts_at,ends_at)
  values(tenant,v,(details->>'start')::timestamp at time zone z,(details->>'end')::timestamp at time zone z);
 when 'remove_hours' then delete from public.veterinarian_schedules where clinic_id=tenant and id=target;
 when 'remove_leave' then delete from public.veterinarian_unavailability where clinic_id=tenant and id=target;
 else raise insufficient_privilege;
 end case;
 if not found then raise insufficient_privilege;end if;
 if operation in ('remove_hours','hours','leave','timezone') and exists(select from public.appointments a
 where a.clinic_id=tenant and a.ends_at>statement_timestamp() and a.status not in ('COMPLETED','CANCELLED','NO_SHOW')
 and not vetpulse_private.in_hours(tenant,a.vet_id,a.starts_at,a.ends_at,z)) then raise exception 'schedule_conflict';end if;
end $$;

create function public.appointment_slots(tenant uuid,veterinarian uuid,day_date date,duration integer,patient uuid,editing uuid default null)
returns table(slot text) language plpgsql stable security definer set search_path='' as $$
declare z text;
begin
 if coalesce(vetpulse_private.member_role(tenant),'') not in ('CLINIC_ADMIN','RECEPTIONIST') then raise insufficient_privilege;end if;
 if duration not between 1 and 1439 or not exists(select from public.calendar_vets(tenant) where id=veterinarian and available)
 or not exists(select from public.pets where clinic_id=tenant and id=patient and not archived) then return;end if;
 select time_zone into strict z from public.clinic_settings where clinic_id=tenant;
 return query with candidates as (
 select t,t at time zone z as s from generate_series(day_date::timestamp,day_date::timestamp+interval '23 hours 59 minutes',interval '15 minutes') t
 ), spans as (select *,s+make_interval(mins=>duration) as e from candidates)
 select to_char(t,'HH24:MI') from spans
 where s at time zone z=t and vetpulse_private.in_hours(tenant,veterinarian,s,e,z)
 and not exists(select from public.appointments a where a.clinic_id=tenant and a.id is distinct from editing
 and (a.vet_id=veterinarian or a.pet_id=patient) and a.status not in ('CANCELLED','NO_SHOW') and a.starts_at<e and a.ends_at>s)
 order by t;
end $$;

create function public.book_appointment(tenant uuid,details jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare a public.appointments; prior public.appointments; z text; local_start timestamp; duration int;
begin
 perform from public.clinics where id=tenant for update;
 if coalesce(vetpulse_private.member_role(tenant),'') not in ('CLINIC_ADMIN','RECEPTIONIST') or not vetpulse_private.can_write(tenant)
 then raise insufficient_privilege;end if;
 a:=jsonb_populate_record(null::public.appointments,details);
 if a.id is not null then
  select * into prior from public.appointments where clinic_id=tenant and id=a.id for update;
  if not found or prior.updated_at is distinct from a.updated_at or prior.status not in ('SCHEDULED','CONFIRMED','CHECKED_IN')
   then raise exception 'stale';end if;
 end if;
 if not exists(select from public.calendar_vets(tenant) where id=a.vet_id and available)
 or not exists(select from public.pet_owner_links l join public.pets p on p.id=l.pet_id join public.pet_owners o on o.id=l.owner_id
 where l.clinic_id=tenant and l.pet_id=a.pet_id and l.owner_id=a.owner_id and not p.archived and not o.archived)
 then raise insufficient_privilege;end if;
 select time_zone into strict z from public.clinic_settings where clinic_id=tenant;
 select coalesce((details->>'duration')::int,minutes) into strict duration from public.appointment_types where clinic_id=tenant and id=a.type_id;
 local_start:=(details->>'local_start')::timestamp;
 a.starts_at:=local_start at time zone z;
 a.ends_at:=a.starts_at+make_interval(mins=>duration);
 if duration not between 1 and 1439 or local_start is null or not isfinite(local_start) or local_start<>date_trunc('minute',local_start)
 or a.starts_at at time zone z<>local_start or not vetpulse_private.in_hours(tenant,a.vet_id,a.starts_at,a.ends_at,z)
 then raise exception 'unavailable';end if;
 if a.id is null then
  insert into public.appointments(clinic_id,pet_id,owner_id,vet_id,type_id,starts_at,ends_at,reason,priority,notes,walk_in,status,created_by)
  values(tenant,a.pet_id,a.owner_id,a.vet_id,a.type_id,a.starts_at,a.ends_at,a.reason,a.priority,a.notes,coalesce(a.walk_in,false),
  case when a.walk_in then 'CHECKED_IN' else 'SCHEDULED' end,auth.uid()) returning id into a.id;
 else
  update public.appointments set pet_id=a.pet_id,owner_id=a.owner_id,vet_id=a.vet_id,type_id=a.type_id,
   starts_at=a.starts_at,ends_at=a.ends_at,reason=a.reason,priority=a.priority,notes=a.notes where id=a.id;
 end if;
 return a.id;
end $$;

create function public.change_appointment_status(tenant uuid,booking uuid,version_at timestamptz,next_status text,reason text default '')
returns void language plpgsql security definer set search_path='' as $$
declare a public.appointments; staff text;
begin
 perform from public.clinics where id=tenant for update;
 staff:=vetpulse_private.member_role(tenant);
 if staff is null or not vetpulse_private.can_write(tenant) then raise insufficient_privilege; end if;
 select * into a from public.appointments where id=booking and clinic_id=tenant for update;
 if not found or (staff='VET' and a.vet_id<>auth.uid()) then raise insufficient_privilege;end if;
 if a.updated_at is distinct from version_at then raise exception 'stale';end if;
 if not coalesce(case a.status
 when 'SCHEDULED' then next_status in ('CONFIRMED','CHECKED_IN','NO_SHOW','CANCELLED')
 when 'CONFIRMED' then next_status in ('CHECKED_IN','NO_SHOW','CANCELLED')
 when 'CHECKED_IN' then next_status in ('IN_PROGRESS','CANCELLED')
 when 'IN_PROGRESS' then next_status='COMPLETED'
 else false end,false) then raise exception 'invalid_transition';end if;
 update public.appointments set status=next_status,cancellation_reason=case when next_status='CANCELLED' then btrim(change_appointment_status.reason) end where id=booking;
end $$;
revoke all on function vetpulse_private.default_types(uuid),vetpulse_private.seed_types(),vetpulse_private.record_status(),
 vetpulse_private.in_hours(uuid,uuid,timestamptz,timestamptz,text) from public,anon,authenticated,service_role;
revoke all on function public.calendar_vets(uuid),public.configure_calendar(uuid,text,jsonb),
 public.appointment_slots(uuid,uuid,date,integer,uuid,uuid),public.book_appointment(uuid,jsonb),
 public.change_appointment_status(uuid,uuid,timestamptz,text,text) from public,anon,service_role;
grant execute on function public.calendar_vets(uuid),public.configure_calendar(uuid,text,jsonb),
 public.appointment_slots(uuid,uuid,date,integer,uuid,uuid),public.book_appointment(uuid,jsonb),
 public.change_appointment_status(uuid,uuid,timestamptz,text,text) to authenticated;
