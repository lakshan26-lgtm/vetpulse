import { Link } from 'react-router'
import { useAuth } from '../auth/context'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { Button } from '@vetpulse/ui/components/button'
import { Input, Select } from '@vetpulse/ui/components/elements'
import { getSupabase } from '../supabase'
import { display, type Directory } from '../patients/data'
import {
  clock,
  local,
  minutes,
  workflow,
  vetName,
  useChange,
  message,
  type Visit,
  type Calendar,
} from './model'
const colours: Record<string, string> = {
  SCHEDULED: '#11768F',
  CONFIRMED: '#2563eb',
  CHECKED_IN: '#b45309',
  IN_PROGRESS: '#9333ea',
  COMPLETED: '#15803d',
  CANCELLED: '#be123c',
  NO_SHOW: '#64748b',
}
export const label = (s: string) => s.replaceAll('_', ' ')
export function Status({ status }: { status: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs font-bold">
      <span
        aria-hidden
        className="size-3 shrink-0 rounded-full"
        style={{ backgroundColor: colours[status] }}
      />
      {label(status)}
    </span>
  )
}
export type Draft = {
  patient?: string
  visit?: Visit
  day: string
  vet?: string
  walk?: boolean
  drop?: boolean
}
type Props = { c: Calendar; directory: Directory; done: (day: string) => void }
export function Editor({
  c,
  directory: d,
  draft,
  done,
}: Props & { draft: Draft }) {
  const a = draft.visit
  const change = useChange()
  const { register, control, setValue, handleSubmit } = useForm({
    defaultValues: {
      pet_id: a?.pet_id ?? draft.patient ?? '',
      owner_id:
        a?.owner_id ??
        d.pets.find((p) => p.id === draft.patient)?.primary_owner_id ??
        '',
      type_id: a?.type_id ?? c.types[0]?.id ?? '',
      vet_id: draft.vet ?? a?.vet_id ?? '',
      day: draft.day,
      start: a ? clock(a.starts_at, c.zone) : '',
      duration: a ? minutes(a) : (c.types[0]?.minutes ?? 30),
      priority: a?.priority ?? 'Routine',
      reason: a?.reason ?? '',
      notes: a?.notes ?? '',
      walk_in: a?.walk_in ?? !!draft.walk,
    },
  })
  const [day, vet, pet, duration, start] = useWatch({
    control,
    name: ['day', 'vet_id', 'pet_id', 'duration', 'start'],
  })
  const people = d.owners.filter(
    (o) =>
      !o.archived &&
      d.links.some((l) => l.pet_id === pet && l.owner_id === o.id),
  )
  const slots = useQuery({
    queryKey: ['slots', c.tenant, day, vet, pet, duration, a?.id],
    enabled: !!day && !!vet && !!pet && duration > 0 && duration < 1440,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const { data } = await getSupabase()
        .rpc('appointment_slots', {
          tenant: c.tenant,
          day_date: day,
          veterinarian: vet,
          patient: pet,
          duration: Number(duration),
          editing: a?.id,
        })
        .throwOnError()
      return data
    },
  })
  const end =
    start && duration
      ? new Date(
          Date.parse('2000-01-01T' + start + 'Z') + Number(duration) * 60000,
        )
      : null
  return (
    <form
      className="grid gap-4"
      onSubmit={handleSubmit((values) =>
        change.mutate(
          () =>
            getSupabase()
              .rpc('book_appointment', {
                tenant: c.tenant,
                details: {
                  ...values,
                  ...(a ? { id: a.id, updated_at: a.updated_at } : {}),
                  local_start: values.day + 'T' + values.start,
                },
              })
              .throwOnError(),
          { onSuccess: () => done(day) },
        ),
      )}
    >
      {draft.drop && (
        <p>
          Confirm the new date, time and veterinarian before moving this
          appointment.
        </p>
      )}
      <Select
        label="Patient"
        required
        {...register('pet_id', {
          onChange: (e) =>
            setValue(
              'owner_id',
              d.pets.find((p) => p.id === e.target.value)?.primary_owner_id ??
                '',
            ),
        })}
      >
        <option value="">Choose patient</option>
        {d.pets
          .filter((p) => !p.archived)
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.species} · {p.id.slice(0, 8)}
            </option>
          ))}
      </Select>
      <Select label="Pet owner" required {...register('owner_id')}>
        <option value="">Choose owner</option>
        {people.map((o) => (
          <option key={o.id} value={o.id}>
            {display(o)} · {o.telephone || o.email || o.id}
          </option>
        ))}
      </Select>
      <Select label="Assigned veterinarian" required {...register('vet_id')}>
        <option value="">Choose veterinarian</option>
        {c.vets
          .filter((v) => v.available)
          .map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
      </Select>
      <Select
        label="Appointment type"
        required
        {...register('type_id', {
          onChange: (e) =>
            setValue(
              'duration',
              c.types.find((t) => t.id === e.target.value)!.minutes,
            ),
        })}
      >
        {c.types.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </Select>
      <Input
        label="Appointment date"
        type="date"
        required
        {...register('day')}
      />
      <Input
        label="Duration (minutes)"
        type="number"
        required
        min={1}
        max={1439}
        {...register('duration', { valueAsNumber: true })}
      />
      {slots.isFetching ? (
        <p role="status">Checking availability…</p>
      ) : slots.isError ? (
        <p role="alert">
          Cannot check slots.{' '}
          <Button type="button" onClick={() => void slots.refetch()}>
            Retry
          </Button>
        </p>
      ) : (
        slots.data && (
          <Select
            label="Available starts"
            value={slots.data.some((s) => s.slot === start) ? start : ''}
            onChange={(e) => setValue('start', e.target.value)}
          >
            <option value="">
              {slots.data.length
                ? 'Choose a suggested time'
                : 'No suggested slots'}
            </option>
            {slots.data.map((s) => (
              <option key={s.slot}>{s.slot}</option>
            ))}
          </Select>
        )
      )}
      <Input type="time" label="Start time" required {...register('start')} />
      <p>
        End time ·{' '}
        {end && Number.isFinite(end.getTime())
          ? end.toISOString().slice(11, 16)
          : '—'}{' '}
        · {c.zone}
      </p>
      <Input required label="Reason for visit" {...register('reason')} />
      <Input label="Priority" required {...register('priority')} />
      <Input label="Internal notes" {...register('notes')} />
      {!a && (
        <label>
          <input type="checkbox" {...register('walk_in')} /> Walk-in · check in
          immediately
        </label>
      )}
      {change.error && <p role="alert">{message(change.error)}</p>}
      <Button disabled={change.isPending}>
        {draft.drop
          ? 'Confirm reschedule'
          : a
            ? 'Save changes'
            : 'Book appointment'}
      </Button>
    </form>
  )
}
export function Details({
  c,
  directory: d,
  visit: a,
  manage,
  write,
  edit,
  done,
}: Props & {
  visit: Visit
  manage: boolean
  write: boolean
  edit: () => void
}) {
  const { id, clinic } = useAuth()
  const [status, setStatus] = useState('')
  const [reason, setReason] = useState('')
  const change = useChange()
  const history = useQuery({
    queryKey: ['transitions', c.tenant, a.id],
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const { data } = await getSupabase()
        .from('appointment_status_history')
        .select('id,status,created_at')
        .eq('clinic_id', c.tenant)
        .eq('appointment_id', a.id)
        .order('created_at')
        .throwOnError()
      return data
    },
  })
  const owner = d.owners.find((o) => o.id === a.owner_id)
  const next = workflow[a.status] ?? []
  return (
    <div className="grid gap-4 [overflow-wrap:anywhere]">
      <Status status={a.status} />
      {clinic?.staff_role === 'VET' &&
        id === a.vet_id &&
        ['CHECKED_IN', 'IN_PROGRESS', 'COMPLETED'].includes(a.status) && (
          <Link
            className="font-bold text-primary underline"
            to={'/clinic/medical-records/new?appointment=' + a.id}
          >
            Open consultation
          </Link>
        )}
      {clinic?.staff_role === 'VET' &&
        id === a.vet_id &&
        write &&
        ['CHECKED_IN', 'IN_PROGRESS', 'COMPLETED'].includes(a.status) && (
          <Link
            className="font-bold text-primary underline"
            to={'/clinic/vaccinations/new?appointment=' + a.id}
          >
            Record vaccination
          </Link>
        )}
      <dl className="grid gap-2">
        {Object.entries({
          'Appointment ID': a.id,
          Patient: d.pets.find((p) => p.id === a.pet_id)?.name,
          Owner: owner && display(owner),
          Veterinarian: vetName(c, a.vet_id),
          Type: c.types.find((t) => t.id === a.type_id)?.name,
          'Date and time':
            local(a.starts_at, c.zone).replace('T', ' ') +
            ' – ' +
            clock(a.ends_at, c.zone) +
            ' · ' +
            minutes(a) +
            ' min',
          Reason: a.reason,
          Priority: a.priority,
          'Internal notes': a.notes,
          'Cancellation reason': a.cancellation_reason,
          'Created by': a.created_by,
          'Walk-in': a.walk_in ? 'Yes' : 'No',
        }).map(([k, v]) => (
          <div key={k}>
            <dt className="text-sm text-muted-foreground">{k}</dt>
            <dd>{v || '—'}</dd>
          </div>
        ))}
      </dl>
      <h3>Status history</h3>
      {history.isError ? (
        <p role="alert">History unavailable.</p>
      ) : (
        history.data?.map((h) => (
          <p key={h.id} className="text-sm">
            {local(h.created_at, c.zone).replace('T', ' ')} · {label(h.status)}
          </p>
        ))
      )}
      {manage && canMove(a) && (
        <Button variant="outline" onClick={edit}>
          Edit or reschedule
        </Button>
      )}
      {write && next.length > 0 && (
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            change.mutate(
              () =>
                getSupabase()
                  .rpc('change_appointment_status', {
                    tenant: c.tenant,
                    booking: a.id,
                    version_at: a.updated_at,
                    next_status: status,
                    reason,
                  })
                  .throwOnError(),
              {
                onSuccess: () => done(local(a.starts_at, c.zone).slice(0, 10)),
              },
            )
          }}
        >
          <Select
            label="New status"
            required
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">Choose next status</option>
            {next.map((s) => (
              <option key={s} value={s}>
                {label(s)}
              </option>
            ))}
          </Select>
          {status === 'CANCELLED' && (
            <Input
              label="Cancellation reason"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          )}
          {change.error && <p role="alert">{message(change.error)}</p>}
          <Button disabled={change.isPending || !status}>
            {status === 'CANCELLED' ? 'Confirm cancellation' : 'Update status'}
          </Button>
        </form>
      )}
    </div>
  )
}
export function canMove(a: Visit) {
  return ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN'].includes(a.status)
}
