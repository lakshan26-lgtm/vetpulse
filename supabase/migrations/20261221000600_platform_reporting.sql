-- Payment submissions keep their existing column grants. No client can set these fields.
alter table public.payments
  add column amount numeric,
  add column currency text,
  add constraint payment_amount_pair check (
    (amount is null and currency is null) or
    (amount is not null and currency is not null and amount >= 0 and amount < 'Infinity'::numeric
      and currency ~ '^[A-Z]{3}$')
  );
create index payments_by_status on public.payments(status,subscription_id);
create index registrations on public.clinics(created_at desc,id);
create index recent_events on public.audit_logs(created_at desc,id);

-- Unexposed read model, accessible only from the checked functions below.
create view vetpulse_private.hospital_summary as
select c.id,c.name,c.created_at,c.trial_start,c.trial_end,
  case when c.trial_start>statement_timestamp() then 'scheduled'
       when c.trial_end<=statement_timestamp() then 'expired' else 'active' end as trial,
  case when term.id is not null then 'subscription'
       when c.trial_start<=statement_timestamp() and c.trial_end>statement_timestamp() then 'trial'
       else 'read_only' end as access,
  term.ends_at as subscription_end,term.plan
from public.clinics c
left join lateral (
  select s.id,s.ends_at,p.name as plan from public.subscriptions s
  join public.subscription_plans p on p.id=s.plan_id
  where s.clinic_id=c.id and s.status='active' and s.starts_at<=statement_timestamp()
    and s.ends_at>statement_timestamp()
  order by s.ends_at desc,s.id limit 1
) term on true;
revoke all on vetpulse_private.hospital_summary from public,anon,authenticated,service_role;

create function public.platform_dashboard() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not vetpulse_private.is_super() then raise insufficient_privilege; end if;
  return (
    with hospitals as (select * from vetpulse_private.hospital_summary),
    active_terms as (
      select s.id,s.ends_at,c.name,c.id as clinic_id from public.subscriptions s
      join public.clinics c on c.id=s.clinic_id
      where s.status='active' and s.starts_at<=statement_timestamp() and s.ends_at>statement_timestamp()
    )
    select jsonb_build_object(
      'as_of',statement_timestamp(),
      'total',count(*),'active',count(*) filter(where access<>'read_only'),
      'trials',count(*) filter(where trial='active'),'expired',count(*) filter(where trial='expired'),
      'subscribed',count(*) filter(where access='subscription'),
      'paid',(select count(*) from active_terms s where exists (
        select from public.payments p where p.subscription_id=s.id and p.status='verified')),
      'pending',(select count(*) from public.payments where status='pending'),
      'unpriced',(select count(*) from public.payments where status='verified' and amount is null),
      'revenue',array(select jsonb_build_object('currency',currency,'total',sum(amount)::text)
        from public.payments where status='verified' and amount is not null group by currency order by currency),
      'recent',array(select to_jsonb(h) from hospitals h order by created_at desc,id limit 5),
      'expiring',array(select to_jsonb(s) from active_terms s order by ends_at,id limit 5),
      'activity',array(select jsonb_build_object('id',a.id,'action',a.action,'resource',a.target_table,
        'hospital',c.name,'at',a.created_at) from public.audit_logs a
        left join public.clinics c on c.id=a.clinic_id
        where a.target_table in ('clinics','clinic_members','subscriptions','payments','subscription_plans','platform_admins')
        order by a.created_at desc,a.id limit 8)
    ) from hospitals
  );
end $$;

create function public.platform_hospitals(search_text text, state_filter text, sort_by text, page_number integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not vetpulse_private.is_super() then raise insufficient_privilege; end if;
  if page_number is null or page_number<1 or search_text is null or length(search_text)>150
    or state_filter is null or state_filter not in ('all','trial','subscription','read_only','expired')
    or sort_by is null or sort_by not in ('newest','oldest','name','name_desc','trial_end')
    then raise invalid_parameter_value; end if;
  return (
    with results as (
      select * from vetpulse_private.hospital_summary h
      where (state_filter='all' or access=state_filter or (state_filter='expired' and trial='expired'))
        and (strpos(lower(h.name),lower(btrim(search_text)))>0 or h.id::text=lower(btrim(search_text)))
    )
    select jsonb_build_object('total',(select count(*) from results),
      'items',array(select to_jsonb(r) from results r order by
        case when sort_by='newest' then created_at end desc,
        case when sort_by='oldest' then created_at end,
        case when sort_by='name' then lower(name) end,
        case when sort_by='name_desc' then lower(name) end desc,
        case when sort_by='trial_end' then trial_end end,id
        limit 10 offset (page_number::bigint-1)*10))
  );
end $$;

alter table public.audit_logs drop constraint audit_logs_action_check,
  add constraint audit_logs_action_check check(action in ('INSERT','UPDATE','DELETE','VIEW'));
create function public.platform_hospital(hospital_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if not vetpulse_private.is_super() then raise insufficient_privilege; end if;
  select to_jsonb(h) || jsonb_build_object(
    'admins',array(select p.display_name from public.clinic_members m
      join public.profiles p on p.id=m.user_id where m.clinic_id=h.id and m.role='CLINIC_ADMIN'
        and m.active and p.enabled order by p.display_name),
    'subscriptions',array(select jsonb_build_object('id',s.id,'plan',p.name,'term',p.term,
      'starts_at',s.starts_at,'ends_at',s.ends_at,
      'status',case when s.status<>'active' then s.status when s.ends_at<=statement_timestamp()
        then 'expired' when s.starts_at>statement_timestamp() then 'scheduled' else 'active' end)
      from public.subscriptions s join public.subscription_plans p on p.id=s.plan_id
      where s.clinic_id=h.id order by s.ends_at desc,s.id)
  ) into result from vetpulse_private.hospital_summary h where h.id=hospital_id;
  if found then
    insert into public.audit_logs(clinic_id,actor_id,action,target_table,target_id)
      values(hospital_id,auth.uid(),'VIEW','clinics',hospital_id);
  end if;
  return result;
end $$;

revoke all on function public.platform_dashboard(),public.platform_hospitals(text,text,text,integer),
  public.platform_hospital(uuid) from public,anon,service_role;
grant execute on function public.platform_dashboard(),public.platform_hospitals(text,text,text,integer),
  public.platform_hospital(uuid) to authenticated;
