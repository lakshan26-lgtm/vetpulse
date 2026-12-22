create table public.vaccine_catalog(
 id uuid primary key default gen_random_uuid(), clinic_id uuid not null references public.clinics,
 name text not null check(btrim(name)<>''), code text not null check(btrim(code)<>''), species text not null check(btrim(species)<>''),
 manufacturer text, description text, interval_count integer check(interval_count between 1 and 3650),
 interval_unit text check(interval_unit in ('days','weeks','months','years')),
 booster text, active boolean not null default true, approved_by uuid,
 check((interval_count is null)=(interval_unit is null)),unique(clinic_id,id),unique(clinic_id,code),
 foreign key(clinic_id,approved_by) references public.clinic_members(clinic_id,user_id)
);
create table public.pet_vaccinations(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null references public.clinics,
 pet_id uuid not null,vaccine_id uuid not null,appointment_id uuid,vet_id uuid not null,
 revision integer not null default 0,created_at timestamptz not null default now(),
 unique(clinic_id,id),unique(clinic_id,id,pet_id,vaccine_id),unique(clinic_id,appointment_id,vaccine_id),
 foreign key(clinic_id,pet_id) references public.pets(clinic_id,id),
 foreign key(clinic_id,vaccine_id) references public.vaccine_catalog(clinic_id,id),
 foreign key(clinic_id,appointment_id) references public.appointments(clinic_id,id),
 foreign key(clinic_id,vet_id) references public.clinic_members(clinic_id,user_id)
);
create table public.vaccination_record_versions(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null,record_id uuid not null,revision integer not null,
 author uuid not null,vaccine_name text not null,administered date not null,dose text not null check(btrim(dose)<>''),
 batch text not null check(btrim(batch)<>''),expiry date,route text,site text,external boolean not null default false,
 calculated_due date,next_due date,override_reason text,reactions text,notes text,amendment_reason text,
 document_path text,created_at timestamptz not null default clock_timestamp(),
 check(expiry is null or administered<=expiry),check(next_due is null or next_due>=administered),
 check(next_due is not distinct from calculated_due or nullif(btrim(override_reason),'') is not null),
 check(revision=1 or nullif(btrim(amendment_reason),'') is not null),
 unique(clinic_id,record_id,revision),
 foreign key(clinic_id,record_id) references public.pet_vaccinations(clinic_id,id),
 foreign key(clinic_id,author) references public.clinic_members(clinic_id,user_id)
);
create table public.vaccination_schedules(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null references public.clinics,
 pet_id uuid not null,vaccine_id uuid not null,due_on date not null,
 state text not null default 'SCHEDULED' check(state in ('SCHEDULED','COMPLETED','CANCELLED','NOT_APPLICABLE')),
 administration uuid,generated boolean not null default false,
 foreign key(clinic_id,pet_id) references public.pets(clinic_id,id),
 foreign key(clinic_id,vaccine_id) references public.vaccine_catalog(clinic_id,id),
 foreign key(clinic_id,administration,pet_id,vaccine_id) references public.pet_vaccinations(clinic_id,id,pet_id,vaccine_id),
 check(state<>'COMPLETED' or administration is not null)
);
create unique index one_generated_due on public.vaccination_schedules(clinic_id,administration) where generated;
create index vaccine_due_queue on public.vaccination_schedules(clinic_id,due_on) where state='SCHEDULED';
create index vaccine_patient_history on public.pet_vaccinations(clinic_id,pet_id,created_at);
create index vaccine_files on public.vaccination_record_versions(document_path);
create table public.vaccination_certificates(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null,pet_id uuid not null,
 issued_by uuid not null,issued_at timestamptz not null default clock_timestamp(),content jsonb not null,
 foreign key(clinic_id,pet_id) references public.pets(clinic_id,id),
 foreign key(clinic_id,issued_by) references public.clinic_members(clinic_id,user_id)
);
do $$
declare t text;
begin
 foreach t in array array['vaccine_catalog','vaccination_schedules','pet_vaccinations','vaccination_record_versions','vaccination_certificates'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy vaccine_read on public.%I for select to authenticated using (%s)',t,
   case when t in ('vaccine_catalog','vaccination_schedules') then 'vetpulse_private.member_role(clinic_id) is not null'
   else 'vetpulse_private.member_role(clinic_id) = ''VET''' end);
  execute format('create trigger audit after insert or update or delete on public.%I for each row execute function vetpulse_private.audit_change()',t);
 end loop;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('vaccination-documents','vaccination-documents',false,10485760,array['application/pdf','image/png','image/jpeg']);
