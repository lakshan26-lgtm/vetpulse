-- A plan is one named billing option. Legacy options remain unavailable until priced.
alter table public.subscription_plans
 add price numeric(15,4) check(price>0 and price<'Infinity'::numeric),
 add currency text check(currency ~ '^[A-Z]{3}$'),
 add description text not null default '',
 add features text not null default '',
 add instructions text not null default '',
 add available boolean not null default false,
 add check(not available or (price is not null and currency is not null and btrim(instructions)<>''));

alter policy read_plans on public.subscription_plans using (
 vetpulse_private.is_super() or (available and exists(select from public.clinic_members m
 where vetpulse_private.member_role(m.clinic_id)='CLINIC_ADMIN')));
grant insert(name,term,price,currency,description,features,instructions,available),
 update(name,price,currency,description,features,instructions,available) on public.subscription_plans to authenticated;
create policy add_options on public.subscription_plans for insert to authenticated
 with check(vetpulse_private.is_super());
create policy edit_options on public.subscription_plans for update to authenticated
 using(vetpulse_private.is_super()) with check(vetpulse_private.is_super());

alter table public.subscriptions add plan_name text, add billing_term text check(billing_term in ('monthly','yearly')),
 add price numeric(15,4), add currency text;
alter table public.payments add rejection_reason text;
alter policy read_terms on public.subscriptions using
 (vetpulse_private.is_super() or vetpulse_private.member_role(clinic_id)='CLINIC_ADMIN');
alter policy read_payments on public.payments using
 (vetpulse_private.is_super() or vetpulse_private.member_role(clinic_id)='CLINIC_ADMIN');
create policy review_evidence on storage.objects for select to authenticated using (
 bucket_id='payment-evidence' and vetpulse_private.is_super() and exists(
 select from public.payments p where storage.objects.name=p.clinic_id::text||'/'||p.id::text));
update storage.buckets set allowed_mime_types=array['application/pdf','image/jpeg','image/png'],
 file_size_limit=10485760 where id='payment-evidence';

create table vetpulse_private.trial_changes(
 id uuid primary key default gen_random_uuid(), clinic_id uuid not null references public.clinics,
 previous_end timestamptz not null, new_end timestamptz not null,
 actor uuid not null references public.profiles, created_at timestamptz not null default now());
revoke all on vetpulse_private.trial_changes from public,anon,authenticated,service_role;
create function public.extend_trial(tenant uuid, until_time timestamptz) returns void
language plpgsql security definer set search_path='' as $$
declare old_end timestamptz;
begin
 if not vetpulse_private.is_super() then raise insufficient_privilege; end if;
 select trial_end into strict old_end from public.clinics where id=tenant for update;
 if until_time is null or until_time<=greatest(old_end,statement_timestamp()) then
   raise exception 'Choose a later expiry'; end if;
 update public.clinics set trial_end=until_time where id=tenant;
 insert into vetpulse_private.trial_changes(clinic_id,previous_end,new_end,actor)
 values(tenant,old_end,until_time,auth.uid());
end $$;

-- Only the intake function may create priced submissions.
revoke insert(clinic_id,subscription_id) on public.payments from authenticated;
drop policy submit_payment on public.payments;
create function public.start_payment(tenant uuid, option_id uuid, quoted_at timestamptz) returns uuid
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare opt public.subscription_plans; sid uuid; pid uuid;
begin
 if vetpulse_private.member_role(tenant) is distinct from 'CLINIC_ADMIN' then raise insufficient_privilege; end if;
 select * into strict opt from public.subscription_plans
 where id=option_id and available and updated_at=quoted_at for share;
 insert into public.subscriptions(clinic_id,plan_id,plan_name,billing_term,price,currency,starts_at,ends_at)
 values(tenant,opt.id,opt.name,opt.term,opt.price,opt.currency,now(),
 now()+case opt.term when 'monthly' then interval '1 month' else interval '1 year' end) returning id into sid;
 insert into public.payments(clinic_id,subscription_id,submitted_by,amount,currency)
 values(tenant,sid,auth.uid(),opt.price,opt.currency) returning id into pid;
 return pid;
end $$;

-- Service-only RPC. The Edge Function supplies the validated Auth identity and session.
create function public.review_payment(payment_id uuid, reviewer uuid, session_key uuid, approve boolean, reason text)
returns void language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare p public.payments; s public.subscriptions; begins timestamptz;
begin
 perform set_config('request.jwt.claim.sub',reviewer::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',reviewer,'session_id',session_key)::text,true);
 if not vetpulse_private.is_super() then raise insufficient_privilege; end if;
 select * into strict p from public.payments where id=payment_id for update;
 if p.status<>'pending' or p.submitted_by=reviewer or approve is null then raise insufficient_privilege; end if;
 perform from public.clinics where id=p.clinic_id for update;
 select * into strict s from public.subscriptions where id=p.subscription_id and clinic_id=p.clinic_id for update;
 if s.status<>'pending' then raise insufficient_privilege; end if;
 if approve then
   if s.price is null or s.price is distinct from p.amount or s.currency is distinct from p.currency
     or s.billing_term is null or not exists(select from storage.objects where bucket_id='payment-evidence'
       and name=p.clinic_id::text||'/'||p.id::text and owner_id=p.submitted_by::text)
     then raise insufficient_privilege; end if;
   select greatest(clock_timestamp(),max(ends_at)) into begins from public.subscriptions
    where clinic_id=p.clinic_id and status='active';
   update public.subscriptions set status='active', starts_at=begins,
    ends_at=begins+case s.billing_term when 'monthly' then interval '1 month' else interval '1 year' end
    where id=s.id;
 else
   if nullif(btrim(reason),'') is null then raise insufficient_privilege; end if;
   update public.subscriptions set status='cancelled' where id=s.id;
 end if;
 update public.payments set status=case when approve then 'verified' else 'rejected' end,
 reviewed_by=reviewer, reviewed_at=clock_timestamp(), rejection_reason=case when not approve then btrim(reason) end
 where id=p.id;
end $$;
revoke all on function public.extend_trial(uuid,timestamptz),public.start_payment(uuid,uuid,timestamptz),
 public.review_payment(uuid,uuid,uuid,boolean,text) from public,anon,authenticated,service_role;
grant execute on function public.extend_trial(uuid,timestamptz),public.start_payment(uuid,uuid,timestamptz) to authenticated;
grant execute on function public.review_payment(uuid,uuid,uuid,boolean,text) to service_role;
