-- Preserve existing plan validation. Retry a submission with the original UUID
-- when Storage failed after intake or the first RPC response was lost.
alter function public.start_payment(uuid,uuid,timestamptz) set schema vetpulse_private;
revoke all on function vetpulse_private.start_payment(uuid,uuid,timestamptz) from public,anon,authenticated,service_role;
alter table public.payments add unique(clinic_id,id,submitted_by);
create table vetpulse_private.payment_intakes(
 clinic_id uuid not null references public.clinics,
 actor uuid not null references public.profiles,
 request_id uuid not null,
 option_id uuid not null references public.subscription_plans,
 quoted_at timestamptz not null,
 payment_id uuid not null,
 foreign key(clinic_id,payment_id,actor) references public.payments(clinic_id,id,submitted_by),
 primary key(clinic_id,actor,request_id)
);
alter table vetpulse_private.payment_intakes enable row level security;
revoke all on vetpulse_private.payment_intakes from public,anon,authenticated,service_role;
create function public.start_payment(tenant uuid,option_id uuid,quoted_at timestamptz,request_id uuid default gen_random_uuid())
returns uuid language plpgsql security definer set search_path='' as $$
declare prior vetpulse_private.payment_intakes; result uuid;
begin
 if vetpulse_private.member_role(tenant) is distinct from 'CLINIC_ADMIN' or request_id is null then
  raise insufficient_privilege;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(request_id::text,17));
 select * into prior from vetpulse_private.payment_intakes i
 where i.clinic_id=tenant and i.actor=auth.uid() and i.request_id=start_payment.request_id;
 if found then
  if prior.option_id is distinct from option_id or prior.quoted_at is distinct from quoted_at then
   raise invalid_parameter_value;
  end if;
  return prior.payment_id;
 end if;
 result:=vetpulse_private.start_payment(tenant,option_id,quoted_at);
 insert into vetpulse_private.payment_intakes values(tenant,auth.uid(),request_id,option_id,quoted_at,result);
 return result;
end $$;
revoke all on function public.start_payment(uuid,uuid,timestamptz,uuid) from public,anon,service_role;
grant execute on function public.start_payment(uuid,uuid,timestamptz,uuid) to authenticated;
