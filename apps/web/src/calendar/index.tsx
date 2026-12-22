import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '@vetpulse/ui/components/button'
import { Input, Select } from '@vetpulse/ui/components/elements'
import { Dialog } from '@vetpulse/ui/components/overlays'
import { useDirectory } from '../patients/data'
import type { Access } from '../auth/permissions'
import {
  dateOf,
  dayName,
  isoDay,
  clock,
  move,
  range,
  useCalendar,
  useEntries,
  workflow,
  vetName,
  type Visit,
} from './model'
import { Details, Editor, Status, canMove, label, type Draft } from './visit'
import { Settings } from './settings'
const views = ['Day', 'Week', 'Month', 'List']
export default function CalendarPage({ clinic }: { clinic: Access }) {
  const tenant = clinic.clinic_id
  const context = useCalendar(tenant)
  const directory = useDirectory(tenant)
  const c = context.data
  const write = ['trial', 'subscription'].includes(clinic.entitlement)
  const manage = write && clinic.staff_role !== 'VET'
  const [params] = useSearchParams()
  const [view, setView] = useState('Day')
  const [anchor, setAnchor] = useState(() => {
    const d = params.get('date') ?? ''
    return /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d))
      ? d
      : ''
  })
  const [vet, setVet] = useState('')
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const [notice, setNotice] = useState('')
  const [draft, setDraft] = useState<Draft>()
  const [selected, select] = useState<Visit>()
  const today = dateOf(new Date(), c?.zone ?? 'UTC')
  const day = anchor || today
  const days = range(day, view)
  const visits = useEntries(c, days[0]!, days.at(-1)!)
  if (context.isError || directory.isError || visits.isError)
    return (
      <div role="alert">
        Unable to load calendar.{' '}
        <Button
          onClick={() => {
            void context.refetch()
            void directory.refetch()
            if (c) void visits.refetch()
          }}
        >
          Retry
        </Button>
      </div>
    )
  if (!c || !directory.data) return <p role="status">Loading calendar…</p>
  const rows = (visits.data ?? []).filter(
    (a) =>
      (!vet || vet === a.vet_id) &&
      (!type || type === a.type_id) &&
      (!status || status === a.status),
  )
  const vets = c.vets.filter(
    (v) =>
      (v.available || rows.some((a) => a.vet_id === v.id)) &&
      (!vet || vet === v.id),
  )
  const open =
    draft ||
    selected ||
    (params.has('book') && manage && !notice && !anchor ? { day } : undefined)
  const activeDraft =
    draft ??
    (open && !selected
      ? { day, patient: params.get('patient') ?? undefined }
      : undefined)
  function close() {
    setDraft(undefined)
    select(undefined)
    setAnchor(day)
  }
  function done(date: string) {
    close()
    setAnchor(date)
    setNotice('Appointment saved.')
    setStatus('')
    setVet('')
    setType('')
  }
  function navigate(n: number) {
    setAnchor(
      move(
        day,
        n * (view === 'Week' || view === 'List' ? 7 : 1),
        view === 'Month',
      ),
    )
  }
  function cell(date: string, resource?: string) {
    const entries = rows.filter(
      (a) =>
        dateOf(a.starts_at, c!.zone) === date &&
        (!resource || resource === a.vet_id),
    )
    const shifts = c!.hours.filter(
      (h) => h.weekday === isoDay(date) && h.vet_id === resource,
    )
    return (
      <section
        key={date + (resource ?? '')}
        className={
          'min-w-0 rounded-xl border p-2 ' +
          (date === today ? 'border-primary bg-muted' : 'border-line')
        }
        onDragOver={(e) => {
          if (manage) e.preventDefault()
        }}
        onDrop={(e) => {
          e.preventDefault()
          const a = rows.find(
            (i) => i.id === e.dataTransfer.getData('text/plain'),
          )
          if (manage && a && canMove(a))
            setDraft({
              visit: a,
              day: date,
              vet: resource ?? a.vet_id,
              drop: true,
            })
        }}
      >
        <h3 className="text-sm">
          {resource ? vetName(c!, resource) : dayName(date)}
        </h3>
        {resource && (
          <p className="my-1 text-xs text-muted-foreground">
            {shifts
              .map(
                (s) =>
                  (s.is_break ? 'Break ' : '') +
                  s.opens.slice(0, 5) +
                  '–' +
                  s.closes.slice(0, 5),
              )
              .join(' · ') || 'No shift'}
          </p>
        )}
        {entries.map((a) => {
          const t = c!.types.find((t) => t.id === a.type_id)
          return (
            <button
              type="button"
              key={a.id}
              draggable={manage && canMove(a)}
              onDragStart={(e) => e.dataTransfer.setData('text/plain', a.id)}
              onClick={() => select(a)}
              className="my-2 grid w-full gap-1 rounded-lg border border-line border-l-4 bg-card p-2 text-left text-sm hover:bg-muted"
              style={{ borderLeftColor: t?.colour }}
            >
              <strong>
                {clock(a.starts_at, c!.zone)}–{clock(a.ends_at, c!.zone)} ·{' '}
                {directory.data?.pets.find((p) => p.id === a.pet_id)?.name}
              </strong>
              <span>
                {t?.name} · {vetName(c!, a.vet_id)}
              </span>
              <Status status={a.status} />
            </button>
          )
        })}
        {!entries.length && (
          <p className="my-2 text-xs text-muted-foreground">No bookings</p>
        )}
        {manage && view !== 'List' && (
          <button
            className="min-h-9 text-sm font-semibold text-primary underline"
            aria-label={
              'Book ' +
              date +
              (resource ? ' with ' + vetName(c!, resource) : '')
            }
            onClick={() => setDraft({ day: date, vet: resource ?? vet })}
          >
            + Book
          </button>
        )}
      </section>
    )
  }
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl">Appointments</h1>
          <p className="text-sm text-muted-foreground">
            {c.zone} ·{' '}
            {clinic.staff_role === 'VET' ? 'My schedule' : 'Hospital calendar'}
          </p>
        </div>
        {manage && (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setDraft({ day, vet })}>
              New appointment
            </Button>
            <Button
              variant="outline"
              onClick={() => setDraft({ day: today, vet, walk: true })}
            >
              Walk-in
            </Button>
          </div>
        )}
      </div>
      {write && clinic.staff_role === 'CLINIC_ADMIN' && <Settings c={c} />}
      {notice && <p role="status">{notice}</p>}
      <div className="flex flex-wrap gap-2">
        {views.map((v) => (
          <Button
            key={v}
            aria-pressed={v === view}
            variant={v === view ? 'default' : 'outline'}
            onClick={() => setView(v)}
          >
            {v}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <Button variant="outline" onClick={() => navigate(-1)}>
          Previous
        </Button>
        <Button variant="outline" onClick={() => setAnchor(today)}>
          Today
        </Button>
        <Button variant="outline" onClick={() => navigate(1)}>
          Next
        </Button>
        <Input
          type="date"
          label="Calendar date"
          value={day}
          onChange={(e) => {
            if (e.target.value) setAnchor(e.target.value)
          }}
        />
      </div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-3">
        <Select
          label="Veterinarian"
          value={vet}
          onChange={(e) => setVet(e.target.value)}
        >
          <option value="">All authorized vets</option>
          {c.vets.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </Select>
        <Select
          label="Type filter"
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          <option value="">All types</option>
          {c.types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </Select>
        <Select
          label="Status filter"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">All statuses</option>
          {Object.keys(workflow).map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </Select>
      </div>
      <h2 className="text-xl">
        {dayName(days[0]!)}
        {days.length > 1 ? ' – ' + dayName(days.at(-1)!) : ''} · {rows.length}{' '}
        appointments
      </h2>
      {manage && (
        <p className="text-sm text-muted-foreground">
          Drag to another date or vet, or open a booking and choose Edit or
          reschedule.
        </p>
      )}
      {visits.isPending ? (
        <p role="status">Loading appointments…</p>
      ) : view === 'Day' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {!vets.length && <p>No matching veterinarians.</p>}
          {vets.map((v) => cell(day, v.id))}
        </div>
      ) : (
        <div
          className={
            view === 'List'
              ? 'grid gap-2'
              : 'grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-7'
          }
        >
          {view === 'Month' &&
            Array.from({ length: isoDay(days[0]!) - 1 }, (_, i) => (
              <div aria-hidden key={i} className="hidden xl:block" />
            ))}
          {days
            .filter(
              (d) =>
                view !== 'List' ||
                rows.some((a) => dateOf(a.starts_at, c.zone) === d),
            )
            .map((d) => cell(d))}
          {view === 'List' && !rows.length && (
            <p>No appointments match this week.</p>
          )}
        </div>
      )}
      {!!open && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v) close()
          }}
          trigger={<button hidden />}
          title={
            activeDraft
              ? activeDraft.visit
                ? 'Reschedule appointment'
                : 'Book a visit'
              : 'Appointment details'
          }
          description={'Hospital time · ' + c.zone}
        >
          {activeDraft && manage ? (
            <Editor
              c={c}
              directory={directory.data}
              done={done}
              draft={activeDraft}
            />
          ) : (
            selected && (
              <Details
                c={c}
                directory={directory.data}
                done={done}
                visit={selected}
                manage={manage}
                write={write}
                edit={() =>
                  setDraft({
                    visit: selected,
                    day: dateOf(selected.starts_at, c.zone),
                  })
                }
              />
            )
          )}
        </Dialog>
      )}
    </div>
  )
}
