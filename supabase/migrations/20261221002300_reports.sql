create index report_appointments on public.appointments(clinic_id,starts_at);
create index report_registrations on public.pets(clinic_id,created_at);
create index report_consultations on public.medical_records(clinic_id,author,created_at);
create index report_messages on public.messages(clinic_id,conversation_id,kind,created_at);
create index report_verified_payments on public.payments(reviewed_at) where status='verified';

create function public.reporting_context(tenant uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare staff_role text; result jsonb;
begin
 if tenant is null then
  if not vetpulse_private.is_super() then raise insufficient_privilege; end if;
  return jsonb_build_object('name','VetPulse platform','zone','UTC');
 end if;
 staff_role:=vetpulse_private.member_role(tenant);
 if coalesce(staff_role,'') not in ('CLINIC_ADMIN','VET') then raise insufficient_privilege; end if;
 select jsonb_build_object('name',c.name,'zone',s.time_zone,'role',staff_role,
 'vets',coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'label',p.display_name) order by p.display_name)
 from public.clinic_members m join public.profiles p on p.id=m.user_id where m.clinic_id=tenant and m.role='VET'
 and (staff_role='CLINIC_ADMIN' or m.user_id=auth.uid())),'[]'),
 'types',coalesce((select jsonb_agg(jsonb_build_object('id',id,'label',name) order by name) from public.appointment_types where clinic_id=tenant),'[]'),
 'species',coalesce((select jsonb_agg(species order by species) from (select distinct species from public.pets where clinic_id=tenant) d),'[]'))
 into strict result from public.clinics c join public.clinic_settings s on s.clinic_id=c.id where c.id=tenant;
 return result;
end $$;

-- The result is a set of named numeric series. Only aggregates enter the report payload.
create function public.report_metrics(
 tenant uuid, report text, first_day date, last_day date,
 vet uuid default null, species_filter text default null, appointment_type uuid default null, status_filter text default null
) returns table(series text,label text,value numeric)
language plpgsql stable security definer set search_path='' as $$
declare context jsonb:=public.reporting_context(tenant); zone text:=context->>'zone';
 staff_role text:=context->>'role'; today date:=(statement_timestamp() at time zone zone)::date;
 lo timestamptz; hi timestamptz; compliance jsonb;
