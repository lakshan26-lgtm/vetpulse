-- Directory information belongs to a membership, never to shared Auth metadata.
alter table public.clinic_members add staff_info jsonb not null default '{}',
 add invited boolean not null default false;
create table vetpulse_private.staff_invites(
 id uuid primary key default gen_random_uuid(),
 clinic_id uuid not null references public.clinics,
 email text not null check(email=lower(btrim(email)) and length(email)<=254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
 recipient uuid references auth.users,
 role text not null check(role in ('CLINIC_ADMIN','VET','RECEPTIONIST')),
 info jsonb not null,
 created_at timestamptz not null default clock_timestamp(),
 unique(clinic_id,email),unique(clinic_id,recipient)
);
revoke all on vetpulse_private.staff_invites from public,anon,authenticated,service_role;
create trigger audit after insert or update or delete on vetpulse_private.staff_invites
 for each row execute function vetpulse_private.audit_change();

create function public.staff_directory(tenant uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if vetpulse_private.member_role(tenant) is distinct from 'CLINIC_ADMIN' then raise insufficient_privilege; end if;
 return coalesce((select jsonb_agg(row_data) from (
 select (m.staff_info-'photo') || jsonb_build_object('id',m.id,'email',coalesce(u.email,''),
 'first',coalesce(m.staff_info->>'first',p.display_name),'last',coalesce(m.staff_info->>'last',''),
 'role',m.role,'status',case when m.active then 'Active' else 'Inactive' end,
 'invitation',case when m.invited then 'Accepted' else 'Direct' end,'joined',m.created_at) row_data
 from public.clinic_members m join auth.users u on u.id=m.user_id join public.profiles p on p.id=m.user_id
 where m.clinic_id=tenant
 union all
 select (i.info-'photo') || jsonb_build_object('id',i.id,'email',i.email,'role',i.role,'status','Pending',
 'invitation','Pending','joined',null)
 from vetpulse_private.staff_invites i where i.clinic_id=tenant
 ) rows),'[]'::jsonb);
end $$;

create function public.staff_photo(tenant uuid, staff_id uuid) returns text
language plpgsql stable security definer set search_path='' as $$
begin
 if vetpulse_private.member_role(tenant) is distinct from 'CLINIC_ADMIN' then raise insufficient_privilege; end if;
 return coalesce((select staff_info->>'photo' from public.clinic_members where clinic_id=tenant and id=staff_id),
 (select info->>'photo' from vetpulse_private.staff_invites where clinic_id=tenant and id=staff_id),'');
end $$;

create function public.my_staff_invites() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'tenant',c.id,'hospital',c.name,'role',i.role)),'[]'::jsonb)
 from vetpulse_private.staff_invites i join public.clinics c on i.clinic_id=c.id
 join auth.users u on lower(u.email)=i.email and (i.recipient is null or i.recipient=u.id)
 where u.id=auth.uid() and u.email_confirmed_at is not null and vetpulse_private.enabled()
$$;

