import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Card, Input, Select } from '@vetpulse/ui/components/elements'
import { Button } from '@vetpulse/ui/components/button'
import {
  notificationChannels,
  notificationTemplate,
  variables,
} from '@vetpulse/validation'
import type { Database } from '@vetpulse/api-client'
type ConfigDetails =
  Database['public']['Functions']['configure_notifications']['Args']['details']
import { useAuth } from '../auth/context'
import { getSupabase } from '../supabase'
import { pages } from '../patients/data'

export function useNotificationSettings(tenant: string) {
  const { id } = useAuth()
  return useQuery({
    queryKey: ['notification-settings', tenant, id],
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const db = getSupabase()
      const [templates, rules, prefs, clinic] = await Promise.all([
        pages(
          db
            .from('notification_templates')
            .select('*')
            .eq('clinic_id', tenant)
            .order('id'),
        ),
        pages(
          db
            .from('notification_rules')
            .select('*')
            .eq('clinic_id', tenant)
            .order('id'),
        ),
        pages(
          db
            .from('notification_preferences')
            .select('*')
            .eq('clinic_id', tenant)
            .order('id'),
        ),
        db
          .from('clinic_settings')
          .select('time_zone,notification_retention_days,notification_phone')
          .eq('clinic_id', tenant)
          .single()
          .throwOnError(),
      ])
      return { templates, rules, prefs, clinic: clinic.data }
    },
  })
}
type Settings = NonNullable<ReturnType<typeof useNotificationSettings>['data']>
function useSave(tenant: string, operation: string) {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async (details: ConfigDetails) => {
      await getSupabase()
        .rpc('configure_notifications', { tenant, operation, details })
        .throwOnError()
    },
    onSuccess: async () => {
      await cache.invalidateQueries({
        queryKey: ['notification-settings', tenant],
      })
    },
  })
}
function Feedback({ failed, saved }: { failed: boolean; saved: boolean }) {
  return failed ? (
    <p role="alert">
      Unable to save settings. Check your access and the entered values.
    </p>
  ) : saved ? (
    <p role="status">Settings saved.</p>
  ) : null
}
function Template({
  tenant,
  write,
  initial,
}: {
  tenant: string
  write: boolean
  initial?: Settings['templates'][number]
}) {
  const form = useForm({
    defaultValues: {
      channel: initial?.channel ?? 'EMAIL',
      language: initial?.language ?? 'en',
      subject: initial?.subject ?? '',
      body: initial?.body ?? '',
    },
  })
  const save = useSave(tenant, 'template')
  const [preview, setPreview] = useState<{ body: string; subject: string }>()
  const [invalid, setInvalid] = useState('')
  const examples = [
    'Alex',
    'Milo',
    'Willow Hospital',
    'Sample vaccine',
    '2030-05-01',
    '555-0100',
    '2030-05-01 10:30',
    'Dr Lee',
  ]
  const render = (text: string) =>
    text.replace(
      /\{\{([a-z_]+)\}\}/g,
      (_, key) => examples[variables.findIndex((v) => v === key)] ?? '',
    )
  return (
    <Card>
      <h3 className="mb-3 text-xl">
        {initial ? initial.channel + ' · ' + initial.language : 'New template'}
      </h3>
      <form
        className="grid gap-3"
        onSubmit={form.handleSubmit((v) => {
          const parsed = notificationTemplate.safeParse(v)
          setInvalid(
            parsed.success
              ? ''
              : (parsed.error.issues[0]?.message ?? 'Invalid template'),
          )
          if (parsed.success) save.mutate(parsed.data)
        })}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Template channel"
            disabled={!write || !!initial}
            {...form.register('channel')}
          >
            {notificationChannels.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
          <Input
            label="Language code"
            readOnly={!write || !!initial}
            required
            {...form.register('language')}
          />
        </div>
        <Input
          label="Subject"
          readOnly={!write}
          maxLength={150}
          {...form.register('subject')}
        />
        <label className="grid gap-2 font-semibold">
          Message body
          <textarea
            className="rounded-xl border border-border bg-card p-3"
            rows={4}
            required
            readOnly={!write}
            maxLength={4000}
            {...form.register('body')}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              const { subject, body } = form.getValues()
              setPreview({ subject: render(subject), body: render(body) })
            }}
          >
            Preview template
          </Button>
          {write && <Button disabled={save.isPending}>Save template</Button>}
        </div>
        {invalid && <p role="alert">{invalid}</p>}
        <Feedback failed={save.isError} saved={save.isSuccess} />
        {preview && (
          <div className="rounded-xl bg-muted p-4 [overflow-wrap:anywhere]">
            <strong>{preview.subject}</strong>
            <p className="whitespace-pre-wrap">{preview.body}</p>
          </div>
        )}
      </form>
    </Card>
  )
}
const defaults = [
  ['VAC_14_DAYS', -14],
  ['VAC_3_DAYS', -3],
  ['VAC_DUE', 0],
  ['VAC_OVERDUE_7', 7],
] as const
function Rule({
  tenant,
  code,
  offset,
  value,
  write,
}: {
  tenant: string
  code: string
  offset: number
  value?: Settings['rules'][number]
  write: boolean
}) {
  const form = useForm({
    defaultValues: {
      offset_days: value?.offset_days ?? offset,
      send_at: value?.send_at?.slice(0, 5) ?? '09:00',
      enabled: value?.enabled ?? false,
    },
  })
  const save = useSave(tenant, 'rule')
  return (
    <Card>
      <h3 className="font-bold">{code}</h3>
      <form
        className="mt-3 grid gap-3 sm:grid-cols-2"
        onSubmit={form.handleSubmit((v) => save.mutate({ ...v, code }))}
      >
        <Input
          label="Days relative to due date"
          type="number"
          required
          min={-365}
          max={365}
          readOnly={!write}
          {...form.register('offset_days', { valueAsNumber: true })}
        />
        <Input
          label="Local send time"
          type="time"
          required
          readOnly={!write}
          {...form.register('send_at')}
        />
        <label>
          <input
            type="checkbox"
            disabled={!write}
            {...form.register('enabled')}
          />{' '}
          Enabled
        </label>
        {write && <Button disabled={save.isPending}>Save rule</Button>}
      </form>
      <Feedback failed={save.isError} saved={save.isSuccess} />
    </Card>
  )
}
function Preferences({
  tenant,
  owner,
  channel,
  pref,
  write,
}: {
  tenant: string
  owner: string
  channel: string
  pref?: Settings['prefs'][number]
  write: boolean
}) {
  const form = useForm({
    defaultValues: {
      opt_in: pref?.opt_in ?? false,
      preferred: pref?.preferred ?? false,
      language: pref?.language ?? 'en',
      quiet_start: pref?.quiet_start?.slice(0, 5) ?? '',
      quiet_end: pref?.quiet_end?.slice(0, 5) ?? '',
    },
  })
  const save = useSave(tenant, 'preference')
  return (
    <Card>
      <h3 className="font-bold">{channel}</h3>
      <form
        className="mt-3 grid gap-3 sm:grid-cols-2"
        onSubmit={form.handleSubmit((v) =>
          save.mutate({
            ...v,
            quiet_start: v.quiet_start || null,
            quiet_end: v.quiet_end || null,
            channel,
            owner_id: owner,
          }),
        )}
      >
        <label>
          <input
            type="checkbox"
            disabled={!write}
            {...form.register('opt_in')}
          />{' '}
          Channel opt-in
        </label>
        <label>
          <input
            type="checkbox"
            disabled={!write}
            {...form.register('preferred')}
          />{' '}
          Preferred channel
        </label>
        <Input
          label="Notification language"
          readOnly={!write}
          required
          {...form.register('language')}
        />
        <Input
          label="Quiet hours start"
          type="time"
          readOnly={!write}
          {...form.register('quiet_start')}
        />
        <Input
          label="Quiet hours end"
          type="time"
          readOnly={!write}
          {...form.register('quiet_end')}
        />
        {write && (
          <Button disabled={save.isPending}>Save consent settings</Button>
        )}
      </form>
      <Feedback failed={save.isError} saved={save.isSuccess} />
    </Card>
  )
}
export function Consent({
  tenant,
  owner,
  settings,
  write,
}: {
  tenant: string
  owner: string
  settings: Settings
  write: boolean
}) {
  const { id } = useAuth()
  const history = useQuery({
    queryKey: ['notification-consent-history', tenant, id, owner],
    gcTime: 0,
    retry: false,
    queryFn: () =>
      pages(
        getSupabase()
          .from('notification_logs')
          .select('id,created_at,details')
          .eq('clinic_id', tenant)
          .eq('event', 'CONSENT')
          .eq('details->after->>owner_id', owner)
          .order('created_at', { ascending: false })
          .order('id'),
      ),
  })
  return (
    <section className="grid gap-3">
      <h2 className="text-xl">Owner notification preferences</h2>
      <p>
        General owner consent and an active channel opt-in are both required.
        Quiet hours use {settings.clinic.time_zone}.
      </p>
      {notificationChannels.map((c) => {
        const pref = settings.prefs.find(
          (p) => p.owner_id === owner && p.channel === c,
        )
        return (
          <Preferences
            key={owner + c + (pref?.changed_at ?? '') + String(pref?.preferred)}
            tenant={tenant}
            owner={owner}
            channel={c}
            pref={pref}
            write={write}
          />
        )
      })}
      <h3>Consent history</h3>
      {history.isError ? (
        <p role="alert">Consent history unavailable.</p>
      ) : !history.data ? (
        <p role="status">Loading consent history…</p>
      ) : history.data.length === 0 ? (
        <p>No recorded channel changes.</p>
      ) : (
        history.data.slice(0, 20).map((h) => {
          const details = h.details as {
            after: { channel: string; opt_in: boolean; preferred: boolean }
          }
          return (
            <p key={h.id}>
              {new Date(h.created_at).toLocaleString()} ·{' '}
              {details.after.channel} ·{' '}
              {details.after.opt_in ? 'Opted in' : 'Opted out'}
              {details.after.preferred ? ' · Preferred' : ''}
            </p>
          )
        })
      )}
    </section>
  )
}
export function NotificationSettings({
  tenant,
  write,
}: {
  tenant: string
  write: boolean
}) {
  const q = useNotificationSettings(tenant)
  const settings = useSave(tenant, 'settings')
  if (q.isError)
    return <p role="alert">Notification configuration unavailable.</p>
  if (!q.data) return <p role="status">Loading configuration…</p>
  const d = q.data
  return (
    <div className="grid gap-4">
      <h1 className="text-3xl">Notification templates and rules</h1>
      <p>Use these variables in double braces. {variables.join(', ')}.</p>
      {write && <Template tenant={tenant} write />}
      {d.templates.map((t) => (
        <Template key={t.id} initial={t} tenant={tenant} write={write} />
      ))}
      <h2 className="text-xl">Vaccination reminder rules</h2>
      <p>
        Negative offsets run before the due date. Local send times use{' '}
        {d.clinic.time_zone}.
      </p>
      {defaults.map(([code, offset]) => (
        <Rule
          key={code}
          code={code}
          offset={offset}
          value={d.rules.find((r) => r.code === code)}
          tenant={tenant}
          write={write}
        />
      ))}
      <h2 className="text-xl">Hospital notification settings</h2>
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault()
          const values = new FormData(e.currentTarget)
          settings.mutate({
            retention_days: Number(values.get('retention')),
            telephone: String(values.get('phone') ?? ''),
          })
        }}
      >
        <Input
          label="Operational log retention (days)"
          type="number"
          name="retention"
          min={7}
          max={365}
          required
          readOnly={!write}
          defaultValue={d.clinic.notification_retention_days}
        />
        <Input
          label="Hospital telephone"
          type="tel"
          name="phone"
          readOnly={!write}
          defaultValue={d.clinic.notification_phone ?? ''}
        />
        {write && (
          <Button disabled={settings.isPending}>
            Save notification settings
          </Button>
        )}
      </form>
      <Feedback failed={settings.isError} saved={settings.isSuccess} />
    </div>
  )
}
