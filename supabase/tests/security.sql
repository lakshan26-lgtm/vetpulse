-- Run against the disposable local seed only. Roll back even successful mutations.
begin;
create function pg_temp.check_ok(result boolean, label text) returns void language plpgsql as $$
begin
  if result is not true then raise exception 'FAIL %', label; end if;
  raise notice 'PASS %', label;
end $$;
create function pg_temp.denied(stmt text, label text) returns void language plpgsql as $$
declare n bigint;
begin
  begin
    execute stmt;
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FAIL % allowed % rows',label,n; end if;
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS %',label;
end $$;

select pg_temp.check_ok((select count(*)=41 and bool_and(relrowsecurity) from pg_class
 where relnamespace='public'::regnamespace and relkind='r'),'forty-one tables protected');
select pg_temp.check_ok((select not public from storage.buckets where id='payment-evidence'),'private bucket');
select pg_temp.check_ok(not exists (
 select from pg_class where relnamespace in ('public'::regnamespace,'vetpulse_private'::regnamespace)
 and relkind in ('r','p') and not relrowsecurity
),'all application tables have row security');
select pg_temp.check_ok(not exists (
 select from pg_class where relnamespace='vetpulse_private'::regnamespace and relkind in ('r','p','v')
 and (has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
 or has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'))
),'private application tables and views deny client access');

-- Composite foreign key must reject even a trusted writer using a foreign subscription.
do $$
begin
  insert into public.payments(clinic_id,subscription_id,submitted_by)
    select '10000000-0000-4000-8000-000000000001',id,'00000000-0000-4000-8000-000000000002'
    from public.subscriptions where clinic_id='10000000-0000-4000-8000-000000000002';
  raise exception 'FAIL mixed tenant reference';
exception when foreign_key_violation then raise notice 'PASS mixed tenant reference';
end $$;

select pg_temp.check_ok(not exists (
  select from pg_class where relnamespace='public'::regnamespace and relkind='r'
    and (has_table_privilege('anon',oid,'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')
      or has_table_privilege('authenticated',oid,'DELETE, TRUNCATE'))
),'no accidental broad grants');
insert into auth.sessions(id,user_id) select id,id from public.profiles
  where id between '00000000-0000-4000-8000-000000000001' and '00000000-0000-4000-8000-000000000007';
update auth.sessions set aal='aal2' where user_id='00000000-0000-4000-8000-000000000001';
create function pg_temp.as_user(subject uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub',subject::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',subject,'session_id',subject,
    'aal',case when subject='00000000-0000-4000-8000-000000000001' then 'aal2' else 'aal1' end,
    'user_metadata',jsonb_build_object('role','SUPER_ADMIN'))::text,true);
end $$;
set local role anon;
select pg_temp.denied('select public.platform_dashboard()','anonymous dashboard');
select pg_temp.denied('select * from public.my_access()','anonymous access snapshot');
select pg_temp.denied('select public.onboard_clinic(''fake'',null,now(),now())','anonymous onboarding');
select pg_temp.denied('select * from public.clinics','anonymous');
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
savepoint patients;
\set willow '10000000-0000-4000-8000-000000000001'
\set cedar '10000000-0000-4000-8000-000000000002'
select pg_temp.denied('insert into public.pets default values','no direct patient inserts');
select pg_temp.denied(format('select public.save_directory(%L,''owner'',''{}'')',:'cedar'),'foreign registration');
select pg_temp.denied('insert into storage.objects(bucket_id,name,owner_id) values(''directory-photos'',''10000000-0000-4000-8000-000000000002/30000000-0000-4000-8000-000000000002.png'',auth.uid()::text)','foreign photo upload');
\set photo '10000000-0000-4000-8000-000000000001/30000000-0000-4000-8000-000000000002.png'
insert into storage.objects(bucket_id,name,owner_id) values('directory-photos',:'photo',auth.uid()::text);
select pg_temp.denied('select * from storage.objects where bucket_id=''directory-photos''','unattached photos private');
select public.save_directory(:'willow','pet',jsonb_build_object('name','Tess','species','Cat','photo',:'photo'),
 '{}','{"first_name":"Robin","last_name":"Test","telephone":"123-456","email":"test@example.org","channel":"Email","consent":true}') as patient \gset
select primary_owner_id as first_owner from public.pets where id=:'patient' \gset
select pg_temp.check_ok((select count(*)=1 from storage.objects where bucket_id='directory-photos'),'linked upload private read');
select pg_temp.check_ok((select consent from public.pet_owners where id=:'first_owner'),'atomic owner and consent');
select public.save_directory(:'willow','owner','{"first_name":"Second","last_name":"Test"}') as second_owner \gset
select public.save_directory(:'willow','pet',jsonb_build_object('name','Pip','species','Dog','primary_owner_id',:'second_owner'),
 array[:'first_owner'::uuid,:'second_owner'::uuid]) as second_pet \gset
select pg_temp.check_ok((select count(*)=2 from public.pet_owner_links where owner_id=:'first_owner'),'two patients per owner');
select pg_temp.check_ok(public.clinic_dashboard(:'willow') @> '{"patients":2,"owners":2,"distribution":[{"species":"Dog","total":1}]}','patient dashboard counts');
select pg_temp.check_ok((select count(*)=2 from public.pet_owner_links where pet_id=:'second_pet'),'multiple owners');
select public.save_directory(:'willow','pet',to_jsonb(p)||jsonb_build_object('primary_owner_id',:'first_owner','name','Pepper'),array[:'first_owner'::uuid]) from public.pets p where id=:'second_pet';
select pg_temp.check_ok((select count(*)=1 from public.pet_owner_links where pet_id=:'second_pet'),'replace primary and remove link');
select pg_temp.check_ok((select count(*)=2 from public.patient_history(:'willow',:'second_pet')),'patient audit history');
select public.save_directory(:'willow','owner',to_jsonb(o)||'{"consent":false}') from public.pet_owners o where id=:'first_owner';
select pg_temp.check_ok((select not consent from public.pet_owners where id=:'first_owner'),'withdraw consent');
savepoint calendar;
\set vet '00000000-0000-4000-8000-000000000003'
select pg_temp.check_ok((select count(*)=8 from public.appointment_types),'eight types per tenant');
select public.configure_calendar(:'willow','timezone','{"zone":"Asia/Colombo"}');
select id as category from public.appointment_types where name='Surgery' \gset
select public.configure_calendar(:'willow','type',jsonb_build_object('id',:'category','minutes',45,'colour','#112233'));
select public.configure_calendar(:'willow','hours','{"weekday":1,"opens":"08:00","closes":"17:00","is_break":false}');
select public.configure_calendar(:'willow','hours','{"vet_id":"00000000-0000-4000-8000-000000000003","weekday":1,"opens":"09:00","closes":"18:00","is_break":false}');
select public.configure_calendar(:'willow','hours','{"vet_id":"00000000-0000-4000-8000-000000000003","weekday":1,"opens":"12:00","closes":"13:00","is_break":true}');
select public.configure_calendar(:'willow','leave','{"vet_id":"00000000-0000-4000-8000-000000000003","start":"2030-01-07T14:00","end":"2030-01-07T15:00"}');
select pg_temp.check_ok((select count(*)=18 from public.appointment_slots(:'willow',:'vet','2030-01-07',45,:'patient')),'slots exclude breaks leave and closed hours');
select jsonb_build_object('pet_id',:'patient','owner_id',:'first_owner','vet_id',:'vet','type_id',:'category',
 'reason','Visit','priority','Routine','local_start','2030-01-07T09:00') as visit \gset
create function pg_temp.reject_booking(stmt text,expected text,label text) returns void language plpgsql as $$
begin
 begin execute stmt;
 exception when others then
 if sqlerrm=expected or sqlstate=expected then raise notice 'PASS %',label;return;end if;raise;
 end;
 raise exception 'FAIL %',label;
