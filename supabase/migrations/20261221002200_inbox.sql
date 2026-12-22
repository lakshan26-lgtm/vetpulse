create table public.conversations(
 id uuid primary key default gen_random_uuid(), clinic_id uuid not null references public.clinics,
 owner_id uuid,pet_id uuid,unmatched_sender text,
 channel text not null check(channel in ('EMAIL','SMS','WHATSAPP','IN_APP')),
 status text not null default 'OPEN' check(status in ('OPEN','PENDING','RESOLVED','ARCHIVED')),
 assigned_to uuid,created_at timestamptz not null default now(),updated_at timestamptz not null default clock_timestamp(),
 unique(clinic_id,id),check((owner_id is null)=(unmatched_sender is not null)),check(owner_id is not null or pet_id is null),
 foreign key(clinic_id,owner_id) references public.pet_owners(clinic_id,id),
 foreign key(clinic_id,pet_id) references public.pets(clinic_id,id),
 foreign key(clinic_id,assigned_to) references public.clinic_members(clinic_id,user_id)
);
create index inbox_recent on public.conversations(clinic_id,updated_at desc);
create index inbox_matching on public.conversations(clinic_id,owner_id,channel,pet_id);
create table public.conversation_participants(
 clinic_id uuid not null, conversation_id uuid not null, user_id uuid not null, joined_at timestamptz default now(),
 primary key(clinic_id,conversation_id,user_id),
 foreign key(clinic_id,conversation_id) references public.conversations(clinic_id,id),
 foreign key(clinic_id,user_id) references public.clinic_members(clinic_id,user_id)
);
create table public.conversation_assignments(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null,conversation_id uuid not null,
 actor uuid not null,assigned_to uuid,created_at timestamptz not null default clock_timestamp(),
 foreign key(clinic_id,conversation_id) references public.conversations(clinic_id,id),
 foreign key(clinic_id,actor) references public.clinic_members(clinic_id,user_id),
 foreign key(clinic_id,assigned_to) references public.clinic_members(clinic_id,user_id)
);
create table public.messages(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null,conversation_id uuid not null,
 actor uuid,kind text not null check(kind in ('INBOUND','OUTBOUND','NOTE','ACTIVITY')),
 body text not null check(length(body) between 1 and 4000),provider_id text,
 delivery text check(delivery in ('QUEUED','SENDING','FAILED','SENT','DELIVERED')),
 attempt int not null default 0,lease timestamptz,request_id uuid,created_at timestamptz not null default clock_timestamp(),
 unique(clinic_id,id),unique(clinic_id,provider_id),unique(clinic_id,actor,request_id),
 check((kind='OUTBOUND')=(delivery is not null)),
 foreign key(clinic_id,conversation_id) references public.conversations(clinic_id,id),
 foreign key(clinic_id,actor) references public.clinic_members(clinic_id,user_id)
);
create index message_thread on public.messages(clinic_id,conversation_id,created_at);
create index message_worker on public.messages(created_at) where delivery in ('QUEUED','SENDING');
create table public.message_attachments(
 clinic_id uuid not null,message_id uuid primary key,path text not null unique,
 foreign key(clinic_id,message_id) references public.messages(clinic_id,id)
);
create table public.message_read_receipts(
 clinic_id uuid not null,message_id uuid not null,user_id uuid not null,read_at timestamptz default now(),
 primary key(clinic_id,user_id,message_id),
 foreign key(clinic_id,message_id) references public.messages(clinic_id,id),
 foreign key(clinic_id,user_id) references public.clinic_members(clinic_id,user_id)
);
create table public.message_delivery_events(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null,message_id uuid not null,
 outcome text not null,created_at timestamptz default clock_timestamp(),
 foreign key(clinic_id,message_id) references public.messages(clinic_id,id)
);
create index delivery_history on public.message_delivery_events(clinic_id,message_id);
do $$
declare t text;
begin
 foreach t in array array['conversations','conversation_participants','conversation_assignments','messages','message_attachments','message_read_receipts','message_delivery_events'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy inbox_read on public.%I for select to authenticated using (vetpulse_private.member_role(clinic_id) in (''CLINIC_ADMIN'',''VET'',''RECEPTIONIST''))',t);
 end loop;
end $$;
create policy own_receipts on public.message_read_receipts as restrictive for select to authenticated using(user_id=auth.uid());
alter publication supabase_realtime add table public.conversations;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('inbox-files','inbox-files',false,5242880,array['image/png','image/jpeg','application/pdf']);
create policy inbox_upload on storage.objects for insert to authenticated with check(
 bucket_id='inbox-files' and owner_id=auth.uid()::text and
 name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg|pdf)$'
 and vetpulse_private.can_write(split_part(name,'/',1)::uuid));
create policy inbox_download on storage.objects for select to authenticated using(
 bucket_id='inbox-files' and exists(select from public.message_attachments where path=name));