create policy vaccine_upload on storage.objects for insert to authenticated with check(
 bucket_id='vaccination-documents' and owner_id=auth.uid()::text and exists(select from public.clinic_members m
 where vetpulse_private.member_role(m.clinic_id)='VET' and vetpulse_private.can_write(m.clinic_id)
 and name ~ ('^'||m.clinic_id::text||'/[0-9a-f-]{36}$')));
create policy vaccine_download on storage.objects for select to authenticated using(
 bucket_id='vaccination-documents' and exists(select from public.vaccination_record_versions v where v.document_path=name));

create function public.vaccine_catalog_save(tenant uuid,details jsonb,approve boolean default false) returns uuid
language plpgsql security definer set search_path='' as $$
declare v public.vaccine_catalog; staff text:=vetpulse_private.member_role(tenant);
begin
 if not vetpulse_private.can_write(tenant) or staff is distinct from (case when approve then 'VET' else 'CLINIC_ADMIN' end) then raise insufficient_privilege;end if;
 v:=jsonb_populate_record(null::public.vaccine_catalog,details);
 if approve then
  update public.vaccine_catalog set approved_by=auth.uid() where clinic_id=tenant and id=v.id and active;
 elsif v.id is null then
  insert into public.vaccine_catalog(clinic_id,name,code,species,manufacturer,description,interval_count,interval_unit,booster,active)
  values(tenant,v.name,v.code,v.species,v.manufacturer,v.description,v.interval_count,v.interval_unit,v.booster,coalesce(v.active,true)) returning id into v.id;
 else
  update public.vaccine_catalog set name=v.name,code=v.code,species=v.species,manufacturer=v.manufacturer,description=v.description,
   interval_count=v.interval_count,interval_unit=v.interval_unit,booster=v.booster,active=v.active,
   approved_by=case when (interval_count,interval_unit,species,booster) is distinct from (v.interval_count,v.interval_unit,v.species,v.booster) then null else approved_by end
   where clinic_id=tenant and id=v.id;
 end if;
 if not found then raise insufficient_privilege;end if;
 return v.id;
end $$;