end $$;
select pg_temp.reject_booking(format('select public.book_appointment(%L,%L)',:'willow',:'visit'::jsonb||'{"local_start":"2030-01-07T11:45"}'),'unavailable','overlapping break denied');
select pg_temp.reject_booking(format('select public.book_appointment(%L,%L)',:'willow',:'visit'::jsonb||'{"local_start":"2030-01-07T14:15"}'),'unavailable','leave denied');
select pg_temp.denied(format('select public.book_appointment(%L,%L)',:'cedar',:'visit'),'foreign booking denied');
select pg_temp.as_user('00000000-0000-4000-8000-000000000004');
select pg_temp.denied(format('select public.configure_calendar(%L,''timezone'',''{}'')',:'willow'),'reception cannot configure');
select public.book_appointment(:'willow',:'visit') as appt \gset
select pg_temp.check_ok((select starts_at='2030-01-07 03:30+00' and ends_at-starts_at=interval '45 minutes' and created_by=auth.uid() from public.appointments where id=:'appt'),'timezone and configured duration');
select pg_temp.reject_booking(format('select public.book_appointment(%L,%L)',:'willow',:'visit'::jsonb||jsonb_build_object('pet_id',:'second_pet')),'23P01','vet overlap rejected');
select public.book_appointment(:'willow',to_jsonb(a)||'{"local_start":"2030-01-07T10:00"}') from public.appointments a where id=:'appt';
select pg_temp.check_ok((select starts_at='2030-01-07 04:30+00' from public.appointments where id=:'appt'),'reschedule');
select pg_temp.reject_booking(format('select public.change_appointment_status(clinic_id,id,updated_at,''COMPLETED'') from public.appointments where id=%L',:'appt'),'invalid_transition','cannot skip workflow');
select public.change_appointment_status(clinic_id,id,updated_at,'CONFIRMED') from public.appointments where id=:'appt';
select public.change_appointment_status(clinic_id,id,updated_at,'CHECKED_IN') from public.appointments where id=:'appt';
select pg_temp.as_user(:'vet');
select pg_temp.denied(format('select public.book_appointment(%L,%L)',:'willow',:'visit'),'vet booking denied');
select public.change_appointment_status(clinic_id,id,updated_at,'IN_PROGRESS') from public.appointments where id=:'appt';
select public.change_appointment_status(clinic_id,id,updated_at,'COMPLETED') from public.appointments where id=:'appt';
select pg_temp.check_ok((select count(*)=5 from public.appointment_status_history where appointment_id=:'appt'),'assigned veterinarian completes with history');
select pg_temp.as_user('00000000-0000-4000-8000-000000000005');
select pg_temp.denied('select * from public.appointments','foreign schedule hidden');
select pg_temp.denied(format('select public.book_appointment(%L,%L)',:'cedar',:'visit'),'expired booking denied');
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
select public.book_appointment(:'willow',:'visit'::jsonb||'{"walk_in":true}') as walk \gset
select pg_temp.check_ok((select status='CHECKED_IN' from public.appointments where id=:'walk'),'walk-in checked in');
select public.change_appointment_status(clinic_id,id,updated_at,'CANCELLED','Patient left') from public.appointments where id=:'walk';
select public.book_appointment(:'willow',:'visit') as replacement \gset
select public.change_appointment_status(clinic_id,id,updated_at,'NO_SHOW') from public.appointments where id=:'replacement';
select pg_temp.check_ok((select status='NO_SHOW' from public.appointments where id=:'replacement'),'cancelled slot reusable and no-show');
select pg_temp.as_user(:'vet');
\set clinical_path '10000000-0000-4000-8000-000000000001/30000000-0000-4000-8000-000000000009'
insert into storage.objects(bucket_id,name,owner_id) values('clinical-files',:'clinical_path',auth.uid()::text);
select pg_temp.denied('select * from storage.objects where bucket_id=''clinical-files''','unattached clinical file not readable');
select jsonb_build_object('soap',jsonb_build_object('chief_complaint','Synthetic visit'),
 'vitals','{"weight_kg":12}'::jsonb,'diagnoses','{"confirmed":"Synthetic finding"}'::jsonb,
 'prescriptions','[{"medication":"Fixture","dosage":"Fixture","unit":"Fixture","route":"Fixture","frequency":"Fixture","duration":"Fixture"}]'::jsonb,
 'attachments',jsonb_build_array(jsonb_build_object('path',:'clinical_path','category','Lab report','filename','report.pdf'))) as clinical \gset
select public.save_medical_record(:'willow',null,0,:'patient',:'appt','draft',:'clinical') as emr \gset
select pg_temp.check_ok((select revision=1 and status='DRAFT' from public.medical_records where id=:'emr'),'saved appointment draft');
select pg_temp.reject_booking(format('select public.save_medical_record(%L,null,0,%L,%L,''draft'',%L)',:'willow',:'patient',:'appt',:'clinical'),'23505','one record per appointment');
select public.save_medical_record(:'willow',:'emr',1,null,null,'finalize',:'clinical');
select pg_temp.denied('update public.medical_record_versions set soap=''{}''','versions cannot be overwritten');
select pg_temp.denied('delete from public.medical_records','records cannot be deleted');
select pg_temp.reject_booking(format('select public.save_medical_record(%L,%L,2,null,null,''draft'',%L)',:'willow',:'emr',:'clinical'),'invalid_transition','cannot reopen finalized record');
select pg_temp.reject_booking(format('select public.save_medical_record(%L,%L,2,null,null,''amend'',%L)',:'willow',:'emr',:'clinical'),'amendment_reason_required','amendment reason required');
select public.save_medical_record(:'willow',:'emr',2,null,null,'amend',:'clinical'::jsonb||'{"reason":"Correction","soap":{"chief_complaint":"Revised"}}');
select pg_temp.check_ok((select count(*)=3 from public.medical_record_versions where record_id=:'emr'),'three immutable versions');
select pg_temp.check_ok((select soap->>'chief_complaint'='Synthetic visit' from public.medical_record_versions where record_id=:'emr' and status='FINALIZED'),'original remains unchanged');
select pg_temp.check_ok((select count(*)=3 and bool_and(prescriber=auth.uid()) from public.medical_record_prescriptions),'prescriber attributed server-side');
select pg_temp.check_ok((select count(*)=1 from storage.objects where bucket_id='clinical-files'),'linked clinical file readable');
select pg_temp.reject_booking(format('select public.save_medical_record(%L,%L,2,null,null,''amend'',%L)',:'willow',:'emr',:'clinical'),'stale_record','stale amendment denied');
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
select pg_temp.denied('select * from public.medical_records','admin clinical read denied by current matrix');
select pg_temp.denied(format('select public.save_medical_record(%L,null,0,%L,null,''draft'',%L)',:'willow',:'patient',:'clinical'),'admin clinical mutation denied');
select pg_temp.as_user('00000000-0000-4000-8000-000000000004');
select pg_temp.denied('select * from public.medical_record_attachments','reception clinical attachments denied');
select pg_temp.as_user('00000000-0000-4000-8000-000000000006');
select pg_temp.denied('select * from public.medical_record_versions','foreign vet clinical read denied');
select pg_temp.denied(format('select public.save_medical_record(%L,null,0,%L,null,''draft'',%L)',:'cedar',:'patient',:'clinical'),'expired vet clinical mutation denied');
select pg_temp.denied('select * from storage.objects where bucket_id=''clinical-files''','foreign clinical downloads denied');
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
select public.vaccine_catalog_save(:'willow','{"name":"Fixture vaccine","code":"TEST","species":"Cat","interval_count":1,"interval_unit":"months"}') as vaccine \gset
select pg_temp.denied(format('select public.vaccine_record_save(%L,''{}'')',:'willow'),'admin cannot finalize vaccine');
select pg_temp.as_user(:'vet');
select public.vaccine_catalog_save(:'willow',jsonb_build_object('id',:'vaccine'),true);
select pg_temp.check_ok(public.vaccine_due_preview(:'willow',:'vaccine','2024-01-31')='2024-02-29','vaccine month interval preserves calendar semantics');
select (statement_timestamp() at time zone 'Asia/Colombo')::date as now_day \gset
select public.vaccine_schedule_save(:'willow',:'patient',:'vaccine',:'now_day'::date-1,'SCHEDULED') as overdue_task \gset
select public.vaccine_schedule_save(:'willow',:'patient',:'vaccine',:'now_day','SCHEDULED') as today_task \gset
select public.vaccine_schedule_save(:'willow',:'patient',:'vaccine',:'now_day'::date+7,'SCHEDULED') as soon_task \gset
select pg_temp.check_ok(public.vaccine_compliance(:'willow') @> '{"eligible":1,"current":0,"overdue":1,"today":1,"within7":1}','compliance excludes patients without schedules');
\set vaccine_document '10000000-0000-4000-8000-000000000001/30000000-0000-4000-8000-000000000019'
insert into storage.objects(bucket_id,name,owner_id) values('vaccination-documents',:'vaccine_document',auth.uid()::text);
select pg_temp.denied('select * from storage.objects where bucket_id=''vaccination-documents''','unlinked vaccine document inaccessible');
select jsonb_build_object('pet_id',:'patient','vaccine_id',:'vaccine','appointment_id',:'appt',
 'schedule_id',:'today_task','administered',:'now_day','dose','Synthetic dose','batch','A123',
 'document_path',:'vaccine_document','external',true) as dose \gset
