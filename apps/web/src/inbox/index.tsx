import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCheck, Clock, AlertCircle, Plus } from 'lucide-react'
import { Input, Select, Badge } from '@vetpulse/ui/components/elements'
import { Button } from '@vetpulse/ui/components/button'
import { useAuth } from '../auth/context'
import type { Access } from '../auth/permissions'
import { getSupabase } from '../supabase'
import { useDirectory, pages, display } from '../patients/data'
import { stamp, useThreads, useUnread } from './data'
import { Composer, Attachment } from './composer'

const channels = ['EMAIL', 'SMS', 'WHATSAPP', 'IN_APP']
const states = ['OPEN', 'PENDING', 'RESOLVED', 'ARCHIVED']
const options = (values: string[]) =>
  values.map((v) => <option key={v}>{v}</option>)
export default function Inbox({ clinic }: { clinic: Access }) {
  const tenant = clinic.clinic_id
  const write = ['trial', 'subscription'].includes(clinic.entitlement)
  const { id } = useAuth()
  const [params, navigate] = useSearchParams()
  const [owner, setOwner] = useState(params.get('owner') ?? '')
  const [pet, setPet] = useState(params.get('pet') ?? '')
  const [review, setReview] = useState(false)
  const [search, find] = useState('')
  const [channel, filterChannel] = useState('')
  const [status, filterStatus] = useState('')
  const [agent, filterAgent] = useState('')
  const [feedback, setFeedback] = useState('')
  const directory = useDirectory(tenant)
  const threads = useThreads(tenant)
  const unread = useUnread(tenant)
  const cache = useQueryClient()
  const content = useQuery({
    queryKey: ['inbox', tenant, id, 'content'],
    gcTime: 0,
    retry: false,
    refetchInterval: 30000,
    queryFn: async () => {
      const db = getSupabase()
      const [messages, files, staff] = await Promise.all([
        pages(
          db
            .from('messages')
            .select('*')
            .eq('clinic_id', tenant)
            .order('created_at')
            .order('id'),
        ),
        pages(
          db
            .from('message_attachments')
            .select('*')
            .eq('clinic_id', tenant)
            .order('message_id'),
        ),
        db.rpc('inbox_staff', { tenant }).throwOnError(),
      ])
      return { messages, files, staff: staff.data }
    },
  })
  const action = useMutation({
    mutationFn: async ({
      operation,
      payload,
    }: {
      operation: string
      payload: Record<string, string | string[]>
    }) => {
      const { data } = await getSupabase()
        .rpc('inbox_action', { tenant, operation, payload })
        .throwOnError()
      return data
    },
    onMutate: () => setFeedback(''),
    onSuccess: async (thread, { operation }) => {
      await cache.invalidateQueries({ queryKey: ['inbox', tenant] })
      if (operation === 'start') navigate({ thread })
      setFeedback(
        operation === 'send'
          ? 'Message queued for mock delivery.'
          : 'Conversation updated.',
      )
    },
  })
  if ([directory, threads, content, unread].some((q) => q.isError))
    return (
      <p role="alert">
        Inbox unavailable. Check your connection and hospital access.
      </p>
    )
  if (!directory.data || !threads.data || !content.data || !unread.data)
    return <p role="status">Loading inbox…</p>
  const { owners, pets, links } = directory.data
  const { messages, files, staff } = content.data
  const names = new Map(owners.map((o) => [o.id, display(o)]))
  const patients = new Map(pets.map((p) => [p.id, p.name]))
  const people = new Map(staff.map((s) => [s.staff, s.label]))
  const agents = staff.map((s) => (
    <option key={s.staff} value={s.staff}>
      {s.label}
    </option>
  ))
  const needle = search.trim().toLowerCase()
  const matches = new Set(
    messages
      .filter((m) => m.body.toLowerCase().includes(needle))
      .map((m) => m.conversation_id),
  )
  const visible = threads.data.filter(
    (t) =>
      (!review || !t.owner_id) &&
      (!channel || t.channel === channel) &&
      (!status || t.status === status) &&
      (!agent || (t.assigned_to ?? 'none') === agent) &&
      (!needle ||
        matches.has(t.id) ||
        [
          names.get(t.owner_id ?? ''),
          patients.get(t.pet_id ?? ''),
          t.unmatched_sender,
        ].some((v) => v?.toLowerCase().includes(needle))),
  )
  const t = threads.data.find((t) => t.id === params.get('thread'))
  const contact = owners.find((o) => o.id === t?.owner_id)
  const patient = pets.find((p) => p.id === t?.pet_id)
  const seen = unread.data
    .filter((m) => m.conversation_id === t?.id)
    .map((m) => m.id)
  const change = (operation: string, data: Record<string, string | string[]>) =>
    action.mutate({ operation, payload: { thread: t!.id, ...data } })
  const starting = params.has('new')
  const related = links.filter((l) => l.pet_id === pet)
  const selectedOwner = owner || related[0]?.owner_id || ''
  const panel =
    'min-w-0 space-y-3 rounded-xl border p-3 text-sm [overflow-wrap:anywhere]'
  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Hospital inbox</h1>
          <p className="text-sm text-muted-foreground">
            {unread.data.length} unread · Mock delivery
          </p>
        </div>
        <Button
          disabled={!write}
          onClick={() => {
            setOwner('')
            setPet('')
            navigate({ new: '1' })
          }}
        >
          <Plus aria-hidden />
          New conversation
        </Button>
      </header>
      {action.isError ? (
        <p role="alert">Change failed. Check access and try again.</p>
      ) : (
        <p role="status">{feedback}</p>
      )}
      <div className="grid min-w-0 gap-3 md:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)_14rem]">
        <aside className={panel} aria-label="Conversation list">
          <Input
            label="Search owner, pet or text"
            type="search"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
          <label className="flex min-h-8 items-center gap-2">
            <input
              type="checkbox"
              checked={review}
              onChange={(e) => setReview(e.target.checked)}
            />
            Sender review only
          </label>
          <details>
            <summary className="cursor-pointer py-2 font-semibold">
              Filters {[channel, status, agent].filter(Boolean).length || ''}
            </summary>
            <Select
              label="Channel"
              value={channel}
              onChange={(e) => filterChannel(e.target.value)}
            >
              <option value="">All channels</option>
              {options(channels)}
            </Select>
            <Select
              label="Status"
              value={status}
              onChange={(e) => filterStatus(e.target.value)}
            >
              <option value="">All statuses</option>
              {options(states)}
            </Select>
            <Select
              label="Assigned staff"
              value={agent}
              onChange={(e) => filterAgent(e.target.value)}
            >
              <option value="">Everyone</option>
              <option value="none">Unassigned</option>
              {agents}
            </Select>
          </details>
          <div className="max-h-[40vh] space-y-1 overflow-auto p-1 md:max-h-[65vh]">
            {!visible.length && <p>No conversations found.</p>}
            {visible.map((item) => {
              const count = unread.data.filter(
                (m) => m.conversation_id === item.id,
              ).length
              return (
                <Link
                  key={item.id}
                  aria-current={t === item ? 'page' : undefined}
                  className={
                    'block rounded-lg border p-3 hover:bg-muted ' +
                    (t === item ? 'border-primary bg-muted' : '')
                  }
                  to={'?thread=' + item.id}
                  onClick={() => {
                    setFeedback('')
                    action.reset()
                  }}
                >
                  <strong>
                    {names.get(item.owner_id ?? '') ?? 'Sender review'}
                  </strong>{' '}
                  {count > 0 && <Badge>{count} unread</Badge>}
                  <span className="block">
                    {patients.get(item.pet_id ?? '') ?? item.unmatched_sender}
                  </span>
                  <span className="block text-xs">
                    {item.channel} · {item.status}
                  </span>
                  <time className="text-xs text-muted-foreground">
                    {stamp(item.updated_at)}
                  </time>
                </Link>
              )
            })}
          </div>
        </aside>
        {starting ? (
          <form
            className={panel}
            onSubmit={(e) => {
              e.preventDefault()
              action.mutate({
                operation: 'start',
                payload: {
                  owner: selectedOwner,
                  ...(pet ? { pet } : {}),
                  channel: String(new FormData(e.currentTarget).get('via')),
                },
              })
            }}
          >
            <h2 className="text-lg">New conversation</h2>
            <Select
              label="Owner"
              required
              value={selectedOwner}
              onChange={(e) => {
                setOwner(e.target.value)
                setPet(params.get('pet') ?? '')
              }}
            >
              <option value="">Choose owner</option>
              {owners
                .filter(
                  (o) =>
                    !o.archived &&
                    (!params.get('pet') ||
                      links.some(
                        (l) =>
                          l.owner_id === o.id && l.pet_id === params.get('pet'),
                      )),
                )
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {display(o)} · {o.telephone || o.email || o.id}
                  </option>
                ))}
            </Select>
            <Select
              label="Patient"
              value={pet}
              onChange={(e) => setPet(e.target.value)}
            >
              <option value="">Owner only</option>
              {pets
                .filter(
                  (p) =>
                    !p.archived &&
                    links.some(
                      (l) => l.owner_id === selectedOwner && l.pet_id === p.id,
                    ),
                )
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </Select>
            <Select label="Send via" name="via">
              {options(channels)}
            </Select>
            <p>
              In-app delivery is reserved for Phase 2. External replies require
              preferred channel consent.
            </p>
            <Button disabled={!write || action.isPending}>
              Start conversation
            </Button>
          </form>
        ) : !t ? (
          <p className={panel}>
            Select a conversation to see messages and activity.
          </p>
        ) : (
          <>
            <section className={panel} aria-label="Thread">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">
                  {contact ? display(contact) : 'Unmatched sender'} ·{' '}
                  {t.channel}
                </h2>
                {!!seen.length && (
                  <Button
                    variant="outline"
                    disabled={!write || action.isPending}
                    onClick={() => change('read', { seen })}
                  >
                    Mark read
                  </Button>
                )}
              </div>
              <ol
                aria-label="Message history"
                tabIndex={0}
                className="max-h-[48vh] space-y-3 overflow-auto p-1"
              >
                {messages
                  .filter((m) => m.conversation_id === t.id)
                  .map((m) => {
                    const path = files.find((f) => f.message_id === m.id)?.path
                    const Icon =
                      m.delivery === 'FAILED'
                        ? AlertCircle
                        : m.delivery === 'SENT' || m.delivery === 'DELIVERED'
                          ? CheckCheck
                          : Clock
                    return (
                      <li
                        key={m.id}
                        className={
                          m.kind === 'ACTIVITY'
                            ? 'text-xs text-muted-foreground'
                            : m.kind === 'NOTE'
                              ? 'rounded-lg border border-dashed p-3'
                              : 'rounded-lg bg-muted p-3 ' +
                                (m.kind === 'OUTBOUND'
                                  ? 'ml-6 border-l-4 border-primary'
                                  : 'mr-6')
                        }
                      >
                        <strong>
                          {m.kind === 'NOTE' ? 'Internal note · ' : ''}
                          {m.actor
                            ? (people.get(m.actor) ?? 'Staff')
                            : 'Incoming'}
                        </strong>{' '}
                        · <time>{stamp(m.created_at)}</time>
                        <p className="whitespace-pre-wrap">{m.body}</p>
                        {path && <Attachment path={path} />}
                        {m.delivery && (
                          <span className="flex items-center gap-1 text-xs">
                            <Icon size={14} aria-hidden />
                            {m.delivery}
                          </span>
                        )}
                        {m.delivery === 'FAILED' && (
                          <Button
                            disabled={!write || action.isPending}
                            variant="outline"
                            onClick={() => change('retry', { message: m.id })}
                          >
                            Retry
                          </Button>
                        )}
                      </li>
                    )
                  })}
              </ol>
              {write && t.status !== 'ARCHIVED' ? (
                <Composer
                  key={t.id + t.status}
                  tenant={tenant}
                  channel={t.channel}
                  reply={
                    !!contact &&
                    t.channel !== 'IN_APP' &&
                    t.status !== 'RESOLVED'
                  }
                  submit={(operation, data) =>
                    action.mutateAsync({
                      operation,
                      payload: { thread: t.id, ...data },
                    })
                  }
                />
              ) : (
                <p>Read-only conversation</p>
              )}
            </section>
            <aside
              className={panel + ' md:col-start-2 xl:col-start-auto'}
              aria-label="Conversation details"
            >
              <h2 className="font-semibold">Details</h2>
              {contact ? (
                <>
                  <Link
                    className="block underline"
                    to={'/clinic/owners/' + contact.id}
                  >
                    {display(contact)}
                  </Link>
                  <p>
                    {t.channel === 'EMAIL' ? contact.email : contact.telephone}
                  </p>
                  {patient && (
                    <Link
                      className="block underline"
                      to={'/clinic/pets/' + patient.id}
                    >
                      {patient.name} · {patient.species}
                    </Link>
                  )}
                  {clinic.staff_role === 'CLINIC_ADMIN' && (
                    <Link
                      className="block underline"
                      to={'/clinic/notifications?owner=' + contact.id}
                    >
                      Consent and notifications
                    </Link>
                  )}
                </>
              ) : (
                <p>
                  Review sender · {t.unmatched_sender}. Identity unverified.
                  Replies blocked.
                </p>
              )}
              <Select
                label="Assigned to"
                disabled={!write || action.isPending}
                value={t.assigned_to ?? ''}
                onChange={(e) =>
                  change(
                    'assign',
                    e.target.value ? { staff: e.target.value } : {},
                  )
                }
              >
                <option value="">Unassigned</option>
                {agents}
              </Select>
              <Select
                label="Conversation status"
                disabled={!write || action.isPending}
                value={t.status}
                onChange={(e) => change('status', { status: e.target.value })}
              >
                {options(states)}
              </Select>
              <Button
                variant="outline"
                disabled={!write || action.isPending}
                onClick={() =>
                  change('status', {
                    status: t.status === 'ARCHIVED' ? 'OPEN' : 'ARCHIVED',
                  })
                }
              >
                {t.status === 'ARCHIVED' ? 'Reopen' : 'Archive'}
              </Button>
            </aside>
          </>
        )}
      </div>
    </section>
  )
}
