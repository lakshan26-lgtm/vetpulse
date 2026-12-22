import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Card } from '@vetpulse/ui/components/elements'
import { getSupabase } from '../supabase'
import { useAuth } from '../auth/context'
import {
  useCalendar,
  useEntries,
  move,
  clock,
  dateOf,
  dayName,
  isoDay,
  vetName,
  local,
  type Visit,
} from './model'
import { Status } from './visit'
export function PatientVisits({
  tenant,
  patient,
}: {
  tenant: string
  patient: string
}) {
  const calendar = useCalendar(tenant)
  const c = calendar.data
  const query = useEntries(c, '0001-01-01', '9999-12-31', patient)
  if (calendar.isError || query.isError)
    return <p role="alert">Could not load appointments.</p>
  if (!c || !query.data) return <p role="status">Loading appointments…</p>
  return (
    <div className="grid gap-3">
      <p>Hospital time · {c.zone}</p>
      {query.data.length === 0 && (
        <p>No visible appointments for this patient.</p>
      )}
      {query.data.map((a) => (
        <div key={a.id} className="rounded-xl bg-muted p-3">
          <Link
            className="font-bold text-primary underline"
            to={'/clinic/appointments?date=' + dateOf(a.starts_at, c.zone)}
          >
            {local(a.starts_at, c.zone).replace('T', ' ')} –{' '}
            {clock(a.ends_at, c.zone)}
          </Link>
          <p>
            {c.types.find((t) => t.id === a.type_id)?.name} ·{' '}
            {vetName(c, a.vet_id)}
          </p>
          <Status status={a.status} />
        </div>
      ))}
    </div>
  )
}
export function dailyTotals(rows: Visit[], day: string, zone: string) {
  const today = rows.filter((a) => dateOf(a.starts_at, zone) === day)
  return {
    Today: today.length,
    Completed: today.filter((a) => a.status === 'COMPLETED').length,
    Cancelled: today.filter((a) => a.status === 'CANCELLED').length,
    'Checked in': today.filter((a) => a.status === 'CHECKED_IN').length,
  }
}
export function ScheduleSummary({ tenant }: { tenant: string }) {
  const { id, clinic } = useAuth()
  const context = useCalendar(tenant)
  const c = context.data
  const zone = c?.zone ?? 'UTC'
  const day = dateOf(new Date(), zone)
  const recent = useEntries(c, move(day, -6), day)
  const upcoming = useQuery({
    queryKey: ['upcoming', id, tenant, clinic?.staff_role],
    enabled: !!c,
    retry: false,
    gcTime: 0,
    refetchInterval: 30000,
    queryFn: async () => {
      const { data } = await getSupabase()
        .from('appointments')
        .select('id,starts_at,vet_id,status,type_id')
        .eq('clinic_id', tenant)
        .in('status', ['SCHEDULED', 'CONFIRMED'])
        .gte('starts_at', new Date().toISOString())
        .order('starts_at')
        .limit(5)
        .throwOnError()
      return data
    },
  })
  if (context.isError || recent.isError || upcoming.isError)
    return (
      <p>
        Schedule unavailable.{' '}
        <Link className="underline" to="/clinic/appointments">
          Open calendar
        </Link>
      </p>
    )
  if (!c || !recent.data || !upcoming.data)
    return <p role="status">Loading appointments…</p>
  const rows = recent.data
  const today = rows.filter((a) => dateOf(a.starts_at, zone) === day)
  return (
    <section className="grid grid-cols-1 gap-4">
      <h2 className="text-xl">Today’s appointments · {zone}</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Object.entries(dailyTotals(rows, day, zone)).map(([k, v]) => (
          <Card key={k}>
            <strong className="block text-2xl">{v}</strong>
            {k}
          </Card>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        <Card>
          <h3>Veterinarian schedules</h3>
          {c.vets.map((v) => (
            <div className="my-3 text-sm" key={v.id}>
              <strong>{v.name}</strong>
              <p>
                {c.hours
                  .filter((h) => h.vet_id === v.id && h.weekday === isoDay(day))
                  .map(
                    (h) =>
                      (h.is_break ? 'Break ' : '') +
                      h.opens.slice(0, 5) +
                      '–' +
                      h.closes.slice(0, 5),
                  )
                  .join(' · ') || 'No shift'}
              </p>
              {today
                .filter((a) => a.vet_id === v.id)
                .map((a) => (
                  <p key={a.id}>
                    {clock(a.starts_at, zone)} <Status status={a.status} />
                  </p>
                ))}
            </div>
          ))}
          {!today.length && <p>No appointments today.</p>}
          <Link to="/clinic/appointments" className="text-primary underline">
            Open calendar
          </Link>
        </Card>
        <Card>
          <h3>Upcoming appointments</h3>
          {!upcoming.data.length && <p>No upcoming bookings.</p>}
          {upcoming.data.map((a) => (
            <Link
              className="mt-3 block text-sm text-primary underline"
              key={a.id}
              to={'/clinic/appointments?date=' + dateOf(a.starts_at, zone)}
            >
              {local(a.starts_at, zone).replace('T', ' ')} ·{' '}
              {vetName(c, a.vet_id)} ·{' '}
              {c.types.find((t) => t.id === a.type_id)?.name}
            </Link>
          ))}
        </Card>
        <Card>
          <h3>Appointment trends</h3>
          {Array.from({ length: 7 }, (_, i) => move(day, i - 6)).map((d) => {
            const total = rows.filter(
              (a) => dateOf(a.starts_at, zone) === d,
            ).length
            return (
              <div
                key={d}
                className="mt-2 flex flex-wrap items-center gap-2 text-sm"
              >
                {dayName(d)}
                <progress
                  className="h-3 w-20 accent-primary"
                  aria-label={dayName(d)}
                  max={rows.length || 1}
                  value={total}
                />
                {total}
              </div>
            )
          })}
        </Card>
      </div>
    </section>
  )
}