select public.vaccine_record_save(:'willow',:'dose') as vaccination \gset
select pg_temp.check_ok((select status='COMPLETED' from public.vaccine_due_feed(:'willow') where id=:'today_task'),'scheduled dose completed separately');
select pg_temp.check_ok((select next_due=(:'now_day'::date+interval '1 month')::date from public.vaccination_record_versions where record_id=:'vaccination'),'approved vaccine due date stored');
select pg_temp.check_ok((select count(*)=1 from storage.objects where bucket_id='vaccination-documents'),'linked vaccination document visible');
select pg_temp.reject_booking(format('select public.vaccine_record_save(%L,%L)',:'willow',:'dose'),'23505','one administration of a catalogue product per appointment');
select jsonb_build_object('id',:'vaccination','revision',1,'administered',:'now_day','dose','Synthetic dose','batch','B234','next_due',:'now_day'::date+9,'amendment_reason','Correct batch','document_path',:'vaccine_document') as correction \gset
select pg_temp.reject_booking(format('select public.vaccine_record_save(%L,%L)',:'willow',:'correction'),'23514','date override requires reason');
select public.vaccine_record_save(:'willow',:'correction'::jsonb||'{"override_reason":"Fixture reason"}');
select pg_temp.check_ok((select count(*)=2 and bool_or(batch='A123') and bool_or(override_reason='Fixture reason') from public.vaccination_record_versions where record_id=:'vaccination'),'original and override retained');
select pg_temp.denied('update public.vaccination_record_versions set batch=''changed''','no direct edits to vaccination history');
select public.issue_vaccination_certificate(:'willow',:'patient') as certificate \gset
select pg_temp.check_ok((select content->'history'->0->>'batch'='B234' from public.vaccination_certificates where id=:'certificate'),'certificate snapshots latest version');
select pg_temp.as_user('00000000-0000-4000-8000-000000000004');
select pg_temp.check_ok((select count(*)>0 from public.vaccine_due_feed(:'willow')),'reception can view schedule');
select pg_temp.denied('select * from public.vaccination_record_versions','reception cannot read clinical doses');
select pg_temp.as_user('00000000-0000-4000-8000-000000000006');
select pg_temp.denied('select * from public.pet_vaccinations','foreign vet sees no vaccination records');
select pg_temp.denied(format('select public.vaccine_record_save(%L,%L)',:'cedar',:'dose'),'expired vet cannot record vaccination');
select pg_temp.denied('select * from storage.objects where bucket_id=''vaccination-documents''','foreign vet cannot read vaccination files');
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
select public.configure_notifications(:'willow','template','{"channel":"EMAIL","language":"en","subject":"Reminder from {{hospital_name}}","body":"Hello {{owner_name}}, {{pet_name}} is due {{vaccination_due_date}}."}');
select pg_temp.reject_booking(format('select public.configure_notifications(%L,''template'',''{"channel":"SMS","language":"en","subject":"","body":"{{password}}"}'')',:'willow'),'invalid_template','unknown notification variable denied');
select public.configure_notifications(:'willow','rule','{"code":"VAC_OVERDUE_7","offset_days":1,"send_at":"00:00","enabled":true}');
select public.configure_notifications(:'willow','rule','{"code":"VAC_DUE","offset_days":0,"send_at":"00:00","enabled":true}');
select public.configure_notifications(:'willow','preference',jsonb_build_object('owner_id',:'first_owner','channel','EMAIL','language','en','opt_in',true,'preferred',true));
select pg_temp.check_ok((select count(*)=1 from public.notification_logs where event='CONSENT'),'channel consent history');
select pg_temp.denied('select * from public.claim_notifications()','browser cannot claim jobs');
set local role service_role;
select pg_temp.check_ok(public.generate_notifications()=0,'no notifications without general consent');
reset role;
update public.pet_owners set consent=true where id=:'first_owner';
set local role authenticated;
select public.inbox_action(:'willow','start',jsonb_build_object('owner',:'first_owner','pet',:'patient','channel','EMAIL')) as thread \gset
select public.inbox_action(:'willow','assign',jsonb_build_object('thread',:'thread','staff','00000000-0000-4000-8000-000000000003'));
select pg_temp.check_ok((select count(*)=1 from public.conversation_assignments),'assignment recorded');
select public.inbox_action(:'willow','note',jsonb_build_object('thread',:'thread','body','Private'));
select pg_temp.denied('select public.inbox_claim()','client cannot dispatch');
select pg_temp.denied('update public.messages set body=''forged''','message tampering');
select pg_temp.denied('select public.inbox_receive(''{}'')','client cannot forge inbound');
select jsonb_build_object('clinic',:'willow','id','test','channel','EMAIL','sender','test@example.org','body','Hello','verifiedOwner',:'first_owner','pet',:'patient') as evt \gset
set local role service_role;
select pg_temp.check_ok(public.inbox_claim() is null,'internal note never dispatched');
select pg_temp.check_ok(public.inbox_receive(:'evt')=:'thread','signed owner match');
select pg_temp.check_ok(public.inbox_receive(:'evt')=:'thread','repeat webhook');
select public.inbox_receive((:'evt'::jsonb-'verifiedOwner')||'{"id":"unknown"}') as review \gset
set local role authenticated;
select pg_temp.check_ok((select owner_id is null from public.conversations where id=:'review'),'contact alone never matches');
select pg_temp.check_ok((select count(*)=1 from public.messages where conversation_id=:'thread' and kind='INBOUND'),'no duplicate inbound');
select public.inbox_action(:'willow','read',jsonb_build_object('thread',:'thread','seen',(select jsonb_agg(id) from public.messages)));
select pg_temp.check_ok((select count(*)=1 from public.message_read_receipts),'personal receipt');
select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
select pg_temp.denied('select * from public.message_read_receipts','receipt privacy');
select pg_temp.as_user('00000000-0000-4000-8000-000000000004');
select pg_temp.check_ok((select count(*)=1 from public.messages where kind='NOTE'),'reception shares staff notes');
select public.inbox_action(:'willow','assign',jsonb_build_object('thread',:'thread','staff',auth.uid()));
select pg_temp.check_ok((select count(*)=2 from public.conversation_assignments),'transfer preserves previous assignment');
select public.inbox_action(:'willow','status',jsonb_build_object('thread',:'thread','status','ARCHIVED'));
select pg_temp.reject_booking(format('select public.inbox_action(%L,''send'',%L)',:'willow',jsonb_build_object('thread',:'thread','body','Blocked')),'invalid_message','archived thread blocks replies');
select public.inbox_action(:'willow','status',jsonb_build_object('thread',:'thread','status','OPEN'));
select pg_temp.reject_booking(format('select public.inbox_action(%L,''send'',%L)',:'willow',jsonb_build_object('thread',:'review','body','Blocked')),'delivery_blocked','unverified sender cannot receive reply');
select jsonb_build_object('thread',:'thread','body','Acknowledged','request',gen_random_uuid()) as reply \gset
select public.inbox_action(:'willow','send',:'reply');
select public.inbox_action(:'willow','send',:'reply');
select pg_temp.check_ok((select count(*)=1 from public.messages where kind='OUTBOUND'),'outbound request replay deduplicated');
set local role service_role;
select public.inbox_claim() as claimed_reply \gset
select public.inbox_finish((:'claimed_reply'::jsonb->>'id')::uuid,1,'DELIVERED','mock-receipt');
select public.inbox_finish((:'claimed_reply'::jsonb->>'id')::uuid,1,'FAILED',null);
set local role authenticated;
select pg_temp.check_ok((select delivery='DELIVERED' from public.messages where kind='OUTBOUND'),'late duplicate result ignored');
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select pg_temp.denied('select * from public.messages','platform alone cannot read messages');
select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
select public.inbox_action(:'willow','send',jsonb_build_object('thread',:'thread','body','Reply'));
set local role service_role;
select public.inbox_claim() as outbound \gset
select pg_temp.check_ok(:'outbound'::jsonb->>'body'='Reply','worker claims only outbound');
select public.inbox_finish((:'outbound'::jsonb->>'id')::uuid,1,'FAILED',null);
set local role authenticated;
select public.inbox_action(:'willow','retry',jsonb_build_object('thread',:'thread','message',:'outbound'::jsonb->>'id'));
select pg_temp.check_ok(exists(select from pg_publication_tables where pubname='supabase_realtime' and tablename='conversations'),'inbox realtime publication');
\set inbox_path '10000000-0000-4000-8000-000000000001/30000000-0000-4000-8000-000000000001.pdf'
insert into storage.objects(bucket_id,name,owner_id,metadata) values('inbox-files',:'inbox_path',auth.uid()::text,'{"size":16,"mimetype":"application/pdf"}');
select pg_temp.denied('select * from storage.objects where bucket_id=''inbox-files''','unlinked private upload');
select public.inbox_action(:'willow','send',jsonb_build_object('thread',:'thread','body','Attached','path',:'inbox_path'));
select pg_temp.check_ok((select count(*)=1 from storage.objects where bucket_id='inbox-files'),'linked file readable by clinic staff');
select pg_temp.denied('insert into storage.objects(bucket_id,name,owner_id) values(''inbox-files'',''10000000-0000-4000-8000-000000000002/30000000-0000-4000-8000-000000000002.png'',auth.uid()::text)','foreign attachment upload');
select pg_temp.as_user('00000000-0000-4000-8000-000000000006');
select pg_temp.denied('select * from public.messages','foreign inbox hidden');
select pg_temp.denied('select * from storage.objects where bucket_id=''inbox-files''','foreign attachment hidden');
select pg_temp.denied(format('select public.inbox_action(%L,''note'',''{}'')',:'willow'),'foreign inbox denied');
select pg_temp.denied(format('select public.inbox_action(%L,''start'',''{}'')',:'cedar'),'expired inbox denied');
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
set local role service_role;
select pg_temp.check_ok(public.generate_notifications()=2,'eligible current and upcoming schedule generated');
select pg_temp.check_ok(public.generate_notifications()=0,'queue generation is idempotent');
select id as job,token from public.claim_notifications() \gset
select pg_temp.check_ok((select count(*)=0 from public.claim_notifications()),'claimed notification unavailable to other worker');
select pg_temp.check_ok(public.prepare_notification(:'job',:'token') @> '{"channel":"EMAIL","recipient":"test@example.org"}','consented notification rendered before dispatch');
select pg_temp.check_ok(public.prepare_notification(:'job',:'token') is null,'claim cannot reserve two attempts');
select public.finish_notification(:'job',:'token','transient_error');
reset role;
select pg_temp.check_ok((select status='PENDING' and available_at>clock_timestamp() and attempts=1 from public.notification_queue where id=:'job'),'transient failure backs off');
update public.notification_queue set available_at=now() where id=:'job';
set local role authenticated;
select public.configure_notifications(:'willow','preference',jsonb_build_object('owner_id',:'first_owner','channel','EMAIL','language','en','opt_in',false,'preferred',true));
set local role service_role;
select pg_temp.check_ok(public.inbox_claim() is null,'opt-out blocks queued reply and retry');
set local role service_role;
select token from public.claim_notifications() where id=:'job' \gset
select pg_temp.check_ok(public.prepare_notification(:'job',:'token') is null,'consent withdrawal prevents a retry');
reset role;
select pg_temp.check_ok((select status='SKIPPED' from public.notification_queue where id=:'job'),'withdrawn consent recorded as skipped');
-- Reopen the fixture job to verify overnight quiet hours with the current hospital clock.
update public.notification_queue set status='PENDING',available_at=now() where id=:'job';
savepoint reporting_checks;
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
select pg_temp.check_ok((select value=(select count(*) from public.pets where clinic_id=:'willow') from public.report_metrics(:'willow','patients',current_date,current_date) where label='Registered pets'),'report pet count matches source');
select pg_temp.check_ok((select value=(select count(*) from public.appointments where clinic_id=:'willow' and (starts_at at time zone 'Asia/Colombo')::date='2030-01-07') from public.report_metrics(:'willow','appointments','2030-01-07','2030-01-07') where label='Appointments'),'appointment report uses local booking date');
select pg_temp.check_ok((select value=0 from public.report_metrics(:'willow','appointments','2030-01-06','2030-01-06') where label='Appointments'),'appointment date filter excludes adjacent local date');
select public.configure_calendar(:'willow','timezone','{"zone":"America/Los_Angeles"}');
select pg_temp.check_ok((select value>0 from public.report_metrics(:'willow','appointments','2030-01-06','2030-01-06') where label='Appointments'),'report includes late evening appointments that fall on the next UTC date');
select public.configure_calendar(:'willow','timezone','{"zone":"Asia/Colombo"}');

