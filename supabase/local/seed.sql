-- Opt-in fixtures only, never part of the migration chain. No sign-in credentials.
insert into auth.users (id,email)
select ('00000000-0000-4000-8000-00000000000'||n)::uuid, 'fixture-'||n||'@example.invalid'
from generate_series(1,7) n;
insert into public.profiles (id,display_name)
select id,'Fixture '||right(id::text,1) from auth.users
where id between '00000000-0000-4000-8000-000000000001' and '00000000-0000-4000-8000-000000000007';
insert into public.platform_admins(user_id) values ('00000000-0000-4000-8000-000000000001');

insert into public.clinics(id,name,trial_start,trial_end) values
('10000000-0000-4000-8000-000000000001','Willow Test Hospital',now()-interval '1 day',now()+interval '10 days'),
('10000000-0000-4000-8000-000000000002','Cedar Test Hospital',now()-interval '30 days',now()-interval '1 day');
insert into public.clinic_settings(clinic_id,display_name) select id,name from public.clinics;
insert into public.clinic_members(clinic_id,user_id,role)
select ('10000000-0000-4000-8000-00000000000'||(1+(n-2)/3))::uuid,
       ('00000000-0000-4000-8000-00000000000'||n)::uuid,
       (array['CLINIC_ADMIN','VET','RECEPTIONIST'])[1+(n-2)%3]
from generate_series(2,7) n;

insert into public.subscription_plans(name,term) values ('Monthly fixture','monthly'),('Yearly fixture','yearly');
insert into public.subscriptions(clinic_id,plan_id,starts_at,ends_at)
select c.id,p.id,now(),now()+interval '1 month' from public.clinics c
cross join public.subscription_plans p where p.term='monthly';
