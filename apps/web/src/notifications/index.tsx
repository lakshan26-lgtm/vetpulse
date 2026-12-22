import { useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Badge,
  Card,
  Input,
  Pagination,
  Select,
} from '@vetpulse/ui/components/elements'
import { Button } from '@vetpulse/ui/components/button'
import { notificationChannels, notificationMonitor } from '@vetpulse/validation'
import { useAuth } from '../auth/context'
import type { Access } from '../auth/permissions'
import { getSupabase } from '../supabase'
import { display, pages, useDirectory } from '../patients/data'
import {
  Consent,
  NotificationSettings,
  useNotificationSettings,
} from './settings'

const link = 'font-semibold text-primary underline'
const statuses = [
  'PENDING',
  'PROCESSING',
  'SENT',
  'DELIVERED',
  'FAILED',
  'CANCELLED',
  'SKIPPED',
]
const format = (date: string, zone: string) =>
  new Date(date).toLocaleString(undefined, { timeZone: zone })
export default function Notifications({ clinic }: { clinic: Access }) {
  const { pathname } = useLocation()
  if (pathname.endsWith('/notification-templates'))
    return (
      <NotificationSettings
        tenant={clinic.clinic_id}
        write={clinic.entitlement !== 'read_only'}
      />
    )
  return (
    <Centre
      tenant={clinic.clinic_id}
      write={['trial', 'subscription'].includes(clinic.entitlement)}
    />
  )
}
function Centre({ tenant, write }: { tenant: string; write: boolean }) {
  const { id } = useAuth()
  const [params, setParams] = useSearchParams()
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selected, select] = useState('')
  const [channel, setChannel] = useState('EMAIL')
  const cache = useQueryClient()
  const settings = useNotificationSettings(tenant)
  const directory = useDirectory(tenant)
  const queue = useQuery({
    queryKey: ['notification-queue', tenant, id],
    gcTime: 0,
    retry: false,
    refetchInterval: 15000,
    queryFn: () =>
      pages(
        getSupabase()
          .from('notification_queue')
          .select(
            'id,owner_id,pet_id,due_on,rule,channel,status,scheduled_at,available_at,created_at,updated_at,attempts,provider,provider_id,failure_reason,mock_test,max_attempts,manual_retried',
          )
          .eq('clinic_id', tenant)
          .order('created_at', { ascending: false })
          .order('id'),
      ),
  })
  const attempts = useQuery({
    queryKey: ['notification-attempts', tenant, id, selected],
    enabled: !!selected,
    gcTime: 0,
    retry: false,
    queryFn: () =>
      pages(
        getSupabase()
          .from('notification_delivery_attempts')
          .select('id,attempt,provider,outcome,created_at')
          .eq('clinic_id', tenant)
          .eq('queue_id', selected)
          .order('attempt', { ascending: false }),
      ),
  })
  const mutation = useMutation({
    mutationFn: async ({
      operation,
      job,
    }: {
      operation: string
      job?: string
    }) => {
      await getSupabase()
        .rpc('manage_notification', { tenant, operation, job, channel })
        .throwOnError()
    },
    onSuccess: async () => {
      await cache.invalidateQueries({
        queryKey: ['notification-queue', tenant],
      })
    },
  })
  const owner = params.get('owner') ?? ''
  const names = new Map(directory.data?.owners.map((o) => [o.id, display(o)]))
  const pets = new Map(directory.data?.pets.map((p) => [p.id, p.name]))
  if (queue.isError || directory.isError || settings.isError)
    return (
      <p role="alert">
        Notification history unavailable.{' '}
        <Button
          onClick={() => {
            void queue.refetch()
            void settings.refetch()
            void directory.refetch()
          }}
        >
          Retry
        </Button>
      </p>
    )
  if (!queue.data || !directory.data || !settings.data)
    return <p role="status">Loading notifications…</p>
  const zone = settings.data.clinic.time_zone
  const rows = queue.data.filter(
    (q) =>
      (!status || q.status === status) &&
      (!owner || q.owner_id === owner) &&
      [
        q.id,
        names.get(q.owner_id ?? ''),
        pets.get(q.pet_id ?? ''),
        q.channel,
        q.rule,
        q.status,
      ]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  const total = Math.ceil(rows.length / 10)
  const current = Math.min(page, total || 1)
  const detail = queue.data.find((q) => q.id === selected)
  return (
    <div className="grid gap-5 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">Notifications</h1>
        <Link className={link} to="/clinic/settings/notification-templates">
          Templates and rules
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {['PENDING', 'SENT', 'DELIVERED', 'FAILED'].map((s) => (
          <Card key={s}>
            <strong className="block text-2xl">
              {queue.data.filter((q) => q.status === s).length}
            </strong>
            {s === 'PENDING'
              ? 'Pending / scheduled'
              : s === 'SENT'
                ? 'Accepted by provider'
                : s === 'DELIVERED'
                  ? 'Confirmed delivery'
                  : 'Failed'}
          </Card>
        ))}
      </div>
      {write && (
        <div className="flex flex-wrap items-end gap-3">
          <Select
            label="Mock test channel"
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
          >
            {notificationChannels.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
          <Button
            disabled={mutation.isPending}
            onClick={() => mutation.mutate({ operation: 'test' })}
          >
            Queue mock test
          </Button>
        </div>
      )}
      {mutation.isError && (
        <p role="alert">
          Unable to queue notification. Check the subscription, retry limit and
          test rate limit.
        </p>
      )}
      {mutation.isSuccess && <p role="status">Notification queued.</p>}
      <details
        open={owner ? true : undefined}
        className="rounded-xl border border-line p-4"
      >
        <summary className="cursor-pointer font-bold">
          Owner preferences and consent
        </summary>
        <div className="mt-3 grid gap-4">
          <Select
            label="Select owner"
            value={owner}
            onChange={(e) =>
              setParams(e.target.value ? { owner: e.target.value } : {})
            }
          >
            <option value="">Choose owner</option>
            {directory.data.owners
              .filter((o) => !o.archived)
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {display(o)} · {o.id.slice(0, 8)}
                </option>
              ))}
          </Select>
          {owner && names.has(owner) && (
            <Consent
              tenant={tenant}
              owner={owner}
              settings={settings.data}
              write={write}
            />
          )}
        </div>
      </details>
      <h2 className="text-xl">History and scheduled notifications</h2>
      <div className="grid gap-3 sm:grid-cols-2" onChange={() => setPage(1)}>
        <Input
          label="Search notifications"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          label="Notification status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">All statuses</option>
          {statuses.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
      </div>
      {!rows.length && <p>No matching notifications.</p>}
      {rows.slice((current - 1) * 10, current * 10).map((q) => (
        <Card
          key={q.id}
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <div>
            <strong>
              {q.mock_test
                ? 'Synthetic mock test'
                : (names.get(q.owner_id ?? '') ?? 'Owner')}{' '}
              · {q.channel}
            </strong>
            <p>
              {q.rule} · Scheduled {format(q.scheduled_at, zone)} ({zone})
            </p>
          </div>
          <Badge>{q.status}</Badge>
          <Button variant="outline" onClick={() => select(q.id)}>
            View details
          </Button>
        </Card>
      ))}
      {total > 1 && (
        <Pagination page={current} total={total} onChange={setPage} />
      )}
      {detail && (
        <Card className="grid gap-3">
          <h2 className="text-xl">Notification details</h2>
          <p>Reference · {detail.id}</p>
          <p>Pet · {pets.get(detail.pet_id ?? '') ?? '—'}</p>
          <p>Status · {detail.status}</p>
          <p>Provider · {detail.provider ?? 'Pending'}</p>
          <p>Provider reference · {detail.provider_id ?? '—'}</p>
          <p>
            Attempts · {detail.attempts} / {detail.max_attempts}
          </p>
          <p>Reason · {detail.failure_reason?.replaceAll('_', ' ') ?? '—'}</p>
          {detail.status === 'PENDING' && (
            <p>Next attempt · {format(detail.available_at, zone)}</p>
          )}
          {attempts.isError ? (
            <p role="alert">Attempt history unavailable.</p>
          ) : !attempts.data ? (
            <p role="status">Loading attempts…</p>
          ) : (
            attempts.data.map((a) => (
              <p key={a.id}>
                {format(a.created_at, zone)} · {a.provider} ·{' '}
                {a.outcome.replaceAll('_', ' ')}
              </p>
            ))
          )}
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => select('')}>
              Close details
            </Button>
            {write && detail.status === 'FAILED' && !detail.manual_retried && (
              <Button
                disabled={mutation.isPending}
                onClick={() => {
                  if (window.confirm('Queue one more attempt?'))
                    mutation.mutate({ operation: 'retry', job: detail.id })
                }}
              >
                Retry notification
              </Button>
            )}
          </div>
        </Card>
      )}
    </div>
  )
}
export function NotificationMonitoring() {
  const { id } = useAuth()
  const q = useQuery({
    queryKey: ['platform-notifications', id],
    gcTime: 0,
    retry: false,
    refetchInterval: 15000,
    queryFn: async () => {
      const { data } = await getSupabase()
        .rpc('notification_monitor')
        .throwOnError()
      return notificationMonitor.parse(data)
    },
  })
  if (q.isError)
    return (
      <p role="alert">
        Notification monitoring unavailable.{' '}
        <Button onClick={() => void q.refetch()}>Retry</Button>
      </p>
    )
  if (!q.data) return <p role="status">Loading notification metrics…</p>
  const d = q.data
  return (
    <section className="grid gap-4">
      <h1 className="text-3xl">Notification monitoring</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {Object.entries({
          Total: d.total,
          Pending: d.pending,
          Accepted: d.sent,
          Delivered: d.delivered,
          Failed: d.failed,
        }).map(([label, value]) => (
          <Card key={label}>
            <strong className="block text-2xl">{value}</strong>
            {label}
          </Card>
        ))}
      </div>
      <Card>
        <h2 className="text-xl">Provider and processing health</h2>
        <p>Provider mode · {d.provider_mode}</p>
        <p>
          Last recorded attempt ·{' '}
          {d.last_attempt
            ? new Date(d.last_attempt).toLocaleString()
            : 'No attempts recorded'}
        </p>
        {d.errors.length ? (
          d.errors.map((e) => (
            <p key={e.name}>
              {e.name.replaceAll('_', ' ')} · {e.count}
            </p>
          ))
        ) : (
          <p>No current processing errors recorded.</p>
        )}
      </Card>
      {(
        [
          ['Notifications by channel', d.channels],
          ['Notifications by hospital', d.hospitals],
        ] as const
      ).map(([label, items]) => (
        <Card key={label} className="grid gap-2">
          <h2 className="text-xl">{label}</h2>
          {!items.length && <p>No notifications recorded.</p>}
          {items.map((item, i) => (
            <div
              className="flex flex-wrap items-center gap-3"
              key={item.name + i}
            >
              <span>{item.name}</span>
              <progress
                className="accent-primary"
                aria-label={item.name}
                value={item.count}
                max={Math.max(1, ...items.map((x) => x.count))}
              />
              {item.count}
            </div>
          ))}
        </Card>
      ))}
    </section>
  )
}
