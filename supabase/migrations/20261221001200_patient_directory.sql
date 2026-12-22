-- Directory relationships never create or verify Auth identities.
create table public.pet_owners(
 id uuid primary key default gen_random_uuid(),
 clinic_id uuid not null references public.clinics,
 first_name text not null check(btrim(first_name)<>''),
 last_name text not null check(btrim(last_name)<>''),
 email text check(email is null or email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
 telephone text, secondary_phone text, address text, emergency_contact text,
 channel text check(channel in ('Email','SMS','Telephone')),
 consent boolean not null default false,
 consent_changed_at timestamptz not null default now(),
 photo text, notes text, archived boolean not null default false,
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 unique(clinic_id,id),
 check(not consent or (channel is not null and case when channel='Email' then email is not null else telephone is not null end))
);
create table public.pets(
 id uuid primary key default gen_random_uuid(),
 clinic_id uuid not null references public.clinics,
 name text not null check(btrim(name)<>''),
 species text not null check(btrim(species)<>''),
 breed text, gender text, birth_date date check(birth_date<=current_date),
 estimated_age text, markings text, weight_kg numeric check(weight_kg>0 and weight_kg<'Infinity'::numeric),
 measured_on date check(measured_on<=current_date),
 microchip text, sterilized boolean, allergies text, patient_status text, notes text, photo text,
 archived boolean not null default false,
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 primary_owner_id uuid not null,
 unique(clinic_id,id),
 check(birth_date is null or estimated_age is null),
 check((weight_kg is null)=(measured_on is null))
);
create table public.pet_owner_links(
 id uuid primary key default gen_random_uuid(),
 clinic_id uuid not null references public.clinics,
 pet_id uuid not null,owner_id uuid not null,
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 unique(clinic_id,pet_id,owner_id),
 foreign key(clinic_id,pet_id) references public.pets(clinic_id,id),
 foreign key(clinic_id,owner_id) references public.pet_owners(clinic_id,id)
);
alter table public.pets add foreign key(clinic_id,id,primary_owner_id)
 references public.pet_owner_links(clinic_id,pet_id,owner_id) deferrable initially deferred;
create index owners_by_contact on public.pet_owners(clinic_id,lower(email));
create index owners_by_phone on public.pet_owners(clinic_id,regexp_replace(telephone,'[^0-9]','','g'));
create index owners_by_name on public.pet_owners(clinic_id,archived,last_name,first_name);
create index patients_by_name on public.pets(clinic_id,archived,name);
create index linked_pets on public.pet_owner_links(clinic_id,owner_id);
create index pet_events on public.audit_logs(clinic_id,target_id,created_at desc) where target_table='pets';

do $$
declare t text;
begin
 foreach t in array array['pets','pet_owners','pet_owner_links'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy staff_directory_read on public.%I for select to authenticated using (vetpulse_private.member_role(clinic_id) in (''CLINIC_ADMIN'',''VET'',''RECEPTIONIST''))',t);
  execute format('create trigger set_time before update on public.%I for each row execute function vetpulse_private.touch()',t);
  execute format('create trigger audit after insert or update or delete on public.%I for each row execute function vetpulse_private.audit_change()',t);
 end loop;
end $$;

insert into storage.buckets(id,name,public,allowed_mime_types,file_size_limit)
 values ('directory-photos','directory-photos',false,array['image/jpeg','image/png'],2097152),
 ('patient-documents','patient-documents',false,null,null);
-- Staged uploads can only be attached by the uploader. Documents have no client grants.
create policy stage_directory_photo on storage.objects for insert to authenticated with check(
 bucket_id='directory-photos' and owner_id=auth.uid()::text and exists(
 select from public.clinic_members m where m.user_id=auth.uid()
 and vetpulse_private.member_role(m.clinic_id)='CLINIC_ADMIN' and vetpulse_private.can_write(m.clinic_id)
 and storage.objects.name ~ ('^'||m.clinic_id::text||'/[0-9a-f-]{36}[.](png|jpg)$')));
create policy read_directory_photo on storage.objects for select to authenticated using(
 bucket_id='directory-photos' and (exists(select from public.pet_owners o where o.photo=storage.objects.name)
 or exists(select from public.pets p where p.photo=storage.objects.name)));
create index owner_photo on public.pet_owners(photo) where photo is not null;
create index pet_photo on public.pets(photo) where photo is not null;

create function vetpulse_private.validate_photo(tenant uuid,path text,previous text) returns void
language plpgsql set search_path='' as $$
begin
 if path is not null and path is distinct from previous and
 (split_part(path,'/',1)<>tenant::text or not exists(select from storage.objects where bucket_id='directory-photos'
 and name=path and owner_id=auth.uid()::text)) then raise insufficient_privilege; end if;
end $$;

create function vetpulse_private.save_owner(tenant uuid,details jsonb,allow_match boolean) returns uuid
language plpgsql set search_path='' as $$
declare o public.pet_owners; prior public.pet_owners;
begin
 o:=jsonb_populate_record(null::public.pet_owners,details);
 if o.id is not null then
  select * into prior from public.pet_owners where clinic_id=tenant and id=o.id and not archived for update;
  if not found then raise insufficient_privilege; end if;
  if prior.updated_at is distinct from o.updated_at then raise exception 'stale'; end if;
 end if;
 perform vetpulse_private.validate_photo(tenant,o.photo,prior.photo);
 o.email:=nullif(lower(btrim(o.email)),'');
 o.telephone:=nullif(btrim(o.telephone),'');
 if not coalesce(allow_match,false) and exists(
  select from public.pet_owners e where e.clinic_id=tenant and e.id is distinct from o.id and (
  lower(e.email)=o.email or nullif(regexp_replace(o.telephone,'[^0-9]','','g'),'')=regexp_replace(e.telephone,'[^0-9]','','g')))
 then raise exception 'possible_duplicate'; end if;
 if o.id is null then
  insert into public.pet_owners(clinic_id,first_name,last_name,email,telephone,secondary_phone,address,
  emergency_contact,channel,consent,notes,photo) values(tenant,o.first_name,o.last_name,o.email,o.telephone,
  o.secondary_phone,o.address,o.emergency_contact,o.channel,coalesce(o.consent,false),o.notes,o.photo) returning id into o.id;
 else
  update public.pet_owners set first_name=o.first_name,last_name=o.last_name,email=o.email,telephone=o.telephone,
  secondary_phone=o.secondary_phone,address=o.address,emergency_contact=o.emergency_contact,channel=o.channel,
  consent=o.consent,consent_changed_at=case when (channel,consent) is distinct from (o.channel,o.consent)
    then clock_timestamp() else consent_changed_at end,notes=o.notes,photo=o.photo where id=o.id;
 end if;
 return o.id;
end $$;
revoke all on function vetpulse_private.save_owner(uuid,jsonb,boolean),vetpulse_private.validate_photo(uuid,text,text)
 from public,anon,authenticated,service_role;

create function public.save_directory(tenant uuid,kind text,details jsonb,owners uuid[] default '{}',
 new_owner jsonb default null,allow_match boolean default false) returns uuid
language plpgsql security definer set search_path='' as $$
declare p public.pets; prior public.pets; added uuid;
begin
 if vetpulse_private.member_role(tenant) is distinct from 'CLINIC_ADMIN' or not vetpulse_private.can_write(tenant)
 then raise insufficient_privilege; end if;
 perform from public.clinics where id=tenant for update;
 if kind='owner' then return vetpulse_private.save_owner(tenant,details,allow_match); end if;
 if kind is distinct from 'pet' then raise insufficient_privilege; end if;
 p:=jsonb_populate_record(null::public.pets,details);
 if p.id is not null then
  select * into prior from public.pets where clinic_id=tenant and id=p.id and not archived for update;
  if not found then raise insufficient_privilege; end if;
  if prior.updated_at is distinct from p.updated_at then raise exception 'stale'; end if;
 end if;
 perform vetpulse_private.validate_photo(tenant,p.photo,prior.photo);
 if new_owner is not null then
  added:=vetpulse_private.save_owner(tenant,new_owner-'id',allow_match);
  owners:=array_append(owners,added);
  p.primary_owner_id:=coalesce(p.primary_owner_id,added);
 end if;
 if p.primary_owner_id is null or (p.primary_owner_id=any(owners)) is not true or
 exists(select from unnest(owners) x where not exists(
 select from public.pet_owners o where o.id=x and o.clinic_id=tenant and
 (not o.archived or exists(select from public.pet_owner_links l where l.pet_id=p.id and l.owner_id=o.id))))
 then raise insufficient_privilege; end if;
 if p.id is null then
  insert into public.pets(clinic_id,name,species,breed,gender,birth_date,estimated_age,markings,weight_kg,measured_on,
   microchip,sterilized,allergies,patient_status,notes,photo,primary_owner_id)
  values(tenant,p.name,p.species,p.breed,p.gender,p.birth_date,p.estimated_age,p.markings,p.weight_kg,p.measured_on,
   p.microchip,p.sterilized,p.allergies,p.patient_status,p.notes,p.photo,p.primary_owner_id) returning id into p.id;
 else
  update public.pets set name=p.name,species=p.species,breed=p.breed,gender=p.gender,birth_date=p.birth_date,
  estimated_age=p.estimated_age,markings=p.markings,weight_kg=p.weight_kg,measured_on=p.measured_on,
  microchip=p.microchip,sterilized=p.sterilized,allergies=p.allergies,patient_status=p.patient_status,notes=p.notes,
  photo=p.photo,primary_owner_id=p.primary_owner_id where id=p.id;
  delete from public.pet_owner_links where clinic_id=tenant and pet_id=p.id and not(owner_id=any(owners));
 end if;
 insert into public.pet_owner_links(clinic_id,pet_id,owner_id) select tenant,p.id,x from unnest(owners) x
 on conflict(clinic_id,pet_id,owner_id) do nothing;
 return p.id;
end $$;

create function public.archive_directory(tenant uuid,kind text,record_id uuid,archive boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if vetpulse_private.member_role(tenant) is distinct from 'CLINIC_ADMIN' or not vetpulse_private.can_write(tenant)
 then raise insufficient_privilege; end if;
 perform from public.clinics where id=tenant for update;
 if kind='owner' then update public.pet_owners set archived=archive where clinic_id=tenant and id=record_id;
 elsif kind='pet' then update public.pets set archived=archive where clinic_id=tenant and id=record_id;
 else raise insufficient_privilege; end if;
 if not found then raise insufficient_privilege; end if;
end $$;

create function public.patient_history(tenant uuid,patient uuid) returns table(event text,occurred timestamptz)
language sql stable security definer set search_path='' as $$
 select action,created_at from public.audit_logs where clinic_id=tenant and target_id=patient and target_table='pets'
 and vetpulse_private.member_role(tenant) in ('CLINIC_ADMIN','VET','RECEPTIONIST') order by created_at desc,id desc
$$;
revoke all on function public.save_directory(uuid,text,jsonb,uuid[],jsonb,boolean),
 public.archive_directory(uuid,text,uuid,boolean),public.patient_history(uuid,uuid) from public,anon,service_role;
grant execute on function public.save_directory(uuid,text,jsonb,uuid[],jsonb,boolean),
 public.archive_directory(uuid,text,uuid,boolean),public.patient_history(uuid,uuid) to authenticated;
