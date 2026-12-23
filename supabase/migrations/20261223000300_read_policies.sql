-- An uncorrelated membership subquery can be hashed once per statement.
-- clinic_members also enforces own_membership and require_live_account.
do $$
declare relation text;
begin
 foreach relation in array array['pets','pet_owners','pet_owner_links'] loop
  execute format($policy$
   alter policy staff_directory_read on public.%I using (
    clinic_id in (select m.clinic_id from public.clinic_members m
      where m.user_id=(select auth.uid()) and m.active and m.role in ('CLINIC_ADMIN','VET','RECEPTIONIST'))
   )$policy$,relation);
 end loop;
end $$;

alter policy booking_read on public.appointments using (
 clinic_id in (select m.clinic_id from public.clinic_members m
  where m.user_id=(select auth.uid()) and m.active and m.role in ('CLINIC_ADMIN','RECEPTIONIST'))
 or (vet_id=(select auth.uid()) and clinic_id in (
  select m.clinic_id from public.clinic_members m
  where m.user_id=(select auth.uid()) and m.active and m.role='VET'))
);
