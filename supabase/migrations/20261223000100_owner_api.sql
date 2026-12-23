-- Owner accounts are provisioned through trusted administration. Each grant binds
-- one exact directory link. Removing and recreating that link cannot restore access.
create table vetpulse_private.owner_grants(
 id uuid primary key default gen_random_uuid(), clinic_id uuid not null references public.clinics,
 user_id uuid not null references public.profiles, link_id uuid not null references public.pet_owner_links on delete cascade,
 evidence text not null check(length(trim(evidence)) between 1 and 200),
 verified_by uuid not null references public.profiles, verified_at timestamptz not null default clock_timestamp(),
 unique(link_id)
);
create table vetpulse_private.owner_settings(
 id uuid primary key references public.profiles, display_name text not null default '',
 push boolean not null default false, updated_at timestamptz not null default clock_timestamp()
);
create table vetpulse_private.owner_devices(
 id uuid primary key,user_id uuid not null references public.profiles,platform text not null check(platform in ('ios','android')),
 token text not null,active boolean not null,updated_at timestamptz not null default clock_timestamp()
);
create unique index unique_device_token on vetpulse_private.owner_devices(md5(token));
create table vetpulse_private.owner_releases(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null,pet_id uuid not null,
 kind text not null check(kind in ('medicalRecords','vaccinations')),source_id uuid not null,
 revision int not null,summary text not null check(length(trim(summary)) between 1 and 2000),
 approved_by uuid not null references public.profiles,updated_at timestamptz not null default clock_timestamp(),
 foreign key(clinic_id,pet_id) references public.pets(clinic_id,id),unique(kind,source_id)
);
create table vetpulse_private.owner_requests(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null,pet_id uuid not null,owner_id uuid not null,
 user_id uuid not null references public.profiles,vet_id uuid not null,type_id uuid not null,
 starts_at timestamptz not null,reason text not null,status text not null default 'PENDING',
 appointment_id uuid,updated_at timestamptz not null default clock_timestamp(),
 foreign key(clinic_id,pet_id) references public.pets(clinic_id,id),
 foreign key(clinic_id,owner_id) references public.pet_owners(clinic_id,id),
 foreign key(clinic_id,vet_id) references public.clinic_members(clinic_id,user_id),
 foreign key(clinic_id,type_id) references public.appointment_types(clinic_id,id),
 foreign key(clinic_id,appointment_id) references public.appointments(clinic_id,id)
);
create unique index pending_slot on vetpulse_private.owner_requests(pet_id,starts_at) where status='PENDING';
create table vetpulse_private.owner_receipts(
 user_id uuid references public.profiles, key uuid, fingerprint bytea not null, result jsonb not null,
 created_at timestamptz default now(),primary key(user_id,key)
);
create table vetpulse_private.owner_limits(user_id uuid primary key references public.profiles,minute timestamptz,hits int);
do $$
declare t text;
begin
 foreach t in array array['owner_grants','owner_settings','owner_devices','owner_releases','owner_requests','owner_receipts','owner_limits'] loop
 execute format('alter table vetpulse_private.%I enable row level security',t);
 execute format('revoke all on vetpulse_private.%I from public,anon,authenticated,service_role',t);
 if t not in ('owner_receipts','owner_limits') then
 execute format('create trigger audit after insert or update or delete on vetpulse_private.%I for each row execute function vetpulse_private.audit_change()',t);
 end if;
 end loop;
end $$;

create view vetpulse_private.owner_scope as
 select g.user_id,l.clinic_id,l.pet_id,l.owner_id,g.verified_at
 from vetpulse_private.owner_grants g join public.pet_owner_links l on l.id=g.link_id and l.clinic_id=g.clinic_id
 join public.pet_owners o on o.id=l.owner_id and o.clinic_id=l.clinic_id and not o.archived;
revoke all on vetpulse_private.owner_scope from public,anon,authenticated,service_role;