create function public.vaccine_schedule_save(tenant uuid,patient uuid,vaccine uuid,due date,operation text,task uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
begin
 if vetpulse_private.member_role(tenant) is distinct from 'VET' or not vetpulse_private.can_write(tenant) then raise insufficient_privilege;end if;
 if operation='SCHEDULED' then
  insert into public.vaccination_schedules(clinic_id,pet_id,vaccine_id,due_on)
  select tenant,p.id,v.id,due from public.pets p join public.vaccine_catalog v on p.clinic_id=v.clinic_id
  where p.clinic_id=tenant and p.id=patient and v.id=vaccine and v.active and v.approved_by is not null
  and not p.archived and lower(btrim(p.species))=lower(btrim(v.species)) returning id into task;
 elsif operation in ('CANCELLED','NOT_APPLICABLE') then
  update public.vaccination_schedules set state=operation where clinic_id=tenant and id=task and state='SCHEDULED';
 else raise insufficient_privilege;
 end if;
 if not found then raise insufficient_privilege;end if;
 return task;
end $$;

create function public.vaccine_record_save(tenant uuid,details jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare r public.pet_vaccinations; input public.pet_vaccinations; v public.vaccination_record_versions;
 product public.vaccine_catalog; previous public.vaccination_record_versions; today date; task uuid;
begin
 if vetpulse_private.member_role(tenant) is distinct from 'VET' or not vetpulse_private.can_write(tenant) then raise insufficient_privilege;end if;
 input:=jsonb_populate_record(null::public.pet_vaccinations,details);
 v:=jsonb_populate_record(null::public.vaccination_record_versions,details);
 select (statement_timestamp() at time zone time_zone)::date into strict today from public.clinic_settings where clinic_id=tenant;
 if v.administered is null or v.administered>today then raise exception 'invalid_date';end if;
 if input.id is null then
  select c.* into strict product from public.vaccine_catalog c join public.pets p on p.clinic_id=c.clinic_id
  where c.clinic_id=tenant and c.id=input.vaccine_id and c.active and p.id=input.pet_id and not p.archived
  and lower(btrim(p.species))=lower(btrim(c.species)) for share of c;
  if input.appointment_id is not null and not exists(select from public.appointments a where a.clinic_id=tenant and a.id=input.appointment_id
  and a.pet_id=input.pet_id and a.vet_id=auth.uid() and a.status in ('CHECKED_IN','IN_PROGRESS','COMPLETED')) then raise insufficient_privilege;end if;
  insert into public.pet_vaccinations(clinic_id,pet_id,vaccine_id,appointment_id,vet_id)
  values(tenant,input.pet_id,input.vaccine_id,input.appointment_id,auth.uid()) returning * into r;
  v.vaccine_name:=product.name;
 else
  select * into strict r from public.pet_vaccinations where clinic_id=tenant and id=input.id for update;
  if r.vet_id<>auth.uid() or r.revision is distinct from input.revision then raise insufficient_privilege;end if;
  select * into strict previous from public.vaccination_record_versions where clinic_id=tenant and record_id=r.id and revision=r.revision;
  v.vaccine_name:=previous.vaccine_name;
  select * into strict product from public.vaccine_catalog where clinic_id=tenant and id=r.vaccine_id for share;
 end if;
 v.calculated_due:=case when product.approved_by is not null and product.interval_count is not null
 then (v.administered + (product.interval_count::text||' '||product.interval_unit)::interval)::date end;
 if not(details ? 'next_due') then v.next_due:=v.calculated_due;end if;
 if v.document_path is not null and v.document_path is distinct from previous.document_path and not exists(
 select from storage.objects where bucket_id='vaccination-documents' and name=v.document_path and owner_id=auth.uid()::text
 and split_part(name,'/',1)=tenant::text) then raise insufficient_privilege;end if;
 insert into public.vaccination_record_versions(clinic_id,record_id,revision,author,vaccine_name,administered,dose,batch,expiry,route,site,
 external,calculated_due,next_due,override_reason,reactions,notes,amendment_reason,document_path)
 values(tenant,r.id,r.revision+1,auth.uid(),v.vaccine_name,v.administered,v.dose,v.batch,v.expiry,v.route,v.site,coalesce(v.external,false),
 v.calculated_due,v.next_due,v.override_reason,v.reactions,v.notes,v.amendment_reason,v.document_path);
 update public.pet_vaccinations set revision=r.revision+1 where id=r.id;
 task:=(details->>'schedule_id')::uuid;
 if task is not null then
  if r.revision<>0 then raise insufficient_privilege;end if;
  update public.vaccination_schedules set state='COMPLETED',administration=r.id,generated=false
   where clinic_id=tenant and id=task and pet_id=r.pet_id and vaccine_id=r.vaccine_id and state='SCHEDULED' and administration is distinct from r.id;
  if not found then raise insufficient_privilege;end if;
 end if;
 update public.vaccination_schedules set state='CANCELLED' where clinic_id=tenant and administration=r.id and generated and state='SCHEDULED';
 if v.next_due is not null then
  insert into public.vaccination_schedules(clinic_id,pet_id,vaccine_id,due_on,administration,generated)
  values(tenant,r.pet_id,r.vaccine_id,v.next_due,r.id,true)
  on conflict(clinic_id,administration) where generated do update set due_on=excluded.due_on,state='SCHEDULED'
  where vaccination_schedules.state='CANCELLED';
 end if;
 return r.id;
end $$;
create function public.vaccine_due_feed(tenant uuid)
returns table(id uuid,pet_id uuid,vaccine_id uuid,due_on date,status text,days_until integer)
language sql stable security invoker set search_path='' as $$
 select s.id,s.pet_id,s.vaccine_id,s.due_on,
 case when s.state<>'SCHEDULED' then s.state when s.due_on<d.today then 'OVERDUE'
 when s.due_on=d.today then 'DUE' when s.due_on<=d.today+30 then 'UPCOMING' else 'SCHEDULED' end,
 s.due_on-d.today
 from public.vaccination_schedules s join public.clinic_settings c using(clinic_id)
 cross join lateral (select (statement_timestamp() at time zone c.time_zone)::date today) d
 where s.clinic_id=tenant order by s.due_on,s.id
$$;
create function public.vaccine_compliance(tenant uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if coalesce(vetpulse_private.member_role(tenant),'') not in ('VET','CLINIC_ADMIN') then raise insufficient_privilege;end if;
 with schedule as (select f.*,p.species from public.vaccine_due_feed(tenant) f join public.pets p on p.id=f.pet_id
   where not p.archived and f.status not in ('CANCELLED','NOT_APPLICABLE')),
 patients as (select pet_id,species,bool_or(status in ('DUE','OVERDUE')) behind,bool_or(status='UPCOMING') upcoming,
 bool_or(status='OVERDUE') overdue from schedule group by pet_id,species),
 months as (select to_char(v.administered,'YYYY-MM') as "month",count(*) as total
 from public.pet_vaccinations r join public.vaccination_record_versions v on v.clinic_id=r.clinic_id and v.record_id=r.id and v.revision=r.revision
 where r.clinic_id=tenant group by 1)
 select jsonb_build_object('eligible',count(*),'current',count(*) filter(where not behind),'upcoming',count(*) filter(where upcoming),
 'overdue',count(*) filter(where overdue),
 'today',(select count(*) from schedule where status='DUE'),
 'within7',(select count(*) from schedule where status='UPCOMING' and days_until<=7),
 'within14',(select count(*) from schedule where status='UPCOMING' and days_until<=14),
 'within30',(select count(*) from schedule where status='UPCOMING'),
 'species',array(select jsonb_build_object('name',species,'eligible',count(*),'current',count(*) filter(where not behind)) from patients group by species order by species),
 'months',array(select to_jsonb(m) from (select * from months order by "month" desc limit 12) m)) into result from patients;
 -- The definer can read the tenant's operational schedule after the role check above.
 return result;
end $$;
create function public.issue_vaccination_certificate(tenant uuid,patient uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid; snapshot jsonb;
begin
 if vetpulse_private.member_role(tenant) is distinct from 'VET' or not vetpulse_private.can_write(tenant) then raise insufficient_privilege;end if;
 select jsonb_build_object('hospital',c.name,'patient',p.name,'species',p.species,'breed',p.breed,'patient_id',p.id,
 'owner',concat_ws(' ',o.first_name,o.last_name),'history',array(
 select jsonb_build_object('name',v.vaccine_name,'date',v.administered,'batch',v.batch,'external',v.external,
 'vet',coalesce(pr.display_name,r.vet_id::text))
 from public.pet_vaccinations r join public.vaccination_record_versions v on v.clinic_id=r.clinic_id and v.record_id=r.id and v.revision=r.revision
 left join public.profiles pr on pr.id=r.vet_id where r.clinic_id=tenant and r.pet_id=patient order by v.administered,r.id))
 into strict snapshot from public.pets p join public.clinics c on c.id=p.clinic_id
 join public.pet_owners o on o.clinic_id=p.clinic_id and o.id=p.primary_owner_id
 where p.clinic_id=tenant and p.id=patient;
 if jsonb_array_length(snapshot->'history')=0 then raise exception 'no_vaccinations';end if;
 insert into public.vaccination_certificates(clinic_id,pet_id,issued_by,content)
 values(tenant,patient,auth.uid(),snapshot) returning id into result;
 return result;
end $$;

revoke all on function public.vaccine_catalog_save(uuid,jsonb,boolean),public.vaccine_schedule_save(uuid,uuid,uuid,date,text,uuid),
 public.vaccine_record_save(uuid,jsonb),public.vaccine_due_feed(uuid),public.vaccine_compliance(uuid),
 public.issue_vaccination_certificate(uuid,uuid) from public,anon,service_role;
grant execute on function public.vaccine_catalog_save(uuid,jsonb,boolean),public.vaccine_schedule_save(uuid,uuid,uuid,date,text,uuid),
 public.vaccine_record_save(uuid,jsonb),public.vaccine_due_feed(uuid),public.vaccine_compliance(uuid),
 public.issue_vaccination_certificate(uuid,uuid) to authenticated;