create function public.inbox_staff(tenant uuid) returns table(staff uuid,label text)
language sql stable security definer set search_path='' as $$
 select m.user_id,p.display_name from public.clinic_members m join public.profiles p on p.id=m.user_id
 where m.clinic_id=tenant and m.active and p.enabled and not m.invited and vetpulse_private.member_role(tenant) is not null
$$;

-- Recheck consent, current destination, quiet hours and patient relationship at dispatch.
create function vetpulse_private.inbox_destination(c public.conversations) returns text
language sql stable set search_path='' as $$
 select case c.channel when 'EMAIL' then nullif(trim(o.email),'') else nullif(trim(o.telephone),'') end
 from public.pet_owners o join public.notification_preferences p using(clinic_id)
 join public.clinic_settings s using(clinic_id)
 cross join lateral(select (statement_timestamp() at time zone s.time_zone)::time as wall) w
 where o.clinic_id=c.clinic_id and o.id=c.owner_id and p.owner_id=o.id and o.consent and not o.archived
 and p.channel=c.channel and p.opt_in and p.preferred and c.status in ('OPEN','PENDING')
 and (p.quiet_start is null or p.quiet_start=p.quiet_end or case when p.quiet_start<p.quiet_end then wall<p.quiet_start or wall>=p.quiet_end
 else wall>=p.quiet_end and wall<p.quiet_start end)
 and (c.pet_id is null or exists(select from public.pet_owner_links l join public.pets a on a.clinic_id=l.clinic_id and a.id=l.pet_id
 where l.clinic_id=c.clinic_id and l.owner_id=o.id and l.pet_id=c.pet_id and not a.archived))
$$;

create function vetpulse_private.inbox_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.conversations set updated_at=clock_timestamp() where id=new.conversation_id;
 if new.delivery is not null then
  insert into public.message_delivery_events(clinic_id,message_id,outcome) values(new.clinic_id,new.id,new.delivery);
 end if;
 insert into public.audit_logs(clinic_id,actor_id,action,target_table,target_id)
 values(new.clinic_id,case when tg_op='INSERT' then new.actor else auth.uid() end,tg_op,'messages',new.id);
 return new;
end $$;
create trigger inbox_change after insert or update of delivery on public.messages for each row execute function vetpulse_private.inbox_event();

