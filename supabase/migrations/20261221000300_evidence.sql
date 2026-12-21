insert into storage.buckets(id,name,public) values ('payment-evidence','payment-evidence',false);

-- One immutable object per submission. The full path is derived from protected rows.
create policy upload_pending_evidence on storage.objects for insert to authenticated
with check (
  bucket_id='payment-evidence' and owner_id=auth.uid()::text
  and exists (
    select from public.payments p
    join public.subscriptions s on (s.clinic_id,s.id)=(p.clinic_id,p.subscription_id)
    where p.submitted_by=auth.uid() and p.status='pending' and s.status='pending'
      and vetpulse_private.member_role(p.clinic_id)='CLINIC_ADMIN'
      and storage.objects.name=p.clinic_id::text||'/'||p.id::text
  )
);
create policy download_own_evidence on storage.objects for select to authenticated
using (
  bucket_id='payment-evidence' and owner_id=auth.uid()::text
  and exists (
    select from public.payments p where p.submitted_by=auth.uid()
      and vetpulse_private.member_role(p.clinic_id)='CLINIC_ADMIN'
      and storage.objects.name=p.clinic_id::text||'/'||p.id::text
  )
);