select pg_temp.check_ok((select value is null from public.report_metrics(:'willow','appointments','2000-01-01','2000-01-01') where label='Completion rate (%)'),'no rate on zero denominator');
select pg_temp.denied(format('select * from public.report_metrics(%L,''clinical'',current_date,current_date)',:'willow'),'administrator blocked from clinical analytics');
select pg_temp.denied(format('select * from public.report_metrics(%L,''patients'',current_date,current_date)',:'cedar'),'other hospital report denied');
select pg_temp.denied('select * from public.report_metrics(null,''platform'',current_date,current_date)','staff blocked from platform revenue');
select pg_temp.check_ok((select value=(public.vaccine_compliance(:'willow')->>'eligible')::numeric from public.report_metrics(:'willow','vaccinations',current_date,current_date) where label='Eligible patients'),'report reuses M12 eligibility');
select count(*) from public.report_vaccine_schedule(:'willow',0,10);
select count(*) from public.report_metrics(:'willow','staff',current_date,current_date);
select count(*) from public.report_metrics(:'willow','communication',current_date,current_date);
select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
select count(*) from public.report_metrics(:'willow','clinical',current_date,current_date);
select pg_temp.denied(format('select * from public.report_metrics(%L,''staff'',current_date,current_date)',:'willow'),'vet blocked from staffing analytics');
select pg_temp.as_user('00000000-0000-4000-8000-000000000005');
select pg_temp.check_ok((select value=0 from public.report_metrics(:'cedar','patients',current_date,current_date) where label='Registered pets'),'expired clinic can read its own report');
select pg_temp.as_user('00000000-0000-4000-8000-000000000004');
select pg_temp.denied(format('select public.reporting_context(%L)',:'willow'),'receptionist blocked from reporting centre');
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select pg_temp.check_ok((select value>=2 from public.report_metrics(null,'platform',current_date-100,current_date) where label='Hospitals'),'platform sees hospital aggregates');
select pg_temp.check_ok((select value=0 from public.report_metrics(null,'platform','2000-01-01','2000-01-01') where label='Pending payment verification'),'platform reports handle empty payment data');

select pg_temp.denied(format('select * from public.report_metrics(%L,''patients'',current_date,current_date)',:'willow'),'platform role cannot read hospital analytics');
reset role;
rollback to reporting_checks;
set local role authenticated;
select public.configure_notifications(:'willow','preference',jsonb_build_object('owner_id',:'first_owner','channel','EMAIL','language','en','opt_in',true,'preferred',true,
 'quiet_start',((clock_timestamp() at time zone 'Asia/Colombo')::time-interval '1 hour')::text,
 'quiet_end',((clock_timestamp() at time zone 'Asia/Colombo')::time+interval '1 hour')::text));
