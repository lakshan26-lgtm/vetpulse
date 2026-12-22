-- Date boundaries are converted independently so short and long days work.
create function public.calendar_entries(tenant uuid,first_day date,last_day date,patient uuid default null)
returns setof public.appointments language sql stable security invoker set search_path='' as $$
 select a.* from public.appointments a join public.clinic_settings c on a.clinic_id=c.clinic_id
 where a.clinic_id=tenant and (patient is null or a.pet_id=patient)
 and (first_day is null or a.starts_at>=first_day::timestamp at time zone c.time_zone)
 and (last_day is null or a.starts_at<(last_day+1)::timestamp at time zone c.time_zone)
 order by a.starts_at,a.id
$$;
revoke all on function public.calendar_entries(uuid,date,date,uuid) from public,anon,service_role;
grant execute on function public.calendar_entries(uuid,date,date,uuid) to authenticated;
