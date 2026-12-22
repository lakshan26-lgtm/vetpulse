-- Store only the authorization transition. Exclude contact details and photo data.
alter table public.audit_logs add staff_transition jsonb;
create function vetpulse_private.audit_staff() returns trigger
language plpgsql security definer set search_path='' as $$
declare previous jsonb; current_value jsonb;
begin
 if tg_op<>'INSERT' then
  previous:=jsonb_build_object('role',old.role,'active',to_jsonb(old)->'active');
 end if;
 if tg_op<>'DELETE' then
  current_value:=jsonb_build_object('role',new.role,'active',to_jsonb(new)->'active');
 end if;
 insert into public.audit_logs(clinic_id,actor_id,action,target_table,target_id,staff_transition)
 values(coalesce(new.clinic_id,old.clinic_id),auth.uid(),tg_op,tg_table_name,coalesce(new.id,old.id),
        jsonb_build_object('before',previous,'after',current_value));
 return null;
end $$;
revoke all on function vetpulse_private.audit_staff() from public,anon,authenticated,service_role;
create or replace trigger audit after insert or update or delete on public.clinic_members
 for each row execute function vetpulse_private.audit_staff();
create or replace trigger audit after insert or update or delete on vetpulse_private.staff_invites
 for each row execute function vetpulse_private.audit_staff();
