import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import type { Database } from '@vetpulse/api-client'
import { useAuth } from '../auth/context'
import { getSupabase } from '../supabase'
import { pages } from '../patients/data'
export type Visit = Database['public']['Tables']['appointments']['Row']
export const workflow: Record<string, string[]> = {
  SCHEDULED: ['CONFIRMED', 'CHECKED_IN', 'CANCELLED', 'NO_SHOW'],
  CONFIRMED: ['CHECKED_IN', 'CANCELLED', 'NO_SHOW'],
  CHECKED_IN: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
}
export function local(instant: string | Date, zone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(instant))
  const get = (key: string) => parts.find((p) => p.type === key)?.value
  return (
    get('year') +
    '-' +
    get('month') +
    '-' +
    get('day') +
    'T' +
    get('hour') +
    ':' +
    get('minute')
  )
}
export const dateOf = (value: string | Date, zone: string) =>
  local(value, zone).slice(0, 10)
export const clock = (value: string, zone: string) =>
  local(value, zone).slice(11)
export const minutes = (a: Visit) =>
  (Date.parse(a.ends_at) - Date.parse(a.starts_at)) / 60000
export const dayName = (day: string) =>
  new Date(day).toLocaleDateString(undefined, {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
export const isoDay = (day: string) => new Date(day).getUTCDay() || 7
export function move(day: string, delta: number, month = false) {
  const d = new Date(day)
  if (month) d.setUTCMonth(d.getUTCMonth() + delta, 1)
  else d.setUTCDate(d.getUTCDate() + delta)
  return d.toISOString().slice(0, 10)
}
export function range(day: string, view: string) {
  const first =
    view === 'Month'
      ? day.slice(0, 8) + '01'
      : view === 'Week'
        ? move(day, 1 - isoDay(day))
        : day
  const count =
    view === 'Month'
      ? new Date(move(move(first, 1, true), -1)).getUTCDate()
      : view === 'Week' || view === 'List'
        ? 7
        : 1
  return Array.from({ length: count }, (_, i) => move(first, i))
}
export function useCalendar(tenant: string) {
  const { id, clinic } = useAuth()
  return useQuery({
    queryKey: ['calendar', tenant, id, clinic?.staff_role],
    retry: false,
    gcTime: 0,
    refetchInterval: 60000,
    queryFn: async () => {
      const db = getSupabase()
      const [settings, vets, types, hours, leave] = await Promise.all([
        db
          .from('clinic_settings')
          .select('time_zone')
          .eq('clinic_id', tenant)
          .single()
          .throwOnError(),
        pages(db.rpc('calendar_vets', { tenant }).order('id')),
        pages(
          db
            .from('appointment_types')
            .select('*')
            .eq('clinic_id', tenant)
            .order('name'),
        ),
        pages(
          db
            .from('veterinarian_schedules')
            .select('*')
            .eq('clinic_id', tenant)
            .order('weekday')
            .order('opens')
            .order('id'),
        ),
        pages(
          db
            .from('veterinarian_unavailability')
            .select('*')
            .eq('clinic_id', tenant)
            .order('starts_at')
            .order('id'),
        ),
      ])
      return {
        zone: settings.data.time_zone,
        vets,
        types,
        hours,
        leave,
        tenant,
      }
    },
  })
}
export type Calendar = NonNullable<ReturnType<typeof useCalendar>['data']>
export const vetName = (c: Calendar, id: string) =>
  c.vets.find((v) => v.id === id)?.name ?? 'Former veterinarian'
export function useEntries(
  c: Calendar | undefined,
  first: string,
  last: string,
  patient?: string,
) {
  const { id, clinic } = useAuth()
  return useQuery({
    queryKey: [
      'visits',
      id,
      clinic?.staff_role,
      c?.tenant,
      c?.zone,
      first,
      last,
      patient,
    ],
    enabled: !!c,
    gcTime: 0,
    retry: false,
    refetchInterval: 30000,
    queryFn: () =>
      pages(
        getSupabase()
          .rpc('calendar_entries', {
            tenant: c!.tenant,
            first_day: first,
            last_day: last,
            patient,
          })
          .order('starts_at')
          .order('id'),
      ),
  })
}
export function useChange() {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async (action: () => PromiseLike<unknown>) => {
      await action()
    },
    onSuccess: async () => {
      await cache.invalidateQueries()
    },
  })
}
export function message(error: unknown) {
  const e = error as { code?: string; message?: string }
  if (e.code === '23P01')
    return 'This time overlaps another booking for the vet or pet. Choose another slot.'
  if (e.message === 'unavailable')
    return 'Time unavailable. Check hospital hours, breaks, leave and daylight saving changes.'
  if (e.message === 'schedule_conflict')
    return 'Reschedule affected appointments before changing availability.'
  if (e.message === 'stale')
    return 'This appointment changed. Reopen it before editing.'
  return 'Unable to save. Check your access, dates and settings.'
}
