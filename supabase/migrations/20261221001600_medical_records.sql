create table public.medical_records(
 id uuid primary key default gen_random_uuid(), clinic_id uuid not null references public.clinics,
 pet_id uuid not null, appointment_id uuid, author uuid not null, status text not null default 'DRAFT'
 check(status in ('DRAFT','FINALIZED','AMENDED')), revision integer not null default 0,
 created_at timestamptz not null default clock_timestamp(), updated_at timestamptz not null default clock_timestamp(),
 finalized_at timestamptz, unique(clinic_id,id), unique(clinic_id,appointment_id),
 foreign key(clinic_id,pet_id) references public.pets(clinic_id,id),
 foreign key(clinic_id,appointment_id) references public.appointments(clinic_id,id),
 foreign key(clinic_id,author) references public.clinic_members(clinic_id,user_id)
);
create index medical_by_patient on public.medical_records(clinic_id,pet_id,created_at desc);
create table public.medical_record_versions(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null,record_id uuid not null,
 revision integer not null, author uuid not null, status text not null check(status in ('DRAFT','FINALIZED','AMENDED')),
 soap jsonb not null check(jsonb_typeof(soap)='object' and pg_column_size(soap)<=65536),
 amendment_reason text, follow_up date,
 created_at timestamptz not null default clock_timestamp(),
 check(status<>'AMENDED' or nullif(btrim(amendment_reason),'') is not null),
 unique(clinic_id,id),unique(clinic_id,record_id,revision),
 foreign key(clinic_id,record_id) references public.medical_records(clinic_id,id),
 foreign key(clinic_id,author) references public.clinic_members(clinic_id,user_id)
);
create table public.medical_record_diagnoses(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null,version_id uuid not null,
 kind text not null check(kind in ('preliminary','confirmed','differential')),
 description text not null check(length(btrim(description)) between 1 and 4000),
 foreign key(clinic_id,version_id) references public.medical_record_versions(clinic_id,id)
);
create table public.medical_record_prescriptions(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null,version_id uuid not null,
 medication text not null,dosage text not null,unit text not null,route text not null,frequency text not null,
 duration text not null,instructions text,prescriber uuid not null,
 check(length(btrim(medication))>0 and length(btrim(dosage))>0 and length(btrim(unit))>0
 and length(btrim(route))>0 and length(btrim(frequency))>0 and length(btrim(duration))>0),
 foreign key(clinic_id,version_id) references public.medical_record_versions(clinic_id,id),
 foreign key(clinic_id,prescriber) references public.clinic_members(clinic_id,user_id)
);
create table public.patient_vitals(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null,version_id uuid not null,
 weight_kg numeric check(weight_kg>0 and weight_kg<'Infinity'::numeric),
 temperature_c numeric check(temperature_c>'-Infinity'::numeric and temperature_c<'Infinity'::numeric),
 heart_rate integer check(heart_rate>0),respiratory_rate integer check(respiratory_rate>0),
 unique(clinic_id,version_id),foreign key(clinic_id,version_id) references public.medical_record_versions(clinic_id,id)
);
create table public.medical_record_attachments(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null,version_id uuid not null,
 path text not null,filename text not null check(length(filename) between 1 and 255),
 category text not null check(category in ('Lab report','X-ray','Ultrasound','Clinical photo','External document')),
 unique(clinic_id,version_id,path),
 foreign key(clinic_id,version_id) references public.medical_record_versions(clinic_id,id)
);
create index medical_object_path on public.medical_record_attachments(path);
do $$
declare t text;
begin
 foreach t in array array['medical_records','medical_record_versions','medical_record_diagnoses','medical_record_prescriptions','patient_vitals','medical_record_attachments'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy vet_reads on public.%I for select to authenticated using (vetpulse_private.member_role(clinic_id)=''VET'')',t);
  execute format('create trigger audit after insert or update or delete on public.%I for each row execute function vetpulse_private.audit_change()',t);
  if t not in ('medical_records','medical_record_versions','patient_vitals') then
   execute format('create index on public.%I(clinic_id,version_id)',t);
  end if;
 end loop;
end $$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('clinical-files','clinical-files',false,10485760,array['application/pdf','image/png','image/jpeg']);
create policy stage_clinical_files on storage.objects for insert to authenticated with check(
 bucket_id='clinical-files' and owner_id=auth.uid()::text and exists(
  select from public.clinic_members m where vetpulse_private.member_role(m.clinic_id)='VET'
  and vetpulse_private.can_write(m.clinic_id) and name ~ ('^'||m.clinic_id::text||'/[0-9a-f-]{36}$')));
create policy read_clinical_files on storage.objects for select to authenticated using(
 bucket_id='clinical-files' and exists(select from public.medical_record_attachments a where a.path=name));

create function public.save_medical_record(tenant uuid,record_key uuid,expected_revision integer,patient uuid,
 appointment uuid,operation text,content jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
 r public.medical_records; visit public.appointments; snapshot uuid; item jsonb;
 new_status text; previous uuid; authorized uuid:=auth.uid(); reason text:=nullif(btrim(content->>'reason'),'');
begin
 if vetpulse_private.member_role(tenant) is distinct from 'VET' or not vetpulse_private.can_write(tenant)
 then raise insufficient_privilege;end if;
 if operation is null or operation not in ('draft','finalize','amend') or content is null or octet_length(content::text)>150000
 then raise exception 'invalid_record';end if;
 if jsonb_typeof(content->'soap') is distinct from 'object'
 or exists(select from jsonb_each(content->'soap') e where jsonb_typeof(e.value)<>'string'
  or length(e.value#>>'{}')>4000
  or e.key not in ('chief_complaint','owner_observations','symptoms','medical_history','current_medications',
   'physical_examination_findings','laboratory_findings','clinical_observations','clinical_assessment','treatment_plan',
   'recommended_investigations','dietary_recommendations','home_care_instructions','additional_instructions'))
 then raise exception 'invalid_record';end if;
 if record_key is null then
  if expected_revision is distinct from 0 or operation='amend' then raise exception 'invalid_record';end if;
  if not exists(select from public.pets where clinic_id=tenant and id=patient and not archived) then raise insufficient_privilege;end if;
  if appointment is not null then
   select * into visit from public.appointments where clinic_id=tenant and id=appointment for update;
   if not found or visit.vet_id<>authorized or visit.pet_id<>patient or visit.status not in ('CHECKED_IN','IN_PROGRESS','COMPLETED')
   then raise insufficient_privilege;end if;
  end if;
  insert into public.medical_records(clinic_id,pet_id,appointment_id,author) values(tenant,patient,appointment,authorized) returning * into r;
 else
  select * into r from public.medical_records where clinic_id=tenant and id=record_key for update;
  if not found or r.author<>authorized then raise insufficient_privilege;end if;
  if r.appointment_id is not null then
   perform from public.appointments where clinic_id=tenant and id=r.appointment_id and vet_id=authorized for update;
   if not found then raise insufficient_privilege;end if;
  end if;
 end if;
 if r.revision is distinct from expected_revision then raise exception 'stale_record';end if;
 if (r.status='DRAFT')=(operation='amend') then raise exception 'invalid_transition';end if;
 if operation='amend' and reason is null then raise exception 'amendment_reason_required';end if;
 if operation<>'draft' and nullif(btrim(content->'soap'->>'chief_complaint'),'') is null then raise exception 'chief_complaint_required';end if;
 new_status:=case operation when 'draft' then 'DRAFT' when 'finalize' then 'FINALIZED' else 'AMENDED' end;
 select id into previous from public.medical_record_versions where clinic_id=tenant and record_id=r.id and revision=r.revision;
 insert into public.medical_record_versions(clinic_id,record_id,revision,author,status,soap,amendment_reason,follow_up)
 values(tenant,r.id,r.revision+1,authorized,new_status,content->'soap',reason,(content->>'follow_up')::date) returning id into snapshot;
 insert into public.patient_vitals(clinic_id,version_id,weight_kg,temperature_c,heart_rate,respiratory_rate)
 values(tenant,snapshot,(content->'vitals'->>'weight_kg')::numeric,(content->'vitals'->>'temperature_c')::numeric,
 (content->'vitals'->>'heart_rate')::integer,(content->'vitals'->>'respiratory_rate')::integer);
 insert into public.medical_record_diagnoses(clinic_id,version_id,kind,description)
 select tenant,snapshot,key,btrim(value) from jsonb_each_text(coalesce(content->'diagnoses','{}')) where btrim(value)<>'';
 for item in select * from jsonb_array_elements(coalesce(content->'prescriptions','[]')) loop
  insert into public.medical_record_prescriptions(clinic_id,version_id,medication,dosage,unit,route,frequency,duration,instructions,prescriber)
  values(tenant,snapshot,item->>'medication',item->>'dosage',item->>'unit',item->>'route',item->>'frequency',item->>'duration',item->>'instructions',authorized);
 end loop;
 for item in select * from jsonb_array_elements(coalesce(content->'attachments','[]')) loop
  if not exists(select from public.medical_record_attachments where clinic_id=tenant and version_id=previous and path=item->>'path')
  and not exists(select from storage.objects where bucket_id='clinical-files' and name=item->>'path'
   and split_part(name,'/',1)=tenant::text and owner_id=authorized::text) then raise insufficient_privilege;end if;
  insert into public.medical_record_attachments(clinic_id,version_id,path,filename,category)
  values(tenant,snapshot,item->>'path',item->>'filename',item->>'category');
 end loop;
 update public.medical_records set revision=r.revision+1,status=new_status,updated_at=clock_timestamp(),
 finalized_at=case when operation='finalize' then clock_timestamp() else finalized_at end where id=r.id;
 return r.id;
end $$;
revoke all on function public.save_medical_record(uuid,uuid,integer,uuid,uuid,text,jsonb) from public,anon,service_role;
grant execute on function public.save_medical_record(uuid,uuid,integer,uuid,uuid,text,jsonb) to authenticated;
