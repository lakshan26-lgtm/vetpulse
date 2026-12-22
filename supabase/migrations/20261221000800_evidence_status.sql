-- Respect both payment and object policies without returning object metadata.
create function public.uploaded_payments() returns setof uuid
language sql stable security invoker set search_path='' as $$
 select p.id from public.payments p join storage.objects o
 on o.bucket_id='payment-evidence' and o.name=p.clinic_id::text||'/'||p.id::text
$$;
revoke all on function public.uploaded_payments() from public,anon;
grant execute on function public.uploaded_payments() to authenticated;
