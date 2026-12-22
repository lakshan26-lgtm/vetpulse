import { useForm } from 'react-hook-form'
import { Button } from '@vetpulse/ui/components/button'
import { Input, Select } from '@vetpulse/ui/components/elements'
import { ConfirmDialog } from '@vetpulse/ui/components/overlays'
import { getSupabase } from '../supabase'
import { local, useChange, message, vetName, type Calendar } from './model'
const days = [
  '',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
]
const grid = 'grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-3'
export function Settings({ c }: { c: Calendar }) {
  const zone = useForm<{ zone: string }>()
  const hours = useForm<{
    vet_id: string
    weekday: string
    opens: string
    closes: string
    is_break: boolean
  }>()
  const leave = useForm<{ vet_id: string; start: string; end: string }>()
  const change = useChange()
  const save = (
    operation: string,
    details: Record<string, string | boolean | null>,
  ) =>
    change.mutate(() =>
      getSupabase()
        .rpc('configure_calendar', { tenant: c.tenant, operation, details })
        .throwOnError(),
    )
  const remove = (operation: string, id: string) => (
    <ConfirmDialog
      title="Remove availability rule?"
      description="Existing future appointments must still fit the schedule."
      trigger={<Button variant="outline">Remove</Button>}
      onConfirm={() => save(operation, { id })}
    />
  )
  const vets = c.vets
    .filter((v) => v.available)
    .map((v) => (
      <option key={v.id} value={v.id}>
        {v.name}
      </option>
    ))
  return (
    <details className="rounded-xl border border-line p-4">
      <summary className="cursor-pointer font-bold">Calendar settings</summary>
      <fieldset disabled={change.isPending} className="mt-4 grid min-w-0 gap-5">
        <form
          className={grid}
          onSubmit={zone.handleSubmit((v) => save('timezone', v))}
        >
          <Input
            label="Hospital timezone (IANA)"
            required
            list="zones"
            defaultValue={c.zone}
            {...zone.register('zone')}
          />
          <datalist id="zones">
            {['UTC', ...Intl.supportedValuesOf('timeZone')].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </datalist>
          <Button>Set timezone</Button>
        </form>
        <h2 className="text-xl">Weekly hours and breaks</h2>
        <p>
          Set hospital hours and a shift for each veterinarian. Breaks override
          working hours. All times use {c.zone}.
        </p>
        <form
          className={grid}
          onSubmit={hours.handleSubmit((v) =>
            save('hours', { ...v, vet_id: v.vet_id || null }),
          )}
        >
          <Select label="Schedule for" {...hours.register('vet_id')}>
            <option value="">Hospital</option>
            {vets}
          </Select>
          <Select label="Weekday" {...hours.register('weekday')}>
            {days.slice(1).map((d, i) => (
              <option key={d} value={i + 1}>
                {d}
              </option>
            ))}
          </Select>
          <Input
            label="From"
            required
            type="time"
            {...hours.register('opens')}
          />
          <Input
            label="Until"
            required
            type="time"
            {...hours.register('closes')}
          />
          <label>
            <input type="checkbox" {...hours.register('is_break')} /> Break
          </label>
          <Button>Add hours</Button>
        </form>
        {c.hours.map((h) => (
          <div
            key={h.id}
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <span>
              {h.vet_id ? vetName(c, h.vet_id) : 'Hospital'} · {days[h.weekday]}{' '}
              · {h.opens.slice(0, 5)}–{h.closes.slice(0, 5)}{' '}
              {h.is_break ? 'break' : ''}
            </span>
            {remove('remove_hours', h.id)}
          </div>
        ))}
        <h2 className="text-xl">Leave and unavailable periods</h2>
        <form
          className={grid}
          onSubmit={leave.handleSubmit((v) => save('leave', v))}
        >
          <Select
            required
            label="Unavailable vet"
            {...leave.register('vet_id')}
          >
            {vets}
          </Select>
          <Input
            required
            type="datetime-local"
            label="Starts"
            {...leave.register('start')}
          />
          <Input
            required
            type="datetime-local"
            label="Ends"
            {...leave.register('end')}
          />
          <Button disabled={!vets.length}>Add leave</Button>
        </form>
        {c.leave.map((l) => (
          <div
            key={l.id}
            className="flex flex-wrap items-center justify-between gap-2"
          >
            {vetName(c, l.vet_id)} ·{' '}
            {local(l.starts_at, c.zone).replace('T', ' ')} –{' '}
            {local(l.ends_at, c.zone).replace('T', ' ')}
            {remove('remove_leave', l.id)}
          </div>
        ))}
        <h2 className="text-xl">Appointment types</h2>
        {c.types.map((t) => (
          <form
            key={t.id}
            className={grid}
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              save('type', {
                id: t.id,
                minutes: String(f.get('minutes')),
                colour: String(f.get('colour')),
              })
            }}
          >
            <Input
              required
              label={t.name + ' · minutes'}
              type="number"
              min="1"
              max="1439"
              name="minutes"
              defaultValue={t.minutes}
            />
            <Input
              label={t.name + ' colour'}
              type="color"
              name="colour"
              className="h-12 p-1"
              defaultValue={t.colour}
            />
            <Button variant="outline">Save {t.name}</Button>
          </form>
        ))}
      </fieldset>
      <div className="sticky bottom-0 bg-card py-2">
        {change.error ? (
          <p role="alert">{message(change.error)}</p>
        ) : change.isSuccess ? (
          <p role="status">Settings saved.</p>
        ) : null}
      </div>
    </details>
  )
}