-- The service supplies only the verified token subject and session as actor.
create function public.manage_staff(actor uuid, session_key uuid, tenant uuid, operation text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 target uuid := (payload->>'id')::uuid;
 address text := lower(btrim(payload->>'email'));
 assigned text := payload->>'role';
 info jsonb;
 photo text := payload->>'photo';
 member public.clinic_members;
 invitation vetpulse_private.staff_invites;
 account auth.users;
begin
 perform set_config('request.jwt.claim.sub',actor::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'session_id',session_key)::text,true);
 if not vetpulse_private.enabled() then raise insufficient_privilege; end if;
 -- Serialize administrator changes and invitation acceptance per clinic.
 perform from public.clinics where id=tenant for update;
 if not found or not (exists(select from public.clinics where id=tenant and trial_start<=statement_timestamp() and trial_end>statement_timestamp())
   or exists(select from public.subscriptions where clinic_id=tenant and status='active' and starts_at<=statement_timestamp() and ends_at>statement_timestamp()))
 then raise insufficient_privilege; end if;
 if operation='accept' then
   select i.* into invitation from vetpulse_private.staff_invites i join auth.users u
    on lower(u.email)=i.email and (i.recipient is null or i.recipient=u.id)
    where u.id=actor and u.email_confirmed_at is not null and i.id=target and i.clinic_id=tenant;
   if not found then raise insufficient_privilege; end if;
   insert into public.clinic_members(clinic_id,user_id,role,staff_info,invited)
    values(tenant,actor,invitation.role,invitation.info,true);
   delete from vetpulse_private.staff_invites where id=target;
   return '{}'::jsonb;
 end if;
 if vetpulse_private.member_role(tenant) is distinct from 'CLINIC_ADMIN' then raise insufficient_privilege; end if;

 if operation in ('invite','edit') then
   if assigned is null or assigned not in ('VET','CLINIC_ADMIN','RECEPTIONIST')
     or coalesce(btrim(payload->>'first'),'')='' or coalesce(btrim(payload->>'last'),'')=''
     or length(payload::text)>400000 or (photo is not null and photo<>'' and
       (length(photo)>350000 or photo !~ '^data:image/(jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$'))
   then raise insufficient_privilege; end if;
   info:=jsonb_build_object('first',btrim(payload->>'first'),'last',btrim(payload->>'last'),
    'telephone',coalesce(payload->>'telephone',''),'specialization',case when assigned='VET' then coalesce(payload->>'specialization','') else '' end,
    'registration',coalesce(payload->>'registration',''));
   if photo is not null then info:=info||jsonb_build_object('photo',photo); end if;
 end if;

 if operation='cancel' then
   delete from vetpulse_private.staff_invites where clinic_id=tenant and id=target;
   if not found then raise insufficient_privilege; end if;
   return '{}'::jsonb;
 elsif operation in ('invite','resend') then
   if operation='resend' then
     select * into invitation from vetpulse_private.staff_invites where clinic_id=tenant and id=target;
     if not found then raise insufficient_privilege; end if;
     address:=invitation.email;
   end if;
   select * into account from auth.users where lower(email)=address and not is_sso_user;
   if exists(select from public.clinic_members where clinic_id=tenant and user_id=account.id)
      or (invitation.recipient is not null and invitation.recipient is distinct from account.id)
   then raise insufficient_privilege; end if;
   if operation='invite' then
     insert into vetpulse_private.staff_invites(clinic_id,email,recipient,role,info)
      values(tenant,address,account.id,assigned,info);
   else
     update vetpulse_private.staff_invites set recipient=account.id where id=target;
   end if;
   return jsonb_build_object('email',address,'registered',account.email_confirmed_at is not null);
 end if;

 select * into member from public.clinic_members where id=target and clinic_id=tenant for update;
 if not found or operation is null or operation not in ('edit','activate','deactivate') then raise insufficient_privilege; end if;
 if member.active and member.role='CLINIC_ADMIN' and
   (operation='deactivate' or (operation='edit' and assigned<>'CLINIC_ADMIN')) and not exists(
    select from public.clinic_members m join public.profiles p on p.id=m.user_id
    join auth.users u on u.id=m.user_id where m.clinic_id=tenant and m.id<>target
    and m.active and m.role='CLINIC_ADMIN' and p.enabled and u.deleted_at is null
    and (u.banned_until is null or u.banned_until<=statement_timestamp()))
 then raise exception using errcode='P0001',message='last_admin'; end if;
 if operation='edit' then
   update public.clinic_members set role=assigned,staff_info=staff_info||info where id=target;
 else
   update public.clinic_members set active=(operation='activate') where id=target;
 end if;
 return '{}'::jsonb;
end $$;
revoke all on function public.staff_directory(uuid),public.staff_photo(uuid,uuid),public.my_staff_invites(),
 public.manage_staff(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.staff_directory(uuid),public.staff_photo(uuid,uuid),public.my_staff_invites() to authenticated;
grant execute on function public.manage_staff(uuid,uuid,uuid,text,jsonb) to service_role;
