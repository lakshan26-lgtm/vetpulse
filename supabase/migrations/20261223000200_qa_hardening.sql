-- Only trusted definer routines use these tables. Keep existing revocations and
-- add default-deny row security if a future grant accidentally broadens access.
alter table vetpulse_private.trial_changes enable row level security;
alter table vetpulse_private.staff_invites enable row level security;

-- Verification is looked up by authenticated account for every API request.
create index owner_grants_by_account on vetpulse_private.owner_grants(user_id,clinic_id);
create index owner_requests_pending on vetpulse_private.owner_requests(clinic_id,starts_at)
 where status='PENDING';
create index owner_releases_by_pet on vetpulse_private.owner_releases(clinic_id,pet_id,kind);
