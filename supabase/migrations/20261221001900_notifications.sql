create table public.notification_templates(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null references public.clinics,
 channel text not null check(channel in ('EMAIL','SMS','WHATSAPP','PUSH')),language text not null check(language ~ '^[a-z]{2,3}(-[A-Z]{2})?$'),
 subject text not null,body text not null check(length(btrim(body)) between 1 and 4000),
 unique(clinic_id,channel,language)
);
create table public.notification_rules(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null references public.clinics,
 code text not null check(code in ('VAC_14_DAYS','VAC_3_DAYS','VAC_DUE','VAC_OVERDUE_7')),
 offset_days integer not null check(offset_days between -365 and 365),send_at time not null,enabled boolean not null,
 unique(clinic_id,code)
);
create table public.notification_preferences(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null,owner_id uuid not null,
 channel text not null check(channel in ('EMAIL','SMS','WHATSAPP','PUSH')),opt_in boolean not null default false,
 preferred boolean not null default false,language text not null check(language ~ '^[a-z]{2,3}(-[A-Z]{2})?$'),
 quiet_start time,quiet_end time,changed_at timestamptz not null default clock_timestamp(),
 check((quiet_start is null)=(quiet_end is null)),
 foreign key(clinic_id,owner_id) references public.pet_owners(clinic_id,id),unique(clinic_id,owner_id,channel)
);
create unique index one_preferred_notification_channel on public.notification_preferences(clinic_id,owner_id) where preferred;
alter table public.clinic_settings add notification_retention_days int not null default 90 check(notification_retention_days between 7 and 365),
 add notification_phone text;
