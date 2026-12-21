-- Only Auth's administrative invitation flow sets invited_at. Provision identity
-- without inferring any hospital, owner or platform grant from user metadata.
create function vetpulse_private.invited_profile() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.profiles(id, display_name)
    values(new.id, 'VetPulse user') on conflict (id) do nothing;
  return new;
end $$;
revoke all on function vetpulse_private.invited_profile() from public,anon,authenticated,service_role;
create trigger vetpulse_invited_user after insert or update of invited_at on auth.users
  for each row when (new.invited_at is not null)
  execute function vetpulse_private.invited_profile();
