-- Validate both the current session and the token. Payment review uses a
-- service-only RPC which reconstructs the subject and session after the Edge
-- Function validates the caller's token and its assurance level.
create or replace function vetpulse_private.is_super() returns boolean
language sql stable security definer set search_path='' as $$
  select vetpulse_private.enabled()
    and (coalesce(auth.jwt()->>'aal','')='aal2'
      or coalesce(current_setting('role',true),'')='service_role')
    and exists (
      select from public.platform_admins a
      join auth.sessions s on s.user_id=a.user_id
      where a.user_id=auth.uid() and a.active
        and s.id=(auth.jwt()->>'session_id')::uuid and s.aal='aal2'
    )
$$;