create table public.notification_queue(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null references public.clinics,
 owner_id uuid,pet_id uuid,vaccine_id uuid,schedule_id uuid references public.vaccination_schedules,
 due_on date,rule text not null,channel text not null check(channel in ('EMAIL','SMS','WHATSAPP','PUSH')),
 status text not null default 'PENDING' check(status in ('PENDING','PROCESSING','SENT','DELIVERED','FAILED','CANCELLED','SKIPPED')),
 scheduled_at timestamptz not null,available_at timestamptz not null,created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),attempts integer not null default 0,max_attempts integer not null default 4,
 claim_token uuid,lease_until timestamptz,provider text,provider_id text,failure_reason text,
 mock_test boolean not null default false,
 unique(clinic_id,id),unique(clinic_id,owner_id,channel,rule,pet_id,vaccine_id,due_on),
 foreign key(clinic_id,owner_id) references public.pet_owners(clinic_id,id),
 foreign key(clinic_id,pet_id) references public.pets(clinic_id,id),
 foreign key(clinic_id,vaccine_id) references public.vaccine_catalog(clinic_id,id),
 check(mock_test or (owner_id is not null and pet_id is not null and vaccine_id is not null and schedule_id is not null and due_on is not null))
);
alter table public.vaccination_schedules add unique(clinic_id,id);
alter table public.notification_queue add foreign key(clinic_id,schedule_id) references public.vaccination_schedules(clinic_id,id);
create index notification_claim on public.notification_queue(available_at,id) where status='PENDING';
create index notification_history on public.notification_queue(clinic_id,created_at desc);
create unique index notification_provider_ref on public.notification_queue(provider,provider_id) where provider_id is not null;
create table public.notification_logs(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null references public.clinics,
 queue_id uuid,actor uuid,event text not null,details jsonb not null default '{}',created_at timestamptz not null default clock_timestamp(),
 foreign key(clinic_id,queue_id) references public.notification_queue(clinic_id,id) on delete cascade
);
create table public.notification_delivery_attempts(
 id uuid primary key default gen_random_uuid(),clinic_id uuid not null,queue_id uuid not null,attempt integer not null,
 provider text not null,outcome text not null,created_at timestamptz not null default clock_timestamp(),
 foreign key(clinic_id,queue_id) references public.notification_queue(clinic_id,id) on delete cascade,
 unique(clinic_id,queue_id,attempt)
);
create index notification_logs_time on public.notification_logs(clinic_id,created_at);
do $$
declare t text;
begin
 foreach t in array array['notification_templates','notification_rules','notification_preferences','notification_queue','notification_logs','notification_delivery_attempts'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy notification_admin_read on public.%I for select to authenticated using (vetpulse_private.member_role(clinic_id)=''CLINIC_ADMIN'')',t);
 end loop;
end $$;
-- Claim credentials are visible only inside the worker RPCs.
revoke select on public.notification_queue from authenticated;
grant select(id,clinic_id,owner_id,pet_id,vaccine_id,schedule_id,due_on,rule,channel,status,scheduled_at,available_at,created_at,updated_at,attempts,max_attempts,provider,provider_id,failure_reason,mock_test) on public.notification_queue to authenticated;

create function vetpulse_private.notification_eligible(c uuid) returns boolean
language sql stable set search_path='' as $$
 select exists(select from public.clinics where id=c and trial_start<=statement_timestamp() and trial_end>statement_timestamp())
 or exists(select from public.subscriptions where clinic_id=c and status='active' and starts_at<=statement_timestamp() and ends_at>statement_timestamp())
$$;
create function vetpulse_private.validate_template(ch text,s text,b text) returns boolean
language sql immutable set search_path='' as $$
 select ch in ('EMAIL','SMS','WHATSAPP','PUSH') and length(s)<=150 and (ch<>'EMAIL' or btrim(s)<>'')
 and s !~ '[\r\n]' and length(btrim(b)) between 1 and case ch when 'SMS' then 480 when 'WHATSAPP' then 1024 when 'PUSH' then 200 else 4000 end
 and regexp_replace(s||b,'\{\{(owner_name|pet_name|hospital_name|vaccine_name|vaccination_due_date|hospital_telephone|appointment_date|veterinarian_name)\}\}','','g') !~ '[{}]'
$$;
create function public.configure_notifications(tenant uuid,operation text,details jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare t public.notification_templates; r public.notification_rules; p public.notification_preferences; before_row jsonb;
begin
 if vetpulse_private.member_role(tenant) is distinct from 'CLINIC_ADMIN' or not vetpulse_private.can_write(tenant) then raise insufficient_privilege;end if;
 perform from public.clinics where id=tenant for update;
 case operation
 when 'template' then
  t:=jsonb_populate_record(null::public.notification_templates,details);
  if vetpulse_private.validate_template(t.channel,t.subject,t.body) is distinct from true then raise exception 'invalid_template';end if;
  insert into public.notification_templates(clinic_id,channel,language,subject,body)
   values(tenant,t.channel,t.language,t.subject,t.body) on conflict(clinic_id,channel,language)
   do update set subject=excluded.subject,body=excluded.body;
 when 'rule' then
  r:=jsonb_populate_record(null::public.notification_rules,details);
  insert into public.notification_rules(clinic_id,code,offset_days,send_at,enabled) values(tenant,r.code,r.offset_days,r.send_at,r.enabled)
   on conflict(clinic_id,code) do update set offset_days=excluded.offset_days,send_at=excluded.send_at,enabled=excluded.enabled;
 when 'preference' then
  p:=jsonb_populate_record(null::public.notification_preferences,details);
  perform from public.pet_owners where clinic_id=tenant and id=p.owner_id and not archived for update;
  if not found then raise insufficient_privilege;end if;
  select to_jsonb(existing)-'clinic_id'-'id' into before_row from public.notification_preferences existing
   where clinic_id=tenant and owner_id=p.owner_id and channel=p.channel;
  if p.preferred then update public.notification_preferences set preferred=false where clinic_id=tenant and owner_id=p.owner_id and preferred;end if;
  insert into public.notification_preferences(clinic_id,owner_id,channel,opt_in,preferred,language,quiet_start,quiet_end)
   values(tenant,p.owner_id,p.channel,p.opt_in,p.preferred,p.language,p.quiet_start,p.quiet_end)
   on conflict(clinic_id,owner_id,channel) do update set opt_in=excluded.opt_in,preferred=excluded.preferred,
   language=excluded.language,quiet_start=excluded.quiet_start,quiet_end=excluded.quiet_end,changed_at=clock_timestamp();
  insert into public.notification_logs(clinic_id,actor,event,details) values(tenant,auth.uid(),'CONSENT',
   jsonb_build_object('before',before_row,'after',to_jsonb(p)-'clinic_id'-'id'-'changed_at'));
 when 'settings' then
  update public.clinic_settings set notification_retention_days=(details->>'retention_days')::int,
   notification_phone=nullif(btrim(details->>'telephone'),'') where clinic_id=tenant;
 else raise insufficient_privilege;
 end case;
 insert into public.audit_logs(clinic_id,actor_id,action,target_table,target_id)
 values(tenant,auth.uid(),'UPDATE','notification_'||operation,tenant);
end $$;

create function public.manage_notification(tenant uuid,operation text,job uuid default null,channel text default 'EMAIL') returns uuid
language plpgsql security definer set search_path='' as $$
begin
 if vetpulse_private.member_role(tenant) is distinct from 'CLINIC_ADMIN' or not vetpulse_private.can_write(tenant) then raise insufficient_privilege;end if;
 if operation='test' then
  perform from public.clinics where id=tenant for update;
  if (select count(*) from public.notification_queue where clinic_id=tenant and mock_test and created_at>now()-interval '1 hour')>=10
  then raise exception 'test_rate_limit';end if;
  insert into public.notification_queue(clinic_id,rule,channel,scheduled_at,available_at,mock_test)
   values(tenant,'MOCK_TEST',channel,now(),now(),true) returning id into job;
 elsif operation='retry' then
  update public.notification_queue set status='PENDING',available_at=now(),updated_at=clock_timestamp(),
   max_attempts=attempts+1,failure_reason=null where clinic_id=tenant and id=job and status='FAILED' and max_attempts=4;
  if not found then raise insufficient_privilege;end if;
 else raise insufficient_privilege;
 end if;
 insert into public.notification_logs(clinic_id,queue_id,actor,event) values(tenant,job,auth.uid(),upper(operation));
 return job;
end $$;
create function public.generate_notifications() returns integer
language plpgsql security definer set search_path='' as $$
declare n int;
begin
 insert into public.notification_queue(clinic_id,owner_id,pet_id,vaccine_id,schedule_id,due_on,rule,channel,scheduled_at,available_at)
 select distinct on (p.clinic_id,o.id,pref.channel,r.code,p.id,s.vaccine_id,s.due_on)
  p.clinic_id,o.id,p.id,s.vaccine_id,s.id,s.due_on,r.code,pref.channel,slot.at,slot.at
 from public.vaccination_schedules s join public.pets p on (p.clinic_id,p.id)=(s.clinic_id,s.pet_id)
 join public.pet_owners o on (o.clinic_id,o.id)=(p.clinic_id,p.primary_owner_id)
 join public.notification_preferences pref on (pref.clinic_id,pref.owner_id)=(o.clinic_id,o.id)
 join public.notification_rules r on r.clinic_id=p.clinic_id and r.enabled
 join public.clinic_settings c on c.clinic_id=p.clinic_id
 join public.notification_templates t on (t.clinic_id,t.channel,t.language)=(p.clinic_id,pref.channel,pref.language)
 cross join lateral(select ((s.due_on+r.offset_days)+r.send_at) at time zone c.time_zone as at) slot
 where s.state='SCHEDULED' and not p.archived and not o.archived and o.consent and pref.opt_in and pref.preferred
 and case pref.channel when 'EMAIL' then nullif(btrim(o.email),'') is not null when 'SMS' then nullif(btrim(o.telephone),'') is not null
 when 'WHATSAPP' then nullif(btrim(o.telephone),'') is not null else false end
 and vetpulse_private.notification_eligible(p.clinic_id)
 and s.due_on+r.offset_days between (statement_timestamp() at time zone c.time_zone)::date
 and (statement_timestamp() at time zone c.time_zone)::date+7
 order by p.clinic_id,o.id,pref.channel,r.code,p.id,s.vaccine_id,s.due_on,s.id
 on conflict(clinic_id,owner_id,channel,rule,pet_id,vaccine_id,due_on) do update
 set scheduled_at=excluded.scheduled_at,available_at=excluded.available_at,schedule_id=excluded.schedule_id,updated_at=clock_timestamp()
 where notification_queue.status='PENDING' and notification_queue.attempts=0
 and (notification_queue.scheduled_at,notification_queue.schedule_id) is distinct from (excluded.scheduled_at,excluded.schedule_id);
 get diagnostics n=row_count;
 return n;
end $$;

create function public.claim_notifications() returns table(id uuid,token uuid)
language plpgsql security definer set search_path='' as $$
begin
 update public.notification_queue q set status=case when q.attempts>=q.max_attempts then 'FAILED' else 'PENDING' end,
  claim_token=null,lease_until=null,updated_at=clock_timestamp(),failure_reason='worker_lease_expired',
  available_at=greatest(q.available_at,now()+make_interval(secs=>30*power(2,least(q.attempts,6))))
 where q.status='PROCESSING' and q.lease_until<now();
 return query with eligible as (
  select q.id from public.notification_queue q where q.status='PENDING' and q.available_at<=now()
  order by q.available_at,q.id limit 20 for update skip locked
 ), claimed as (
  update public.notification_queue q set status='PROCESSING',claim_token=gen_random_uuid(),lease_until=now()+interval '5 minutes',updated_at=clock_timestamp()
  from eligible e where q.id=e.id returning q.id,q.claim_token
 ) select c.id,c.claim_token from claimed c;
end $$;

create function public.prepare_notification(job uuid,token uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare q public.notification_queue; c public.clinic_settings; p public.notification_preferences; t public.notification_templates;
 owner_row public.pet_owners; pet public.pets; s public.vaccination_schedules; r public.notification_rules;
 vaccine text; hospital text; wall timestamp; defer_until timestamptz; why text; terminal text:='SKIPPED';
 fields jsonb; field record; destination text; visit_day text; vet_name text;
begin
 select * into q from public.notification_queue where id=job and claim_token=token and status='PROCESSING' and lease_until>clock_timestamp() for update;
 if not found then return null;end if;
 -- Serialize per-tenant dispatch reservations across workers.
 perform pg_advisory_xact_lock(hashtextextended(q.clinic_id::text,473));
 if q.attempts>=q.max_attempts or not vetpulse_private.notification_eligible(q.clinic_id) then why:='subscription_or_limit';end if;
 if not q.mock_test and why is null then
  select * into c from public.clinic_settings where clinic_id=q.clinic_id;
  select * into s from public.vaccination_schedules where clinic_id=q.clinic_id and id=q.schedule_id;
  select * into r from public.notification_rules where clinic_id=q.clinic_id and code=q.rule and enabled;
  select * into pet from public.pets where clinic_id=q.clinic_id and id=q.pet_id and not archived;
  select * into owner_row from public.pet_owners where clinic_id=q.clinic_id and id=q.owner_id and consent and not archived;
  select * into p from public.notification_preferences where clinic_id=q.clinic_id and owner_id=q.owner_id and channel=q.channel and opt_in and preferred;
  select * into t from public.notification_templates where clinic_id=q.clinic_id and channel=q.channel and language=p.language;
  destination:=case q.channel when 'EMAIL' then owner_row.email when 'SMS' then owner_row.telephone when 'WHATSAPP' then owner_row.telephone end;
  if s.state is distinct from 'SCHEDULED' or s.due_on is distinct from q.due_on or r.id is null
   or ((s.due_on+r.offset_days)+r.send_at) at time zone c.time_zone is distinct from q.scheduled_at
  then why:='schedule_or_rule_changed';terminal:='CANCELLED';
  elsif pet.primary_owner_id is distinct from q.owner_id or owner_row.id is null or p.id is null or nullif(btrim(destination),'') is null
  then why:='consent_or_contact_unavailable';
  elsif t.id is null then why:='template_unavailable';
  else
   wall:=clock_timestamp() at time zone c.time_zone;
   if p.quiet_start<p.quiet_end and wall::time>=p.quiet_start and wall::time<p.quiet_end then
    defer_until:=(wall::date+p.quiet_end) at time zone c.time_zone;
   elsif p.quiet_start>p.quiet_end and (wall::time>=p.quiet_start or wall::time<p.quiet_end) then
    defer_until:=((wall::date+case when wall::time>=p.quiet_start then 1 else 0 end)+p.quiet_end) at time zone c.time_zone;
   end if;
   if defer_until is null then
    select name into hospital from public.clinics where id=q.clinic_id;
    select name into vaccine from public.vaccine_catalog where clinic_id=q.clinic_id and id=q.vaccine_id;
    select to_char(a.starts_at at time zone c.time_zone,'YYYY-MM-DD HH24:MI'),pr.display_name into visit_day,vet_name
    from public.appointments a join public.profiles pr on pr.id=a.vet_id
    where a.clinic_id=q.clinic_id and a.pet_id=q.pet_id and a.owner_id=q.owner_id and a.status in ('SCHEDULED','CONFIRMED','CHECKED_IN')
     and (a.starts_at at time zone c.time_zone)::date=q.due_on order by a.starts_at,a.id limit 1;
    fields:=jsonb_build_object('owner_name',concat_ws(' ',owner_row.first_name,owner_row.last_name),'pet_name',pet.name,
     'hospital_name',hospital,'vaccine_name',vaccine,'vaccination_due_date',q.due_on::text,'hospital_telephone',coalesce(c.notification_phone,''),
     'appointment_date',coalesce(visit_day,''),'veterinarian_name',coalesce(vet_name,''));
    -- Replace each original token once, without interpreting replacement text as a template.
    select string_agg(case when match[2] is not null then fields->>match[2] else match[1] end,'' order by ordinal)
     into t.body from regexp_matches(t.body,'(\{\{([a-z_]+)\}\}|[^{}]+)','g') with ordinality parts(match,ordinal);
    select coalesce(string_agg(case when match[2] is not null then fields->>match[2] else match[1] end,'' order by ordinal),'')
     into t.subject from regexp_matches(t.subject,'(\{\{([a-z_]+)\}\}|[^{}]+)','g') with ordinality parts(match,ordinal);
    if vetpulse_private.validate_template(q.channel,t.subject,t.body) is distinct from true then why:='rendered_template_invalid';end if;
   end if;
  end if;
 end if;
 if why is not null then
  update public.notification_queue set status=terminal,failure_reason=why,claim_token=null,lease_until=null,updated_at=clock_timestamp() where id=job;
  insert into public.notification_logs(clinic_id,queue_id,event,details) values(q.clinic_id,job,terminal,jsonb_build_object('reason',why));
  return null;
 end if;
 if defer_until is null and (select count(*) from public.notification_delivery_attempts where clinic_id=q.clinic_id and created_at>clock_timestamp()-interval '1 minute')>=20
 then defer_until:=clock_timestamp()+interval '1 minute';end if;
 if defer_until is not null then
  update public.notification_queue set status='PENDING',available_at=defer_until,claim_token=null,lease_until=null,updated_at=clock_timestamp() where id=job;
  return null;
 end if;
 -- A token may reserve only one provider attempt.
 if exists(select from public.notification_delivery_attempts where queue_id=job and attempt=q.attempts and outcome='STARTED'
 and created_at>=q.lease_until-interval '5 minutes') then return null;end if;
 update public.notification_queue set attempts=attempts+1,updated_at=clock_timestamp() where id=job;
 insert into public.notification_delivery_attempts(clinic_id,queue_id,attempt,provider,outcome) values(q.clinic_id,job,q.attempts+1,'mock','STARTED');
 return jsonb_build_object('id',job,'channel',q.channel,'recipient',case when q.mock_test then 'synthetic' else destination end,
 'subject',case when q.mock_test then 'VetPulse test' else t.subject end,
 'body',case when q.mock_test then 'Synthetic notification test' else t.body end,'attempt',q.attempts+1);
end $$;

create function public.finish_notification(job uuid,token uuid,result text,receipt text default null) returns void
language plpgsql security definer set search_path='' as $$
declare q public.notification_queue; next_state text;
begin
 select * into q from public.notification_queue where id=job and claim_token=token and status='PROCESSING' and lease_until>clock_timestamp() for update;
 if not found then return;end if;
 if result is null or result not in ('accepted','transient_error','permanent_error') then raise insufficient_privilege;end if;
 update public.notification_delivery_attempts set outcome=result where clinic_id=q.clinic_id and queue_id=job and attempt=q.attempts and outcome='STARTED';
 if not found then raise insufficient_privilege;end if;
 next_state:=case when result='accepted' then 'SENT' when result='transient_error' and q.attempts<q.max_attempts then 'PENDING' else 'FAILED' end;
 update public.notification_queue set status=next_state,provider='mock',
 provider_id=case when result='accepted' then receipt end,
 failure_reason=case when result<>'accepted' then result end,claim_token=null,lease_until=null,
 updated_at=clock_timestamp(),available_at=case when next_state='PENDING' then clock_timestamp()+make_interval(secs=>30*power(2,least(q.attempts,6))) else available_at end
 where id=job;
 insert into public.notification_logs(clinic_id,queue_id,event,details) values(q.clinic_id,job,next_state,jsonb_build_object('result',result));
end $$;

create function public.confirm_notification_delivery(receipt text) returns void
language plpgsql security definer set search_path='' as $$
declare q public.notification_queue;
begin
 update public.notification_queue set status='DELIVERED',updated_at=clock_timestamp()
 where provider='mock' and provider_id=receipt and status='SENT' returning * into q;
 if found then insert into public.notification_logs(clinic_id,queue_id,event) values(q.clinic_id,q.id,'DELIVERED');end if;
end $$;

create function public.prune_notification_logs() returns void
language sql security definer set search_path='' as $$
 delete from public.notification_logs l using public.clinic_settings c where l.clinic_id=c.clinic_id and l.event<>'CONSENT'
 and l.created_at<now()-make_interval(days=>c.notification_retention_days);
 delete from public.notification_delivery_attempts a using public.clinic_settings c,public.notification_queue q
 where a.clinic_id=c.clinic_id and a.queue_id=q.id and q.status not in ('PENDING','PROCESSING')
 and a.created_at<now()-make_interval(days=>c.notification_retention_days)
$$;

create function public.notification_monitor() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not vetpulse_private.is_super() then raise insufficient_privilege;end if;
 return jsonb_build_object('total',(select count(*) from public.notification_queue),
 'pending',(select count(*) from public.notification_queue where status in ('PENDING','PROCESSING')),
 'delivered',(select count(*) from public.notification_queue where status='DELIVERED'),
 'sent',(select count(*) from public.notification_queue where status='SENT'),
 'failed',(select count(*) from public.notification_queue where status='FAILED'),
 'channels',array(select jsonb_build_object('name',channel,'count',count(*)) from public.notification_queue group by channel order by channel),
 'hospitals',array(select jsonb_build_object('name',c.name,'count',count(*)) from public.notification_queue q join public.clinics c on c.id=q.clinic_id group by c.id,c.name order by c.name),
 'errors',array(select jsonb_build_object('name',failure_reason,'count',count(*)) from public.notification_queue where failure_reason is not null group by failure_reason order by failure_reason),
 'last_attempt',(select max(created_at) from public.notification_delivery_attempts),
 'provider_mode','mock');
end $$;
revoke all on function vetpulse_private.notification_eligible(uuid),vetpulse_private.validate_template(text,text,text) from public,anon,authenticated,service_role;
revoke all on function public.configure_notifications(uuid,text,jsonb),public.manage_notification(uuid,text,uuid,text),public.notification_monitor() from public,anon,service_role;
grant execute on function public.configure_notifications(uuid,text,jsonb),public.manage_notification(uuid,text,uuid,text),public.notification_monitor() to authenticated;
revoke all on function public.generate_notifications(),public.claim_notifications(),public.prepare_notification(uuid,uuid),
 public.finish_notification(uuid,uuid,text,text),public.confirm_notification_delivery(text),public.prune_notification_logs() from public,anon,authenticated;
grant execute on function public.generate_notifications(),public.claim_notifications(),public.prepare_notification(uuid,uuid),
 public.finish_notification(uuid,uuid,text,text),public.confirm_notification_delivery(text),public.prune_notification_logs() to service_role;