begin
 if first_day is null or last_day is null or not isfinite(first_day) or not isfinite(last_day)
 or first_day>last_day or last_day-first_day>365 then raise invalid_parameter_value; end if;
 lo:=first_day::timestamp at time zone zone;
 hi:=(last_day+1)::timestamp at time zone zone;

 if tenant is null then
  if report is distinct from 'platform' then raise insufficient_privilege; end if;
  return query
  with live as (select s.* from public.subscriptions s where s.status='active' and s.starts_at<=statement_timestamp() and s.ends_at>statement_timestamp()),
  rates as (select s.currency,sum(case s.billing_term when 'yearly' then s.price/12 when 'monthly' then s.price end) mrr
    from live s where s.price is not null and s.currency is not null and s.billing_term is not null
    and exists(select from public.payments p where p.clinic_id=s.clinic_id and p.subscription_id=s.id and p.status='verified') group by s.currency),
  cohort as (select c.id from public.clinics c where c.trial_start>=lo and c.trial_start<hi and c.trial_start<=statement_timestamp())
  select 'Summary'::text,k.n,k.v from (values
   ('Hospitals',(select count(*) from public.clinics)::numeric),
   ('Active trials',(select count(*) from public.clinics c where c.trial_start<=statement_timestamp() and c.trial_end>statement_timestamp() and not exists(select from live where clinic_id=c.id))),
   ('Active paid subscriptions',(select count(*) from live s where exists(select from public.payments p where p.clinic_id=s.clinic_id and p.subscription_id=s.id and p.status='verified'))),
   ('Expired subscriptions',(select count(*) from public.subscriptions s where s.status='active' and s.ends_at<=statement_timestamp())),
   ('Pending payment verification',(select count(*) from public.payments p where p.status='pending')),
   ('Trial-to-paid conversion rate (%)',(select round(100.0*count(*) filter(where exists(select from public.payments p where p.clinic_id=c.id and p.status='verified'))/nullif(count(*),0),2) from cohort c)),
   ('Verified payments missing amount or currency',(select count(*) from public.payments p where p.status='verified' and p.reviewed_at>=lo and p.reviewed_at<hi and (p.amount is null or p.currency is null)))
  ) k(n,v)
  union all select 'Hospital registrations',to_char(c.created_at at time zone zone,'YYYY-MM'),count(*) from public.clinics c where c.created_at>=lo and c.created_at<hi group by 2
  union all select 'Active billing terms',s.billing_term,count(*) from live s where s.billing_term is not null group by 2
  union all select 'Verified subscription revenue',p.currency,sum(p.amount) from public.payments p where p.status='verified' and p.reviewed_at>=lo and p.reviewed_at<hi and p.amount is not null and p.currency is not null group by 2
  union all select 'Monthly recurring revenue',r.currency,round(r.mrr,2) from rates r
  union all select 'Annual recurring revenue',r.currency,round(r.mrr*12,2) from rates r
  union all select 'Verified renewals',to_char(p.reviewed_at at time zone zone,'YYYY-MM'),count(*)
   from public.payments p where p.status='verified' and p.reviewed_at>=lo and p.reviewed_at<hi
   and exists(select from public.payments prior where prior.clinic_id=p.clinic_id and prior.status='verified' and (prior.reviewed_at,prior.id)<(p.reviewed_at,p.id)) group by 2;
  return;
 end if;

 if report='clinical' then
  if staff_role<>'VET' then raise insufficient_privilege; end if;
  return query
  with records as (
    select r.*,v.id version_id,v.follow_up from public.medical_records r
    join public.pets p on (p.clinic_id,p.id)=(r.clinic_id,r.pet_id)
    join public.medical_record_versions v on (v.clinic_id,v.record_id,v.revision)=(r.clinic_id,r.id,r.revision)
    where r.clinic_id=tenant and r.author=auth.uid() and (species_filter is null or p.species=species_filter)
  )
  select 'Summary'::text,k.n,k.v from (values
   ('Consultations',(select count(*) from records where created_at>=lo and created_at<hi)::numeric),
   ('Completed medical records',(select count(*) from records where created_at>=lo and created_at<hi and status in ('FINALIZED','AMENDED'))),
   ('Draft medical records',(select count(*) from records where created_at>=lo and created_at<hi and status='DRAFT')),
   ('Upcoming follow-ups (next 30 days)',(select count(*) from records where follow_up between today and today+30 and status in ('FINALIZED','AMENDED')))
  ) k(n,v)
  union all select 'Consultations by veterinarian',p.display_name,count(*) from records r join public.profiles p on p.id=r.author where r.created_at>=lo and r.created_at<hi group by p.display_name
  union all select 'Common recorded diagnoses',d.description,count(distinct r.id) from records r
   join public.medical_record_diagnoses d on (d.clinic_id,d.version_id)=(r.clinic_id,r.version_id)
   where r.status in ('FINALIZED','AMENDED') and r.created_at>=lo and r.created_at<hi and d.kind='confirmed'
   group by d.description having count(distinct r.id)>=3;
 elsif report='vaccinations' then
  compliance:=public.vaccine_compliance(tenant);
  return query select 'Summary'::text,k.n,k.v from (values
   ('Eligible patients',(compliance->>'eligible')::numeric),
   ('Up-to-date patients',(compliance->>'current')::numeric),
   ('Patients with upcoming vaccinations',(compliance->>'upcoming')::numeric),
   ('Patients with overdue vaccinations',(compliance->>'overdue')::numeric),
   ('Vaccination compliance (%)',round(100*(compliance->>'current')::numeric/nullif((compliance->>'eligible')::numeric,0),2))
  ) k(n,v)
  union all select 'Compliance by species (%)',s->>'name',round(100*(s->>'current')::numeric/nullif((s->>'eligible')::numeric,0),2) from jsonb_array_elements(compliance->'species') s
  union all select 'Monthly vaccinations',m->>'month',(m->>'total')::numeric from jsonb_array_elements(compliance->'months') m;
 elsif report in ('appointments','overview') then
  if report='overview' then
   return query select 'Summary'::text,p.label,p.value
    from public.report_metrics(tenant,'patients',first_day,last_day,null,species_filter) p
    where p.series='Summary' and p.label in ('Registered pets','Registered owners','New patient registrations');
  end if;
  return query
  with visits as (
    select a.* from public.appointments a join public.pets p on (p.clinic_id,p.id)=(a.clinic_id,a.pet_id)
    where a.clinic_id=tenant and a.starts_at>=lo and a.starts_at<hi
    and (staff_role='CLINIC_ADMIN' or a.vet_id=auth.uid()) and (vet is null or a.vet_id=vet)
    and (species_filter is null or p.species=species_filter) and (appointment_type is null or a.type_id=appointment_type)
    and (status_filter is null or a.status=status_filter)
  ), working as (
    select s.vet_id,tstzrange((d.day::date+s.opens) at time zone zone,(d.day::date+s.closes) at time zone zone,'[)') slot,s.is_break
    from public.veterinarian_schedules s cross join generate_series(first_day::timestamp,last_day::timestamp,interval '1 day') d(day)
    where s.clinic_id=tenant and s.weekday=extract(isodow from d.day) and (s.vet_id is null or ((vet is null or s.vet_id=vet)
    and (staff_role='CLINIC_ADMIN' or s.vet_id=auth.uid())))
  ), availability as (
    select w.vet_id,(range_agg(w.slot) filter(where not w.is_break) * coalesce(
      (select range_agg(h.slot) from working h where h.vet_id is null and not h.is_break),'{}'::tstzmultirange))
     - coalesce(range_agg(w.slot) filter(where w.is_break),'{}'::tstzmultirange)
     - coalesce((select range_agg(h.slot) from working h where h.vet_id is null and h.is_break),'{}'::tstzmultirange)
     - coalesce((select range_agg(tstzrange(u.starts_at,u.ends_at,'[)')) from public.veterinarian_unavailability u where u.clinic_id=tenant and u.vet_id=w.vet_id and u.starts_at<hi and u.ends_at>lo),'{}'::tstzmultirange) slots
    from working w where w.vet_id is not null group by w.vet_id
  )
  select 'Summary'::text,k.n,k.v from (select count(*) total,count(*) filter(where status='COMPLETED') completed,count(*) filter(where status='CANCELLED') cancelled,count(*) filter(where status='NO_SHOW') missed from visits) n
  cross join lateral (values ('Appointments',n.total::numeric),('Completed',n.completed),('Cancelled',n.cancelled),('No-show',n.missed),('Completion rate (%)',round(100.0*n.completed/nullif(n.total,0),2))) k(n,v)
  union all select 'Appointment trend',to_char(v.starts_at at time zone zone,'YYYY-MM-DD'),count(*) from visits v group by 2
  union all select 'By veterinarian',coalesce(p.display_name,'Unassigned'),count(*) from visits v left join public.profiles p on p.id=v.vet_id group by 2
  union all select 'By appointment type',t.name,count(*) from visits v join public.appointment_types t on (t.clinic_id,t.id)=(v.clinic_id,v.type_id) group by 2
  union all select 'Appointment start hour',to_char(v.starts_at at time zone zone,'HH24:00'),count(*) from visits v group by 2
  union all select 'Schedule utilization (%)',p.display_name,round(100*coalesce(used.seconds,0)/nullif(available.seconds,0),2)
   from availability a join public.profiles p on p.id=a.vet_id
   cross join lateral (select sum(extract(epoch from upper(r)-lower(r))) seconds from unnest(a.slots) r) available
   cross join lateral (select sum(extract(epoch from upper(r)-lower(r))) seconds from unnest(a.slots * coalesce(
    (select range_agg(tstzrange(v.starts_at,v.ends_at,'[)')) from visits v where v.vet_id=a.vet_id and v.status not in ('CANCELLED','NO_SHOW')),'{}'::tstzmultirange)) r) used;
 elsif report='patients' then
  return query
  with patients as (
   select p.*,case when birth_date is null then case when estimated_age is not null then 'Estimated age only' else 'Unknown' end
    when age(today,birth_date)<interval '1 year' then 'Under 1 year'
    when age(today,birth_date)<interval '8 years' then '1–7 years' else '8 years and older' end age_group
   from public.pets p where p.clinic_id=tenant and (species_filter is null or p.species=species_filter)
  )
  select 'Summary'::text,k.n,k.v from (values
   ('Registered pets',(select count(*) from patients)::numeric),
   ('Registered owners',(select count(*) from public.pet_owners o where o.clinic_id=tenant and (species_filter is null or exists(select from public.pet_owner_links l join patients p on p.id=l.pet_id where l.clinic_id=tenant and l.owner_id=o.id)))),
   ('New patient registrations',(select count(*) from patients where created_at>=lo and created_at<hi)),
   ('Active patients',(select count(*) from patients where not archived)),
   ('Archived patients',(select count(*) from patients where archived)),
   ('Returning patients',(select count(distinct a.pet_id) from public.appointments a join patients p on p.id=a.pet_id where a.clinic_id=tenant and a.status='COMPLETED' and a.starts_at>=lo and a.starts_at<hi
    and (staff_role='CLINIC_ADMIN' or a.vet_id=auth.uid()) and exists(select from public.appointments prior where prior.clinic_id=tenant and prior.pet_id=a.pet_id and prior.status='COMPLETED' and prior.starts_at<a.starts_at and (staff_role='CLINIC_ADMIN' or prior.vet_id=auth.uid()))))
  ) k(n,v)
  union all select 'Registration trend',to_char(p.created_at at time zone zone,'YYYY-MM-DD'),count(*) from patients p where p.created_at>=lo and p.created_at<hi group by 2
  union all select 'Species',p.species,count(*) from patients p group by 2
  union all select 'Breed',p.species||' · '||coalesce(nullif(p.breed,''),'Unknown'),count(*) from patients p group by 2
  union all select 'Age distribution',p.age_group,count(*) from patients p group by 2;
 elsif report='communication' then
  if staff_role<>'CLINIC_ADMIN' then raise insufficient_privilege; end if;
  return query
  with jobs as (select q.*,
   case when q.provider='mock' or q.mock_test then 'Mock notifications' when q.provider is null then 'Provider unassigned' else 'Live notifications' end medium
   from public.notification_queue q where q.clinic_id=tenant and q.created_at>=lo and q.created_at<hi),
  response as (
   select m.conversation_id,min(m.created_at) received from public.messages m
   where m.clinic_id=tenant and m.kind='INBOUND' group by m.conversation_id
  ), replies as (
   select extract(epoch from min(m.created_at)-r.received)/60 minutes from response r join public.messages m
    on m.clinic_id=tenant and m.conversation_id=r.conversation_id and m.kind='OUTBOUND' and m.delivery in ('SENT','DELIVERED') and m.created_at>=r.received
   where r.received>=lo and r.received<hi group by r.conversation_id,r.received
  )
  select 'Summary'::text,k.n,k.v from (values
   ('Notifications',(select count(*) from jobs)::numeric),
   ('Open conversations',(select count(*) from public.conversations c where c.clinic_id=tenant and c.status='OPEN')),
   ('Resolved conversations',(select count(*) from public.conversations c where c.clinic_id=tenant and c.status='RESOLVED')),
   ('Unread conversations for you',(select count(distinct m.conversation_id) from public.messages m where m.clinic_id=tenant and m.kind='INBOUND' and not exists(select from public.message_read_receipts r where r.clinic_id=tenant and r.message_id=m.id and r.user_id=auth.uid()))),
   ('Average first response (minutes, includes mock)',(select round(avg(minutes),2) from replies))
  ) k(n,v)
  union all select j.medium||' by channel',j.channel,count(*) from jobs j group by 1,2
  union all select j.medium,k.n,k.v from (select medium,count(*) filter(where status='DELIVERED') delivered,count(*) filter(where status='FAILED') failed from jobs group by medium) j
   cross join lateral (values ('Delivered',j.delivered::numeric),('Failed',j.failed),('Delivery success rate (%)',round(100.0*j.delivered/nullif(j.delivered+j.failed,0),2))) k(n,v);
 elsif report='staff' then
  if staff_role<>'CLINIC_ADMIN' then raise insufficient_privilege; end if;
  return query
   select 'Audited staff actions',p.display_name,count(*)::numeric from public.audit_logs a join public.profiles p on p.id=a.actor_id
    join public.clinic_members m on m.clinic_id=a.clinic_id and m.user_id=a.actor_id
   where a.clinic_id=tenant and a.created_at>=lo and a.created_at<hi group by p.display_name
   union all select 'Staff membership',m.role||case when m.active then ' · Active' else ' · Inactive' end,count(*) from public.clinic_members m where m.clinic_id=tenant group by 2;
 else raise insufficient_privilege;
 end if;
end $$;

create function public.report_vaccine_schedule(tenant uuid, page_offset integer, page_size integer)
returns table(due_on date,species text,vaccine text,doses bigint)
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.reporting_context(tenant);
 if tenant is null or page_offset is null or page_offset<0 or page_size is null or page_size not between 1 and 100 then raise invalid_parameter_value; end if;
 return query select f.due_on,p.species,v.name,count(*) from public.vaccine_due_feed(tenant) f
  join public.pets p on p.id=f.pet_id and p.clinic_id=tenant
  join public.vaccine_catalog v on v.id=f.vaccine_id and v.clinic_id=tenant
  where f.status='UPCOMING' and not p.archived group by f.due_on,p.species,v.name
  order by f.due_on,p.species,v.name offset page_offset limit page_size;
end $$;

revoke all on function public.reporting_context(uuid),public.report_metrics(uuid,text,date,date,uuid,text,uuid,text),public.report_vaccine_schedule(uuid,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.reporting_context(uuid),public.report_metrics(uuid,text,date,date,uuid,text,uuid,text),public.report_vaccine_schedule(uuid,integer,integer) to authenticated;