-- One entitlement predicate shared with staff operations.
create or replace function vetpulse_private.can_write(tenant uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select vetpulse_private.member_role(tenant) is not null and vetpulse_private.notification_eligible(tenant)
$$;

create function public.activate_owner(account uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not vetpulse_private.is_super() or not exists(select from auth.users where id=account and invited_at is not null
 and email_confirmed_at is not null and deleted_at is null and (banned_until is null or banned_until<=now()))
 then raise insufficient_privilege;end if;
 update public.profiles set is_owner=true where id=account and enabled;
 if not found then raise insufficient_privilege;end if;
end $$;
revoke all on function public.activate_owner(uuid) from public,anon,service_role;
grant execute on function public.activate_owner(uuid) to authenticated;

create function public.verify_owner_link(tenant uuid,account uuid,link uuid,proof text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if vetpulse_private.member_role(tenant) is distinct from 'CLINIC_ADMIN' then raise insufficient_privilege; end if;
 -- Revocation remains available even during read-only periods.
 if proof is null then
 delete from vetpulse_private.owner_grants where clinic_id=tenant and link_id=link and user_id=account;
 return;
 end if;
 if not vetpulse_private.can_write(tenant) or not exists(
 select from public.profiles p join auth.users u on u.id=p.id where p.id=account and p.is_owner and p.enabled
 and u.email_confirmed_at is not null and u.deleted_at is null)
 or not exists(select from public.pet_owner_links l join public.pets p on p.id=l.pet_id
 join public.pet_owners o on o.id=l.owner_id where l.id=link and l.clinic_id=tenant and not p.archived and not o.archived)
 then raise insufficient_privilege;end if;
 insert into vetpulse_private.owner_grants(clinic_id,user_id,link_id,evidence,verified_by)
 values(tenant,account,link,proof,auth.uid());
 insert into vetpulse_private.owner_settings(id) values(account) on conflict do nothing;
end $$;

create function public.release_owner_summary(tenant uuid,category text,source uuid,version_no int,content text)
returns void language plpgsql security definer set search_path='' as $$
declare patient uuid;
begin
 if vetpulse_private.member_role(tenant) is distinct from 'VET' or not vetpulse_private.can_write(tenant)
 then raise insufficient_privilege;end if;
 if content is null then
 delete from vetpulse_private.owner_releases where clinic_id=tenant and kind=category and source_id=source;
 return;
 end if;
 if category='medicalRecords' then
 select pet_id into strict patient from public.medical_records where id=source and clinic_id=tenant and revision=version_no and status<>'DRAFT';
 elsif category='vaccinations' then
 select pet_id into strict patient from public.pet_vaccinations where id=source and clinic_id=tenant and revision=version_no and revision>0;
 else raise invalid_parameter_value;end if;
 insert into vetpulse_private.owner_releases(clinic_id,pet_id,kind,source_id,revision,summary,approved_by)
 values(tenant,patient,category,source,version_no,content,auth.uid())
 on conflict(kind,source_id) do update set revision=version_no,summary=content,approved_by=auth.uid(),updated_at=clock_timestamp();
end $$;

create function public.pending_owner_requests(tenant uuid)
returns table(id uuid,pet_id uuid,vet_id uuid,type_id uuid,starts_at timestamptz,reason text)
language sql stable security definer set search_path='' as $$
 select id,pet_id,vet_id,type_id,starts_at,reason from vetpulse_private.owner_requests
 where clinic_id=tenant and status='PENDING' and vetpulse_private.member_role(tenant) in ('CLINIC_ADMIN','RECEPTIONIST')
$$;
create function public.review_owner_request(tenant uuid,request uuid,approve boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare r vetpulse_private.owner_requests; booking uuid;
begin
 perform from public.clinics where id=tenant for update;
 if coalesce(vetpulse_private.member_role(tenant),'') not in ('CLINIC_ADMIN','RECEPTIONIST') or not vetpulse_private.can_write(tenant)
 then raise insufficient_privilege;end if;
 select * into strict r from vetpulse_private.owner_requests where id=request and clinic_id=tenant and status='PENDING' for update;
 if approve then
 if r.starts_at<=now() or not exists(select from vetpulse_private.owner_scope s join public.profiles p on p.id=s.user_id
 where s.user_id=r.user_id and s.pet_id=r.pet_id and s.owner_id=r.owner_id and s.clinic_id=tenant and p.enabled and p.is_owner)
 then raise insufficient_privilege;end if;
 booking:=public.book_appointment(tenant,jsonb_build_object('pet_id',r.pet_id,'owner_id',r.owner_id,'vet_id',r.vet_id,
 'type_id',r.type_id,'reason',r.reason,'priority','Normal','local_start',r.starts_at at time zone
 (select time_zone from public.clinic_settings where clinic_id=tenant)));
 if (select starts_at from public.appointments where id=booking)<>r.starts_at then raise invalid_parameter_value;end if;
 end if;
 update vetpulse_private.owner_requests set status=case when approve then 'APPROVED' else 'DECLINED' end,
 appointment_id=booking,updated_at=clock_timestamp() where id=request;
 return booking;
end $$;
revoke all on function public.verify_owner_link(uuid,uuid,uuid,text),public.release_owner_summary(uuid,text,uuid,int,text),
 public.pending_owner_requests(uuid),public.review_owner_request(uuid,uuid,boolean) from public,anon,service_role;
grant execute on function public.verify_owner_link(uuid,uuid,uuid,text),public.release_owner_summary(uuid,text,uuid,int,text),
 public.pending_owner_requests(uuid),public.review_owner_request(uuid,uuid,boolean) to authenticated;

-- The owner projection deliberately never selects composite source rows.
create function vetpulse_private.owner_read(op text,target uuid,q jsonb)
returns jsonb language sql stable set search_path='' as $$
with scope as materialized (select * from vetpulse_private.owner_scope where user_id=auth.uid()),
 threads as (
 select c.* from public.conversations c join scope s using(clinic_id,owner_id,pet_id)
 where c.channel='IN_APP' and c.status<>'ARCHIVED'
 ), rows(id,clinic_id,stamp,fields) as (
 select distinct c.id,c.id,greatest(c.updated_at,t.updated_at),jsonb_build_object('name',c.name,'timeZone',t.time_zone)
 from scope s join public.clinics c on c.id=s.clinic_id join public.clinic_settings t on t.clinic_id=c.id where op='hospitals'
 union all
 select distinct p.id,p.clinic_id,p.updated_at,jsonb_build_object('name',p.name,'species',p.species,'archived',p.archived)
 from public.pets p join scope s on p.id=s.pet_id and p.clinic_id=s.clinic_id where op in ('pet','pets')
 union all
 select distinct r.id,r.clinic_id,r.updated_at,jsonb_build_object('petId',r.pet_id,'summary',r.summary)
 from vetpulse_private.owner_releases r join scope s using(clinic_id,pet_id)
 where r.kind=op and r.pet_id=target and (
 (op='medicalRecords' and exists(select from public.medical_records m where m.id=r.source_id and m.revision=r.revision and m.status<>'DRAFT'))
 or (op='vaccinations' and exists(select from public.pet_vaccinations v where v.id=r.source_id and v.revision=r.revision)))
 union all
 select a.id,a.clinic_id,a.updated_at,jsonb_build_object('petId',a.pet_id,'startsAt',a.starts_at,'endsAt',a.ends_at,'status',a.status)
 from public.appointments a join scope s using(clinic_id,pet_id,owner_id) where op in ('appointment','appointments')
 union all
 select n.id,n.clinic_id,n.updated_at,jsonb_build_object('petId',n.pet_id,'dueOn',n.due_on)
 from public.notification_queue n join scope s using(clinic_id,pet_id,owner_id)
 where op='notifications' and not n.mock_test and n.status in ('SENT','DELIVERED')
 union all
 select id,clinic_id,updated_at,jsonb_build_object('petId',pet_id,'status',status) from threads where op='conversations'
 union all
 select m.id,m.clinic_id,m.created_at,jsonb_build_object('body',m.body,'kind',m.kind)
 from public.messages m join threads t on m.conversation_id=t.id and m.clinic_id=t.clinic_id
 where op='messages' and t.id=target and (m.kind='INBOUND' or (m.kind='OUTBOUND' and m.delivery in ('SENT','DELIVERED')))
 ), args as (
 select coalesce((q->>'limit')::int,25) as n,coalesce(q->>'sort','asc')='desc' as backwards,
 split_part(q->>'cursor','|',1)::timestamptz as ts,split_part(q->>'cursor','|',2)::uuid as last_id
 ), page as (
 select fields||jsonb_build_object('id',id,'clinicId',clinic_id,'updatedAt',stamp) as item,
 to_jsonb(stamp)#>>'{}' || '|' || id::text as cursor_value,
 row_number() over w as pos,n from rows cross join args
 where (op not in ('pet','appointment') or id=target)
 and (not q?'clinicId' or clinic_id=(q->>'clinicId')::uuid)
 and (not q?'since' or stamp>=(q->>'since')::timestamptz)
 and (ts is null or case when backwards then (stamp,id)<(ts,last_id) else (stamp,id)>(ts,last_id) end)
 window w as (order by case when backwards then stamp end desc,case when backwards then id end desc,stamp,id)
 order by pos limit (select n+1 from args)
 )
 select case when op in ('pet','appointment') then (select item from page limit 1) else
 jsonb_build_object('items',coalesce(jsonb_agg(item order by pos) filter(where pos<=n),'[]'),
 'nextCursor',case when count(*)>max(n) then max(cursor_value) filter(where pos=n) end) end from page
$$;
revoke all on function vetpulse_private.owner_read(text,uuid,jsonb) from public,anon,authenticated,service_role;

create function vetpulse_private.request_visit(tenant uuid,patient uuid,contact uuid,q jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare v uuid:=(q->>'vetId')::uuid; typ uuid:=(q->>'typeId')::uuid; s timestamptz:=(q->>'startsAt')::timestamptz;
 e timestamptz; z text; r vetpulse_private.owner_requests;
begin
 select time_zone into strict z from public.clinic_settings where clinic_id=tenant;
 select s+make_interval(mins=>minutes) into e from public.appointment_types where clinic_id=tenant and id=typ;
 if e is null or s<=now() or s<>date_trunc('minute',s) or (s at time zone z) at time zone z<>s
 or not exists(select from public.clinic_members m join public.profiles p on p.id=m.user_id join auth.users u on u.id=p.id
 where m.clinic_id=tenant and m.user_id=v and m.role='VET' and m.active and p.enabled and u.deleted_at is null
 and (u.banned_until is null or u.banned_until<=now()))
 or not vetpulse_private.in_hours(tenant,v,s,e,z)
 or exists(select from public.appointments a where a.clinic_id=tenant and (a.pet_id=patient or a.vet_id=v)
 and a.status not in ('CANCELLED','NO_SHOW') and a.starts_at<e and a.ends_at>s)
 then return null;end if;
 insert into vetpulse_private.owner_requests(clinic_id,pet_id,owner_id,user_id,vet_id,type_id,starts_at,reason)
 values(tenant,patient,contact,auth.uid(),v,typ,s,q->>'reason') returning * into r;
 return jsonb_build_object('id',r.id,'clinicId',tenant,'petId',patient,'status',r.status,'updatedAt',r.updated_at);
end $$;
revoke all on function vetpulse_private.request_visit(uuid,uuid,uuid,jsonb) from public,anon,authenticated,service_role;

-- Only the Edge Function supplies authenticated identity and validated input.
create function public.owner_api_v1(actor uuid,session_ref uuid,op text,target uuid,q jsonb,request_key uuid)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
 minute_start timestamptz:=date_trunc('minute',statement_timestamp()); hits_now int;
 tenant uuid; contact uuid; patient uuid; result jsonb; prefs vetpulse_private.owner_settings;
 msg public.messages; device vetpulse_private.owner_devices; saved vetpulse_private.owner_receipts;
 fingerprint_now bytea; writing boolean:=op in ('updateProfile','updatePreferences','registerDevice','removeDevice','sendMessage','requestAppointment');
begin
 perform set_config('request.jwt.claim.sub',actor::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'session_id',session_ref)::text,true);
 if not vetpulse_private.enabled() or not exists(select from public.profiles p join auth.users u on u.id=p.id
 where p.id=actor and p.is_owner and u.email_confirmed_at is not null)
 then return '{"error":"forbidden"}';end if;
 insert into vetpulse_private.owner_limits as l values(actor,minute_start,1)
 on conflict(user_id) do update set minute=minute_start,hits=case when l.minute=minute_start then l.hits+1 else 1 end
 returning hits into hits_now;
 if hits_now>60 then return '{"error":"rate_limited"}';end if;
 if not exists(select from vetpulse_private.owner_scope where user_id=actor) then return '{"error":"forbidden"}';end if;
 if op in ('vaccinations','medicalRecords','requestAppointment') then
 patient:=case when op='requestAppointment' then (q->>'petId')::uuid else target end;
 select s.clinic_id,s.owner_id into tenant,contact from vetpulse_private.owner_scope s join public.pets p on p.id=s.pet_id
 where s.user_id=actor and s.pet_id=patient and (not writing or not p.archived) order by s.verified_at,s.owner_id limit 1;
 if not found then return '{"error":"not_found"}';end if;
 elsif op in ('messages','sendMessage') then
 select c.clinic_id into tenant from public.conversations c join vetpulse_private.owner_scope s using(clinic_id,pet_id,owner_id)
 join public.pets p on p.id=c.pet_id
 where s.user_id=actor and c.id=target and c.channel='IN_APP' and c.status<>'ARCHIVED'
 and (not writing or (not p.archived and c.status in ('OPEN','PENDING'))) for update of c;
 if not found then return '{"error":"not_found"}';end if;
 end if;
 if writing then
 if request_key is null then return '{"error":"invalid_request"}';end if;
 if tenant is not null then
 perform from public.clinics where id=tenant for update;
 if not vetpulse_private.notification_eligible(tenant) then return '{"error":"forbidden"}';end if;
 end if;
 fingerprint_now:=sha256(convert_to(jsonb_build_array(op,target,q,contact)::text,'UTF8'));
 select * into saved from vetpulse_private.owner_receipts where user_id=actor and key=request_key;
 if found then
 if saved.fingerprint<>fingerprint_now then return '{"error":"conflict"}';end if;
 return jsonb_build_object('data',saved.result);
 end if;
 end if;
 begin
 if op in ('profile','preferences','updateProfile','updatePreferences') then
 select * into strict prefs from vetpulse_private.owner_settings where id=actor for update;
 if writing then
 if prefs.updated_at is distinct from (q->>'updatedAt')::timestamptz then return '{"error":"conflict"}';end if;
 update vetpulse_private.owner_settings set display_name=coalesce(q->>'displayName',display_name),
 push=coalesce((q->>'push')::boolean,push),updated_at=clock_timestamp() where id=actor returning * into prefs;
 end if;
 result:=jsonb_build_object('updatedAt',prefs.updated_at) || case when op in ('profile','updateProfile')
 then jsonb_build_object('displayName',prefs.display_name) else jsonb_build_object('push',prefs.push) end;
 elsif op='bookingOptions' then
 if not exists(select from vetpulse_private.owner_scope where user_id=actor and clinic_id=target)
 then return '{"error":"not_found"}';end if;
 result:=jsonb_build_object('types',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'minutes',minutes) order by name)
 from public.appointment_types where clinic_id=target),'[]'),
 'vets',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name) order by p.display_name)
 from public.clinic_members m join public.profiles p on p.id=m.user_id join auth.users u on u.id=p.id
 where m.clinic_id=target and m.role='VET' and m.active and p.enabled and u.deleted_at is null
 and (u.banned_until is null or u.banned_until<=now())),'[]'));
 elsif op='registerDevice' then
 insert into vetpulse_private.owner_devices as d(id,user_id,platform,token,active)
 select (q->>'id')::uuid,actor,q->>'platform',q->>'token',(q->>'active')::boolean
 where not q?'updatedAt' or exists(select from vetpulse_private.owner_devices where user_id=actor and id=(q->>'id')::uuid)
 on conflict(id) do update set token=excluded.token,active=excluded.active,updated_at=clock_timestamp()
 where d.user_id=actor and d.updated_at=(q->>'updatedAt')::timestamptz and d.platform=excluded.platform
 returning * into device;
 if not found then return '{"error":"conflict"}';end if;
 result:=jsonb_build_object('id',device.id,'active',device.active,'updatedAt',device.updated_at);
 elsif op='removeDevice' then
 delete from vetpulse_private.owner_devices where id=target and user_id=actor and updated_at=(q->>'updatedAt')::timestamptz;
 if not found then return '{"error":"conflict"}';end if;
 result:=jsonb_build_object('id',target);
 elsif op='sendMessage' then
 insert into public.messages(clinic_id,conversation_id,kind,body) values(tenant,target,'INBOUND',q->>'body') returning * into msg;
 insert into public.audit_logs(clinic_id,actor_id,action,target_table,target_id) values(tenant,actor,'INSERT','owner_messages',msg.id);
 result:=jsonb_build_object('id',msg.id,'clinicId',tenant,'kind',msg.kind,'body',msg.body,'updatedAt',msg.created_at);
 elsif op='requestAppointment' then
 result:=vetpulse_private.request_visit(tenant,patient,contact,q);
 if result is null then return '{"error":"conflict"}';end if;
 else
 result:=vetpulse_private.owner_read(op,target,q);
 if result is null then return '{"error":"not_found"}';end if;
 end if;
 if writing then
 insert into vetpulse_private.owner_receipts(user_id,key,fingerprint,result) values(actor,request_key,fingerprint_now,result);
 end if;
 return jsonb_build_object('data',result);
 exception when unique_violation then return '{"error":"conflict"}';
 when invalid_datetime_format or datetime_field_overflow or invalid_text_representation then return '{"error":"invalid_request"}';
 end;
end $$;
revoke all on function public.owner_api_v1(uuid,uuid,text,uuid,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.owner_api_v1(uuid,uuid,text,uuid,jsonb,uuid) to service_role;