set local role service_role;
select token from public.claim_notifications() where id=:'job' \gset
select pg_temp.check_ok(public.prepare_notification(:'job',:'token') is null,'quiet hours defer delivery');
reset role;
select pg_temp.check_ok((select status='PENDING' and available_at>clock_timestamp() and attempts=1 from public.notification_queue where id=:'job'),'quiet hours do not consume attempt');
update public.notification_queue set available_at=now() where id=:'job';
update public.vaccination_schedules set state='CANCELLED' where id=:'overdue_task';
set local role service_role;
select token from public.claim_notifications() where id=:'job' \gset
select pg_temp.check_ok(public.prepare_notification(:'job',:'token') is null,'cancelled schedule stops dispatch');
reset role;
select pg_temp.check_ok((select status='CANCELLED' from public.notification_queue where id=:'job'),'cancelled queued reminder status');
set local role authenticated;
select public.manage_notification(:'willow','test') as test_job \gset
select pg_temp.denied('select claim_token from public.notification_queue','browser cannot read claim credentials');
set local role service_role;
select token from public.claim_notifications() where id=:'test_job' \gset
select pg_temp.check_ok(public.prepare_notification(:'test_job',:'token') @> '{"recipient":"synthetic"}','mock test has synthetic recipient');
select public.finish_notification(:'test_job',:'token','accepted','mock-fixture');
reset role;
select pg_temp.check_ok((select status='SENT' from public.notification_queue where id=:'test_job'),'acceptance remains sent');
set local role service_role;
select public.confirm_notification_delivery('mock-fixture');
select public.confirm_notification_delivery('mock-fixture');
reset role;
select pg_temp.check_ok((select count(*)=1 from public.notification_logs where queue_id=:'test_job' and event='DELIVERED'),'delivery event is idempotent');
set local role authenticated;
select public.manage_notification(:'willow','test',null,'SMS') as retry_job \gset
reset role;
update public.notification_queue set attempts=3 where id=:'retry_job';
set local role service_role;
select token from public.claim_notifications() where id=:'retry_job' \gset
select pg_temp.check_ok(public.prepare_notification(:'retry_job',:'token') @> '{"attempt":4}','fourth attempt reserved');
select public.finish_notification(:'retry_job',:'token','transient_error');
reset role;
select pg_temp.check_ok((select status='FAILED' and attempts=4 from public.notification_queue where id=:'retry_job'),'bounded attempt limit');
set local role authenticated;
select public.manage_notification(:'willow','retry',:'retry_job');
set local role service_role;
select token from public.claim_notifications() where id=:'retry_job' \gset
select pg_temp.check_ok(public.prepare_notification(:'retry_job',:'token') @> '{"attempt":5}','authorized manual retry permits one attempt');
select public.finish_notification(:'retry_job',:'token','permanent_error');
set local role authenticated;
select pg_temp.denied(format('select public.manage_notification(%L,''retry'',%L)',:'willow',:'retry_job'),'manual retry cannot be repeated');
reset role;
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select pg_temp.check_ok(public.notification_monitor() @> '{"delivered":1,"provider_mode":"mock"}','super admin aggregate monitor');
select pg_temp.denied('select id from public.notification_queue','super admin cannot read queue details');
select pg_temp.as_user('00000000-0000-4000-8000-000000000005');
select pg_temp.denied('select id from public.notification_queue','foreign admin cannot read queue');
select pg_temp.denied(format('select public.manage_notification(%L,''test'')',:'cedar'),'expired hospital cannot test');
rollback to calendar;
do $$
declare c uuid:='10000000-0000-4000-8000-000000000001';
begin
 begin
 perform public.save_directory(c,'owner','{"first_name":"Contact","last_name":"Test","telephone":"123456"}');
 raise exception 'duplicate accepted';
 exception when raise_exception then if sqlerrm<>'possible_duplicate' then raise; end if; end;
 raise notice 'PASS duplicate detection';
 begin
 perform public.save_directory(c,'pet','{"name":"Bad","species":"Dog","weight_kg":-1}','{}','{"first_name":"Rollback","last_name":"Test"}');
 raise exception 'invalid pet accepted';
 exception when check_violation then null; end;
 perform pg_temp.check_ok(not exists(select from public.pet_owners where first_name='Rollback'),'failed pet rolls back owner');
end $$;
select public.archive_directory(:'willow','pet',:'patient',true);
select public.archive_directory(:'willow','owner',:'first_owner',true);
select pg_temp.check_ok((select archived from public.pets where id=:'patient') and (select archived from public.pet_owners where id=:'first_owner'),'archived pair');
select pg_temp.check_ok(public.clinic_dashboard(:'willow') @> '{"patients":1,"owners":1}','dashboard excludes archived');
select public.archive_directory(:'willow','pet',:'patient',false);
select public.archive_directory(:'willow','owner',:'first_owner',false);
select pg_temp.check_ok((select not archived from public.pets where id=:'patient') and (select not archived from public.pet_owners where id=:'first_owner'),'restored pair');
reset role;
insert into public.pet_owners(clinic_id,first_name,last_name) values(:'cedar','Other','Hospital') returning id as foreign_owner \gset
set local role authenticated;
select pg_temp.denied(format('select public.save_directory(%L,''pet'',%L,array[%L::uuid])',:'willow',jsonb_build_object('primary_owner_id',:'foreign_owner'),:'foreign_owner'),'foreign owner refused');
select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
select pg_temp.check_ok((select count(*)=2 from public.pets),'vet can read');
select pg_temp.denied(format('select public.archive_directory(%L,''pet'',%L,true)',:'willow',:'patient'),'vet cannot archive');
select pg_temp.as_user('00000000-0000-4000-8000-000000000004');
select pg_temp.check_ok((select count(*)=2 from public.pet_owners),'reception can read scoped owners');
select pg_temp.denied(format('select public.save_directory(%L,''owner'',''{}'')',:'willow'),'reception cannot edit');
select pg_temp.as_user('00000000-0000-4000-8000-000000000005');
select pg_temp.denied('select * from public.pets','no foreign patients');
select pg_temp.denied('select * from storage.objects where bucket_id=''directory-photos''','no foreign photo read');
select pg_temp.denied(format('select public.save_directory(%L,''owner'',''{}'')',:'cedar'),'expired registration denied');
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select pg_temp.denied('select * from public.pet_owners','platform role denied');
reset role;
update public.profiles set is_owner=true where id=auth.uid();
set local role authenticated;
select pg_temp.denied('select * from public.pets','unlinked owner denied');
rollback to patients;
savepoint staff;
reset role;
update auth.users set email_confirmed_at=now() where id='00000000-0000-4000-8000-000000000006';
create function pg_temp.staff_op(who int,op text,fields jsonb,hospital int default 1) returns jsonb language sql as $$
 select public.manage_staff(('00000000-0000-4000-8000-00000000000'||who)::uuid,
 ('00000000-0000-4000-8000-00000000000'||who)::uuid,('10000000-0000-4000-8000-00000000000'||hospital)::uuid,op,fields)