create function public.inbox_action(tenant uuid,operation text,payload jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare c public.conversations; me uuid:=auth.uid(); target uuid:=(payload->>'staff')::uuid;
 msg uuid; note text:=trim(payload->>'body'); file_path text:=payload->>'path'; activity text;
begin
 if not vetpulse_private.can_write(tenant) then raise insufficient_privilege; end if;
 if operation='start' then
  insert into public.conversations(clinic_id,owner_id,pet_id,channel)
  select tenant,o.id,(payload->>'pet')::uuid,payload->>'channel' from public.pet_owners o
  where o.clinic_id=tenant and o.id=(payload->>'owner')::uuid and not o.archived
  and (payload->>'pet' is null or exists(select from public.pet_owner_links l join public.pets a on a.clinic_id=l.clinic_id and a.id=l.pet_id
   where l.clinic_id=tenant and l.owner_id=o.id and l.pet_id=(payload->>'pet')::uuid and not a.archived))
  returning * into strict c;
  activity:='Started conversation';
 else
  select * into strict c from public.conversations where clinic_id=tenant and id=(payload->>'thread')::uuid for update;
  case operation
  when 'read' then
   insert into public.message_read_receipts(clinic_id,message_id,user_id)
   select tenant,id,me from public.messages where conversation_id=c.id and kind='INBOUND' and payload->'seen' ? id::text on conflict do nothing;
   return c.id;
  when 'assign' then
   if target is not null then
    select 'Assigned to '||label into strict activity from public.inbox_staff(tenant) where staff=target;
    insert into public.conversation_participants values(tenant,c.id,target,now()) on conflict do nothing;
   else activity:='Removed assignment'; end if;
   update public.conversations set assigned_to=target where id=c.id;
   insert into public.conversation_assignments(clinic_id,conversation_id,actor,assigned_to) values(tenant,c.id,me,target);
  when 'status' then
   update public.conversations set status=payload->>'status' where id=c.id;
   activity:='Status changed to '||(payload->>'status');
  when 'retry' then
   if vetpulse_private.inbox_destination(c) is null then raise exception 'delivery_blocked'; end if;
   update public.messages set delivery='QUEUED' where conversation_id=c.id and id=(payload->>'message')::uuid and delivery='FAILED'
    returning id into strict msg;
   activity:='Retried delivery';
  when 'send','note' then
   if c.status='ARCHIVED' or nullif(note,'') is null then raise exception 'invalid_message'; end if;
   if operation='send' then
    if vetpulse_private.inbox_destination(c) is null then raise exception 'delivery_blocked'; end if;
    if c.channel='SMS' and (length(note)>160 or file_path is not null) or c.channel='WHATSAPP' and length(note)>1024 then raise exception 'invalid_format'; end if;
   elsif file_path is not null then raise exception 'note_text_only'; end if;
   insert into public.messages(clinic_id,conversation_id,actor,kind,body,delivery,request_id)
   values(tenant,c.id,me,case operation when 'send' then 'OUTBOUND' else 'NOTE' end,note,
     case when operation='send' then 'QUEUED' end,(payload->>'request')::uuid)
   on conflict(clinic_id,actor,request_id) do nothing returning id into msg;
   if msg is not null and file_path is not null then
    insert into public.message_attachments select tenant,msg,name from storage.objects
    where bucket_id='inbox-files' and name=file_path and owner_id=me::text and split_part(name,'/',1)=tenant::text
    and (metadata->>'size')::bigint between 1 and 5242880 and metadata->>'mimetype'=case split_part(name,'.',2)
      when 'png' then 'image/png' when 'jpg' then 'image/jpeg' when 'pdf' then 'application/pdf' end;
    if not found then raise exception 'invalid_attachment'; end if;
   end if;
  else raise insufficient_privilege;
  end case;
 end if;
 insert into public.conversation_participants values(tenant,c.id,me,now()) on conflict do nothing;
 if activity is not null then
  insert into public.messages(clinic_id,conversation_id,actor,kind,body) values(tenant,c.id,me,'ACTIVITY',activity);
 end if;
 return c.id;
end $$;

create function public.inbox_receive(event jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare tenant uuid:=(event->>'clinic')::uuid; ch text:=event->>'channel'; sender text:=trim(event->>'sender');
 external_id text:='mock:'||ch||':'||(event->>'id'); matched uuid; thread uuid; patient uuid:=(event->>'pet')::uuid;
begin
 if not vetpulse_private.notification_eligible(tenant) or nullif(sender,'') is null or external_id is null then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(hashtextextended(tenant::text,14));
 select conversation_id into thread from public.messages where clinic_id=tenant and provider_id=external_id;
 if found then return thread;end if;
 -- A signed, verified owner assertion AND the current contact must agree.
 select id into matched from public.pet_owners where clinic_id=tenant and not archived and id=(event->>'verifiedOwner')::uuid
 and case when ch='EMAIL' then lower(trim(email))=lower(sender) when ch in ('SMS','WHATSAPP') then telephone=sender else false end;
 if matched is null or not exists(select from public.pet_owner_links where clinic_id=tenant and owner_id=matched and pet_id=patient) then patient:=null;end if;
 select id into thread from public.conversations where clinic_id=tenant and owner_id=matched and channel=ch
 and pet_id is not distinct from patient and status in ('OPEN','PENDING') order by updated_at desc limit 1 for update;
 if thread is null then
  insert into public.conversations(clinic_id,owner_id,pet_id,channel,unmatched_sender)
  values(tenant,matched,patient,ch,case when matched is null then sender end) returning id into thread;
 else update public.conversations set status='OPEN' where id=thread;end if;
 insert into public.messages(clinic_id,conversation_id,kind,body,provider_id)
 values(tenant,thread,'INBOUND',event->>'body',external_id);
 return thread;
end $$;

create function public.inbox_claim() returns jsonb
language plpgsql security definer set search_path='' as $$
declare m public.messages;c public.conversations;destination text;
begin
 for m in select * from public.messages where kind='OUTBOUND' and vetpulse_private.notification_eligible(clinic_id) and (delivery='QUEUED' or (delivery='SENDING' and lease<now()))
 order by created_at limit 20 for update skip locked loop
  select * into strict c from public.conversations where id=m.conversation_id;
  if not vetpulse_private.notification_eligible(c.clinic_id) then continue;end if;
  destination:=vetpulse_private.inbox_destination(c);
  if destination is null or not exists(select from public.clinic_members a join public.profiles p on p.id=a.user_id
   where a.clinic_id=c.clinic_id and a.user_id=m.actor and a.active and p.enabled) then
   update public.messages set delivery='FAILED' where id=m.id;
   continue;
  end if;
  update public.messages set delivery='SENDING',attempt=attempt+1,lease=now()+interval '2 minutes' where id=m.id;
  return jsonb_build_object('id',m.id,'body',m.body,'recipient',destination,'channel',c.channel,'attempt',m.attempt+1,
   'subject','Hospital message','path',(select path from public.message_attachments where message_id=m.id));
 end loop;
 return null;
end $$;

create function public.inbox_finish(job uuid,token int,result text,receipt text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if result not in ('FAILED','DELIVERED','SENT') then raise insufficient_privilege;end if;
 update public.messages set delivery=result,provider_id=receipt,lease=null where id=job and attempt=token and delivery='SENDING';
end $$;
revoke all on function vetpulse_private.inbox_destination(public.conversations),vetpulse_private.inbox_event(),
 public.inbox_action(uuid,text,jsonb),public.inbox_staff(uuid),public.inbox_receive(jsonb),public.inbox_claim(),public.inbox_finish(uuid,int,text,text)
 from public,anon,authenticated,service_role;
grant execute on function public.inbox_action(uuid,text,jsonb),public.inbox_staff(uuid) to authenticated;
grant execute on function public.inbox_receive(jsonb),public.inbox_claim(),public.inbox_finish(uuid,int,text,text) to service_role;
