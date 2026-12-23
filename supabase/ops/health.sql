-- Trusted operator only. Return aggregates without row contents.
begin read only;
select count(*) filter(where state='active') active_connections,
 count(*) filter(where wait_event_type='Lock') lock_waiters
 from pg_stat_activity where datname=current_database();
select count(*) as unprotected_tables from pg_class
 where relnamespace in ('public'::regnamespace,'vetpulse_private'::regnamespace)
 and relkind in ('r','p') and not relrowsecurity;
select count(*) filter(where status='PENDING' and available_at<now()-interval '15 minutes') delayed,
 count(*) filter(where status='PROCESSING' and lease_until<now()) abandoned,
 count(*) filter(where status='FAILED' and updated_at>now()-interval '1 hour') recently_failed
 from public.notification_queue;
select count(*) as missing_or_public_buckets from unnest(array['payment-evidence','hospital-logos',
 'directory-photos','patient-documents','clinical-files','vaccination-documents','inbox-files']) as b(name)
 where not exists(select from storage.buckets s where s.id=b.name and not s.public);
select count(*) filter(where not indisvalid or not indisready) as invalid_indexes from pg_index;
commit;