$$;
set local role authenticated;
select pg_temp.check_ok(public.staff_directory('10000000-0000-4000-8000-000000000001') @> '[{"role":"VET","email":"fixture-3@example.invalid"}]','own roster');
select pg_temp.denied('select public.staff_directory(''10000000-0000-4000-8000-000000000002'')','foreign roster');
select pg_temp.denied('select pg_temp.staff_op(2,''invite'',''{}'')','staff RPC service only');
set local role service_role;
select pg_temp.denied('select pg_temp.staff_op(3,''invite'',''{"email":"test@example.invalid","role":"VET","first":"F","last":"L"}'')','vet cannot invite');
select pg_temp.denied('select pg_temp.staff_op(5,''invite'',''{"email":"test@example.invalid","role":"VET","first":"F","last":"L"}'',2)','expired cannot invite');
select pg_temp.denied('select pg_temp.staff_op(2,''invite'',''{"email":"test@example.invalid","role":"SUPER_ADMIN","first":"F","last":"L"}'')','no platform grant');
select pg_temp.check_ok(pg_temp.staff_op(2,'invite','{"email":"fixture-6@example.invalid","role":"RECEPTIONIST","first":"Sample","last":"Test"}')->>'registered'='true','invite registered account');
reset role;
select id as offer from vetpulse_private.staff_invites where email='fixture-6@example.invalid' \gset
set local role service_role;
select pg_temp.check_ok(pg_temp.staff_op(2,'resend',jsonb_build_object('id',:'offer'))->>'email'='fixture-6@example.invalid','resend uses stored address');
select pg_temp.denied(format('select pg_temp.staff_op(3,''accept'',%L)',jsonb_build_object('id',:'offer')),'wrong recipient');
select pg_temp.staff_op(6,'accept',jsonb_build_object('id',:'offer'));
set local role authenticated;
select pg_temp.check_ok(jsonb_array_length(public.my_staff_invites())=0,'offer consumed');
select pg_temp.check_ok((select count(*)=2 from public.my_access()),'shared user joins second clinic');
set local role service_role;
select pg_temp.denied(format('select pg_temp.staff_op(6,''accept'',%L)',jsonb_build_object('id',:'offer')),'replay blocked');
select pg_temp.denied('select pg_temp.staff_op(2,''invite'',''{"email":"fixture-6@example.invalid","role":"VET","first":"F","last":"L"}'')','duplicate membership blocked');
reset role;
select id as hired from public.clinic_members where invited and user_id='00000000-0000-4000-8000-000000000006' \gset
set local role service_role;
select pg_temp.staff_op(2,'edit',jsonb_build_object('id',:'hired','first','Test','last','Vet','role','VET'));
select pg_temp.staff_op(2,'deactivate',jsonb_build_object('id',:'hired'));
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-000000000006');
select pg_temp.check_ok((select count(*)=1 and bool_and(clinic_id='10000000-0000-4000-8000-000000000002') from public.my_access()),'deactivation preserves other workspace');
select pg_temp.denied('select public.clinic_dashboard(''10000000-0000-4000-8000-000000000001'')','deactivated access denied');
set local role service_role;
select pg_temp.staff_op(2,'activate',jsonb_build_object('id',:'hired'));
reset role;
select pg_temp.check_ok((select active and role='VET' from public.clinic_members where id=:'hired'),'reactivate with changed role');
select pg_temp.check_ok((select count(*)=3 from public.audit_logs where target_id=:'hired' and action='UPDATE' and actor_id=auth.uid()),'staff audit actor');
select pg_temp.check_ok(exists(select from public.audit_logs where target_id=:'hired' and staff_transition @> '{"before":{"role":"RECEPTIONIST"},"after":{"role":"VET"}}'),'role transition audit');
do $$
declare target uuid;
begin
 select id into target from public.clinic_members where user_id='00000000-0000-4000-8000-000000000002';
 begin
 perform pg_temp.staff_op(2,'deactivate',jsonb_build_object('id',target));
 raise exception 'unsafe deactivation';
 exception when raise_exception then if sqlerrm<>'last_admin' then raise;end if; end;
 begin
 perform pg_temp.staff_op(2,'edit',jsonb_build_object('id',target,'first','A','last','B','role','VET'));
 raise exception 'unsafe demotion';
 exception when raise_exception then if sqlerrm<>'last_admin' then raise;end if; end;
 raise notice 'PASS last admin protected from deactivation and demotion';
end $$;
rollback to staff;

select pg_temp.denied('select public.platform_dashboard()','clinic admin denied platform metrics');
select pg_temp.denied('select public.platform_hospitals('''',''all'',''name'',1)','clinic admin denied directory');
select pg_temp.denied('select public.platform_hospital(''10000000-0000-4000-8000-000000000002'')','foreign administrator data protected');
select pg_temp.denied('select * from vetpulse_private.hospital_summary','no direct report view');
select pg_temp.denied('update public.payments set amount=1','cannot set financial fields');

savepoint reporting;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select pg_temp.check_ok(public.platform_dashboard() @> '{"total":2,"active":1,"expired":1,"trials":1,"paid":0,"pending":0,"revenue":[]}'::jsonb,'seed metrics');
select pg_temp.check_ok(public.platform_hospitals('WiLLoW','trial','name',1)->>'total'='1','case insensitive search and trial filter');
select pg_temp.check_ok(public.platform_hospitals('','read_only','name',1)#>>'{items,0,name}'='Cedar Test Hospital','read only filter');
select pg_temp.check_ok(public.platform_hospitals('%','all','name',1)->>'total'='0','literal search');
select pg_temp.check_ok(public.platform_hospital('10000000-0000-4000-8000-000000000002')->'admins'='["Fixture 5"]'::jsonb,'limited administrator names');
select pg_temp.check_ok(public.platform_hospital('00000000-0000-4000-8000-000000000000') is null,'unknown hospital');
reset role;
select pg_temp.check_ok(exists(select from public.audit_logs where action='VIEW' and actor_id=auth.uid()
 and target_id='10000000-0000-4000-8000-000000000002'),'details access audited');
update public.subscriptions set status='active',starts_at=now()-interval '1 day'
 where clinic_id='10000000-0000-4000-8000-000000000002';
insert into public.payments(clinic_id,subscription_id,submitted_by,status,amount,currency,reviewed_at,reviewed_by)
 select clinic_id,id,'00000000-0000-4000-8000-000000000005','verified',a,c,now(),auth.uid()
 from public.subscriptions cross join (values (10.25,'USD'),(20.12,'USD'),(5,'EUR'),(null,null)) as amounts(a,c)
 where status='active';
insert into public.payments(clinic_id,subscription_id,submitted_by,amount,currency)
 select clinic_id,id,'00000000-0000-4000-8000-000000000002',999,'USD'
 from public.subscriptions where status='pending';
set local role authenticated;
select pg_temp.check_ok(public.platform_dashboard() @> '{"paid":1,"pending":1,"active":2,"unpriced":1,"subscribed":1}'::jsonb,'multiple payments do not duplicate terms');
select pg_temp.check_ok(public.platform_dashboard()->'revenue'='[{"currency":"EUR","total":"5"},{"currency":"USD","total":"30.37"}]'::jsonb,'verified revenue only, separate currencies');
select pg_temp.check_ok((select count(*)=2 and bool_and((label='EUR' and value=5) or (label='USD' and value=30.37)) from public.report_metrics(null,'platform',current_date-1,current_date+1) where series='Verified subscription revenue'),'report separates verified revenue by currency');

select pg_temp.check_ok(public.platform_dashboard()#>>'{expiring,0,name}'='Cedar Test Hospital','active expiry projection');
reset role;
insert into public.clinics(name,trial_start,trial_end) select 'Sample '||n,now(),now()+interval '1 day' from generate_series(1,10)n;
set local role authenticated;
select pg_temp.check_ok(jsonb_array_length(public.platform_hospitals('','all','name',2)->'items')=2,'second page size');
select pg_temp.check_ok(public.platform_hospitals('','all','name_desc',1)#>>'{items,0,name}'='Willow Test Hospital','descending name order');
rollback to reporting;
select pg_temp.check_ok((select count(*)=1 and bool_and(staff_role='CLINIC_ADMIN' and entitlement='trial' and not super_admin) from public.my_access()),'trusted membership and active trial');
select pg_temp.denied('update public.profiles set is_owner=true','cannot assign owner flag');
select pg_temp.check_ok(not vetpulse_private.is_super(),'ignore untrusted role claims');
select pg_temp.check_ok((select count(*)=1 and min(name)='Willow Test Hospital' from public.clinics),'own clinic only');
select pg_temp.check_ok((select count(*)=1 from public.profiles),'profile isolation');
select pg_temp.check_ok((select count(*)=1 from public.subscriptions),'billing isolation');
select pg_temp.denied('update public.clinic_members set role=''VET''','membership mutation');
select pg_temp.denied('insert into public.platform_admins(user_id) values(auth.uid())','self promotion');
select pg_temp.denied('update public.clinics set trial_end=now()+interval ''1 year''','trial extension');
select pg_temp.denied('update public.subscriptions set status=''active''','self activation');
select pg_temp.denied('select public.request_administrator_invite(''test@example.invalid'')','clinic cannot invite platform administrator');
select pg_temp.denied('select public.onboard_clinic(''fake'',auth.uid(),now(),now()+interval ''1 day'')','non-platform onboarding');
select pg_temp.denied('update public.clinic_settings set display_name=''foreign'' where clinic_id=''10000000-0000-4000-8000-000000000002''','cross-clinic update');
with changed as (update public.clinic_settings set display_name='updated' returning *)
select pg_temp.check_ok((select count(*)=1 from changed),'active admin write');
savepoint dashboard;
reset role;
insert into storage.objects(bucket_id,name) select 'hospital-logos',id::text||'/logo.png' from public.clinics;
set local role authenticated;
select pg_temp.check_ok((select count(*)=1 from storage.objects where bucket_id='hospital-logos'),'private logo isolation');
select pg_temp.check_ok(public.clinic_dashboard('10000000-0000-4000-8000-000000000001') @> '{"vets":1,"has_logo":true,"trial_days":10,"activity":[{"topic":"clinic_settings","action":"UPDATE"}]}','admin dashboard summary');
select pg_temp.denied('select public.clinic_dashboard(''10000000-0000-4000-8000-000000000002'')','foreign dashboard denied');
reset role;
update public.profiles set enabled=false where id='00000000-0000-4000-8000-000000000003';
set local role authenticated;
select pg_temp.check_ok(public.clinic_dashboard('10000000-0000-4000-8000-000000000001')->>'vets'='0','disabled vet excluded');
rollback to dashboard;
select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
select pg_temp.check_ok(public.clinic_dashboard('10000000-0000-4000-8000-000000000001') @> '{"vets":1,"activity":null}','vet has no billing feed');
select pg_temp.check_ok((select count(*)=1 from public.clinic_settings),'vet settings read');
select pg_temp.denied('update public.clinic_settings set display_name=''test''','vet write');
select pg_temp.denied('select * from public.subscriptions','vet billing read');
select pg_temp.denied('update public.clinic_members set role=''CLINIC_ADMIN''','vet escalation');
select pg_temp.as_user('00000000-0000-4000-8000-000000000004');
select pg_temp.denied('select public.clinic_dashboard(''10000000-0000-4000-8000-000000000001'')','reception dashboard denied');
select pg_temp.check_ok((select count(*)=1 from public.clinics),'receptionist scope');
select pg_temp.denied('update public.clinic_settings set display_name=''test''','receptionist write');

