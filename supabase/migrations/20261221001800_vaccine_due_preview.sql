alter table public.vaccination_schedules add origin uuid;
alter table public.vaccination_schedules add foreign key(clinic_id,origin,pet_id,vaccine_id) references public.pet_vaccinations(clinic_id,id,pet_id,vaccine_id);
update public.vaccination_schedules set origin=administration where generated;
drop index public.one_generated_due;
create unique index one_generated_origin on public.vaccination_schedules(clinic_id,origin) where generated;
create function public.vaccine_due_preview(tenant uuid,vaccine uuid,administered date) returns date
language sql stable security invoker set search_path='' as $$
 select case when approved_by is not null and interval_count is not null
 then (administered+(interval_count::text||' '||interval_unit)::interval)::date end
 from public.vaccine_catalog where clinic_id=tenant and id=vaccine
$$;
revoke all on function public.vaccine_due_preview(uuid,uuid,date) from public,anon,service_role;
grant execute on function public.vaccine_due_preview(uuid,uuid,date) to authenticated;
create or replace function public.vaccine_record_save(tenant uuid,details jsonb) returns uuid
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
  update public.vaccination_schedules set state='COMPLETED',administration=r.id
   where clinic_id=tenant and id=task and pet_id=r.pet_id and vaccine_id=r.vaccine_id and state='SCHEDULED' and origin is distinct from r.id;
  if not found then raise insufficient_privilege;end if;
 end if;
 if v.next_due is null then
  update public.vaccination_schedules set state='CANCELLED'
   where clinic_id=tenant and origin=r.id and generated and state='SCHEDULED';
 else
  insert into public.vaccination_schedules(clinic_id,pet_id,vaccine_id,due_on,origin,generated)
  values(tenant,r.pet_id,r.vaccine_id,v.next_due,r.id,true)
  on conflict(clinic_id,origin) where generated do update set due_on=excluded.due_on
  where vaccination_schedules.state='SCHEDULED';
 end if;
 return r.id;
end $$;