select pg_temp.as_user('00000000-0000-4000-8000-000000000005');
select pg_temp.check_ok((select entitlement='read_only' from public.my_access()),'expired snapshot');
select pg_temp.check_ok(public.clinic_dashboard('10000000-0000-4000-8000-000000000002')->>'trial_days'='0','expired dashboard remains available');
select pg_temp.check_ok((select count(*)=1 from public.clinic_settings),'expired reads');
select pg_temp.denied('update public.clinic_settings set display_name=''test''','expired writes');
select pg_temp.denied('insert into public.payments(clinic_id,subscription_id,status) select clinic_id,id,''verified'' from public.subscriptions','forged verification');
savepoint billing;
select pg_temp.denied('select public.extend_trial(id,now()+interval ''5 days'') from public.clinics','admin cannot extend trial');
select pg_temp.denied('insert into public.payments(clinic_id,subscription_id) select clinic_id,id from public.subscriptions','direct intake denied');
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
insert into public.subscription_plans(name,term,price,currency,instructions,available)
values ('A','monthly',10,'EUR','test',true),('B','yearly',100,'EUR','test',true);
select pg_temp.as_user('00000000-0000-4000-8000-000000000005');
select pg_temp.denied('select public.start_payment(''10000000-0000-4000-8000-000000000001'',id,updated_at) from public.subscription_plans','foreign intake');
select gen_random_uuid() as intake \gset
select public.start_payment(:'cedar',id,updated_at,:'intake') as monthly from public.subscription_plans where name='A' \gset
select pg_temp.check_ok((select public.start_payment(:'cedar',id,updated_at,:'intake')=:'monthly' from public.subscription_plans where name='A'),'payment retry returns original payment');
select pg_temp.check_ok((select count(*)=1 and bool_and(status='pending' and submitted_by=auth.uid()) from public.payments),'expired pending submission');
insert into storage.objects(bucket_id,name,owner_id)
select 'payment-evidence',clinic_id::text||'/'||id::text,auth.uid()::text from public.payments;
select pg_temp.check_ok((select count(*)=1 from storage.objects where bucket_id='payment-evidence'),'expired evidence upload and read');
select pg_temp.denied('insert into storage.objects(bucket_id,name,owner_id) values(''payment-evidence'',''arbitrary'',auth.uid()::text)','unbound evidence');
select pg_temp.denied('update storage.objects set name=''replacement'' where bucket_id=''payment-evidence''','immutable evidence');
select pg_temp.denied('insert into storage.objects(bucket_id,name,owner_id) select ''payment-evidence'',clinic_id::text||''/''||id::text,''00000000-0000-4000-8000-000000000002'' from public.payments','forged evidence owner');
select pg_temp.denied('update public.payments set status=''verified''','self review');
select pg_temp.denied('update public.clinic_settings set display_name=''test''','pending evidence cannot unlock writes');
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
select pg_temp.denied('select * from storage.objects where bucket_id=''payment-evidence''','foreign evidence');
select pg_temp.denied('select * from public.payments','foreign payment');
select pg_temp.as_user('00000000-0000-4000-8000-000000000006');
select pg_temp.denied('select * from storage.objects where bucket_id=''payment-evidence''','same-clinic vet evidence');
select pg_temp.denied('insert into public.payments(clinic_id,subscription_id) values(''10000000-0000-4000-8000-000000000002'',gen_random_uuid())','vet payment submission');
select pg_temp.as_user('00000000-0000-4000-8000-000000000005');
select public.start_payment('10000000-0000-4000-8000-000000000002',id,updated_at) as yearly from public.subscription_plans where name='B' \gset
select public.start_payment('10000000-0000-4000-8000-000000000002',id,updated_at) as rejected from public.subscription_plans where name='B' \gset
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select auth.uid() as reviewer \gset
update public.subscription_plans set price=20,available=false where name='A';
select pg_temp.check_ok((select price=10 from public.subscriptions where plan_name='A'),'price preserved');
select pg_temp.check_ok((select count(*)=1 from public.uploaded_payments()),'reviewer sees evidence');
select pg_temp.denied('select public.review_payment(id,auth.uid(),auth.uid(),true,null) from public.payments','direct review blocked');
set local role service_role;
select pg_temp.denied(format('select public.review_payment(%L,%L,%L,true,null)',:'monthly','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002'),'non-platform reviewer rejected');
select pg_temp.denied(format('select public.review_payment(%L,%L,%L,true,null)',:'monthly',:'reviewer',gen_random_uuid()),'review requires a live session');
select pg_temp.denied(format('select public.review_payment(%L,%L,%L,true,null)',:'yearly',:'reviewer',:'reviewer'),'missing file');
select pg_temp.denied(format('select public.review_payment(%L,%L,%L,false,'''')',:'rejected',:'reviewer',:'reviewer'),'reason required');
select public.review_payment(:'rejected',:'reviewer',:'reviewer',false,'Mismatch');
select public.review_payment(:'monthly',:'reviewer',:'reviewer',true,null);
select pg_temp.denied(format('select public.review_payment(%L,%L,%L,true,null)',:'monthly',:'reviewer',:'reviewer'),'duplicate approval');
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-000000000005');
select pg_temp.check_ok((select entitlement='subscription' from public.my_access()),'approved payment restores expired access');
select pg_temp.denied('update public.subscription_plans set available=true','clinic cannot republish plans');
select pg_temp.check_ok((select rejection_reason='Mismatch' and status='rejected' from public.payments where id=:'rejected'),'reason visible');
insert into storage.objects(bucket_id,name,owner_id)
select 'payment-evidence',clinic_id::text||'/'||id::text,auth.uid()::text from public.payments where id=:'yearly';
set local role service_role;
select public.review_payment(:'yearly',:'reviewer',:'reviewer',true,null);
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select pg_temp.check_ok((select a.ends_at=a.starts_at+interval '1 month' and b.starts_at=a.ends_at and b.ends_at=b.starts_at+interval '1 year'
 from public.subscriptions a,public.subscriptions b where a.plan_name='A' and b.plan_name='B' and b.status='active'),'calendar renewal');
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select pg_temp.check_ok((select value=10 from public.report_metrics(null,'platform',current_date-1,current_date+1) where series='Monthly recurring revenue'),'MRR uses original price and excludes future renewal');
select pg_temp.check_ok((select value=120 from public.report_metrics(null,'platform',current_date-1,current_date+1) where series='Annual recurring revenue'),'ARR annualizes current price');
select pg_temp.check_ok((select count(*)>=1 from public.report_metrics(null,'platform',current_date-1,current_date+1) where series='Verified subscription revenue'),'verified receipts included in revenue');
select public.extend_trial('10000000-0000-4000-8000-000000000002',now()+interval '4 days');
reset role;
select pg_temp.check_ok(exists(select from public.audit_logs where target_id=:'monthly' and actor_id=:'reviewer' and action='UPDATE' and clinic_id='10000000-0000-4000-8000-000000000002'),'review audit identity');
select pg_temp.check_ok((select previous_end<now() and new_end>now() from vetpulse_private.trial_changes),'trial extension history');
rollback to billing;
reset role;
update public.subscriptions set status='active',starts_at=now()-interval '1 day'
 where clinic_id='10000000-0000-4000-8000-000000000002';
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-000000000005');
select pg_temp.check_ok((select entitlement='subscription' from public.my_access()),'active term snapshot');
with changed as (update public.clinic_settings set display_name='renewed' returning *)
select pg_temp.check_ok((select count(*)=1 from changed),'active subscription restores write');
reset role;
update public.subscriptions set ends_at=now() where clinic_id='10000000-0000-4000-8000-000000000002';
set local role authenticated;
select pg_temp.denied('update public.clinic_settings set display_name=''test''','lapsed term');
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select pg_temp.check_ok((select count(*)=2 from public.clinics),'platform directory');
select pg_temp.denied('select * from public.clinic_settings','no inherited hospital access');
select pg_temp.denied('update public.audit_logs set action=''DELETE''','audit update');
select pg_temp.denied('delete from public.audit_logs','audit deletion');
select pg_temp.denied('insert into public.audit_logs default values','audit forgery');
select pg_temp.denied('insert into public.clinic_members(clinic_id,user_id,role) select id,auth.uid(),''CLINIC_ADMIN'' from public.clinics','platform self assignment to existing clinic');
with changed as (update public.clinics set name='Renamed' where name='Willow Test Hospital' returning *)
select pg_temp.check_ok((select count(*)=1 from changed),'platform tenant management');
select pg_temp.denied('select public.onboard_clinic(''fake'',auth.uid(),now(),now()+interval ''1 day'')','legacy constructor unavailable');
select set_config('request.jwt.claims',(auth.jwt()||'{"aal":"aal1"}'::jsonb)::text,true);
select pg_temp.denied('select public.platform_dashboard()','password alone cannot access platform dashboard');
select pg_temp.denied('select public.request_administrator_invite(''test@example.invalid'')','password alone cannot invite administrator');
select pg_temp.check_ok(not vetpulse_private.is_super(),'password-only token denied');
reset role;
update auth.sessions set aal='aal1' where user_id=auth.uid();
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select pg_temp.check_ok(not vetpulse_private.is_super(),'downgraded session denied despite older token');
reset role;
update auth.sessions set aal='aal2' where user_id=auth.uid();
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select set_config('request.jwt.claims',(auth.jwt()||'{"aal":"aal1"}'::jsonb)::text,true);
select pg_temp.denied('select public.platform_onboard(''fake'',''fixture-3@example.invalid'',2,gen_random_uuid())','password alone cannot onboard');
reset role;
update auth.users set invited_at=now(),email_confirmed_at=now(),last_sign_in_at=now()
 where id='00000000-0000-4000-8000-000000000003';
set local role authenticated;
select set_config('request.jwt.claims',(auth.jwt()||'{"aal":"aal2"}'::jsonb)::text,true);
select pg_temp.check_ok(public.request_administrator_invite(' Test@example.invalid ')='test@example.invalid','verified invite normalized');
reset role;
select pg_temp.check_ok(exists(select from public.audit_logs where target_table='administrator_invite_requests' and actor_id=auth.uid()),'administrator invite audited');
set local role authenticated;
select public.platform_onboard('Test onboard','fixture-3@example.invalid',2,'90000000-0000-4000-8000-000000000001');
select public.platform_onboard('Test onboard','fixture-3@example.invalid',2,'90000000-0000-4000-8000-000000000001');
select pg_temp.check_ok((select count(*)=1 from public.clinics where name='Test onboard'),'onboarding retry returns one hospital');
reset role;
select pg_temp.check_ok(exists(select from public.clinic_members m join public.clinics c on c.id=m.clinic_id
 where c.name='Test onboard' and m.role='CLINIC_ADMIN' and m.user_id='00000000-0000-4000-8000-000000000003'),'first administrator');
select pg_temp.check_ok(exists(select from public.audit_logs where actor_id=auth.uid() and target_table='clinics' and action='INSERT'),'onboarding audit actor');
update public.clinic_members set active=false where user_id='00000000-0000-4000-8000-000000000002';
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
select pg_temp.denied('select * from public.clinics','revoked membership');
reset role;
update public.profiles set enabled=false where id='00000000-0000-4000-8000-000000000001';
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select pg_temp.check_ok((select account_state='disabled' and not super_admin and clinic_id is null from public.my_access()),'disabled platform account');
select pg_temp.denied('select * from public.clinics','disabled platform reads');
select pg_temp.denied('select public.platform_dashboard()','disabled reporting');
select pg_temp.denied('select public.onboard_clinic(''blocked'',auth.uid(),now(),now()+interval ''1 day'')','disabled platform RPC');
reset role;
update public.profiles set enabled=true where id=auth.uid();
update public.platform_admins set active=false;
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
select pg_temp.denied('select public.onboard_clinic(''blocked'',auth.uid(),now(),now()+interval ''1 day'')','revoked platform grant');
reset role;
update public.profiles set is_owner=true where id=auth.uid();
set local role authenticated;
select pg_temp.check_ok((select owner_reserved and not super_admin and staff_role is null from public.my_access()),'reserved owner');
select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
select pg_temp.check_ok((select count(*)=2 from public.my_access()),'multiple active memberships');
reset role;
update auth.users set banned_until=now()+interval '1 hour' where id=auth.uid();
set local role authenticated;
select pg_temp.denied('select * from public.clinic_settings','banned user settings');
select pg_temp.check_ok((select account_state='disabled' and staff_role is null from public.my_access()),'banned user snapshot');
reset role;
update auth.users set banned_until=null where id=auth.uid();
update auth.sessions set not_after=now()-interval '1 hour' where user_id=auth.uid();
set local role authenticated;
select pg_temp.denied('select * from public.clinics','expired session denies tenant reads');
reset role;
delete from auth.sessions where user_id=auth.uid();
set local role authenticated;
select pg_temp.check_ok((select account_state='expired' from public.my_access()),'revoked session');
select pg_temp.denied('select * from public.clinics','stale JWT denied by RLS');
reset role;
insert into auth.users(id,invited_at,raw_user_meta_data) values ('00000000-0000-4000-8000-000000000099',now(),'{"role":"SUPER_ADMIN"}');
select pg_temp.check_ok(exists(select from public.profiles where id='00000000-0000-4000-8000-000000000099' and not is_owner)
  and not exists(select from public.platform_admins where user_id='00000000-0000-4000-8000-000000000099')
  and not exists(select from public.clinic_members where user_id='00000000-0000-4000-8000-000000000099'),'invitation creates identity without grants');
rollback;
