import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { directoryRows, staffRoles, type StaffRow } from '@vetpulse/validation'
import { Button } from '@vetpulse/ui/components/button'
import {
  Badge,
  Input,
  Select,
  DataTable,
  Pagination,
} from '@vetpulse/ui/components/elements'
import { Dialog, ConfirmDialog } from '@vetpulse/ui/components/overlays'
import { getSupabase, isDemo } from '../supabase'
import { useAuth } from '../auth/context'
import { labels, useStaffAction } from './actions'
import { Editor } from './form'

const name = (m: StaffRow) => [m.first, m.last].join(' ').trim()
const joined = (m: StaffRow) =>
  m.joined ? new Date(m.joined).toLocaleDateString() : 'Not joined'
function Details({ m, tenant }: { m: StaffRow; tenant: string }) {
  const [open, setOpen] = useState(false)
  const photo = useQuery({
    queryKey: ['staff-photo', tenant, m.id],
    gcTime: 0,
    enabled: open,
    retry: false,
    queryFn: async () => {
      const { data } = await getSupabase()
        .rpc('staff_photo', { tenant, staff_id: m.id })
        .throwOnError()
      return data
    },
  })
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title={name(m)}
      description={labels[m.role]}
      trigger={<Button variant="outline">View details</Button>}
    >
      {photo.data && (
        <img
          src={photo.data}
          className="mb-4 size-20 rounded-full object-cover"
          alt={name(m)}
        />
      )}
      <dl className="grid gap-3 break-words">
        {Object.entries({
          Email: m.email,
          Telephone: m.telephone,
          Specialization: m.specialization,
          Registration: m.registration,
          Membership: m.status,
          Invitation: m.invitation,
          Joined: joined(m),
        }).map(([k, v]) => (
          <div key={k}>
            <dt className="text-sm text-muted-foreground">{k}</dt>
            <dd>{v || '—'}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  )
}
const matrix = [
  {
    role: 'Hospital Admin',
    workspace: 'Dashboard',
    admin: 'Staff and subscription management',
  },
  { role: 'Veterinarian', workspace: 'Dashboard', admin: 'No' },
  { role: 'Receptionist', workspace: 'Appointments', admin: 'No' },
]
export default function Directory({
  tenant,
  readOnly,
}: {
  tenant: string
  readOnly: boolean
}) {
  const { id } = useAuth()
  const [params] = useSearchParams()
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('name')
  const [page, setPage] = useState(1)
  const [message, notify] = useState('')
  const action = useStaffAction()
  const query = useQuery({
    queryKey: ['staff', id, tenant],
    gcTime: 0,
    refetchInterval: 30000,
    retry: false,
    queryFn: async ({ signal }) => {
      const { data } = await getSupabase()
        .rpc('staff_directory', { tenant })
        .abortSignal(signal)
        .throwOnError()
      return directoryRows.parse(data)
    },
  })
  const filtered = (query.data ?? []).filter(
    (m) =>
      (!role || role === m.role) &&
      (!status || status === m.status) &&
      [name(m), m.email, m.telephone, m.registration, m.specialization]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  filtered.sort((a, b) =>
    sort === 'joined'
      ? (b.joined ?? '').localeCompare(a.joined ?? '')
      : sort === 'role'
        ? a.role.localeCompare(b.role)
        : name(a).localeCompare(name(b)) * (sort === 'reverse' ? -1 : 1),
  )
  const pages = Math.ceil(filtered.length / 10)
  const current = Math.min(page, pages)
  const disabled = readOnly || action.isPending
  function control(
    m: StaffRow,
    operation: 'resend' | 'activate' | 'deactivate' | 'cancel',
    label: string,
  ) {
    return (
      <ConfirmDialog
        title={label + '?'}
        description={label + ' for ' + name(m) + ' at this hospital.'}
        trigger={
          <Button variant="outline" disabled={disabled}>
            {label}
          </Button>
        }
        onConfirm={() => {
          notify('')
          action.mutate(
            { tenant, operation, fields: { id: m.id } },
            {
              onSuccess: () =>
                notify(
                  operation === 'resend'
                    ? 'Invitation sent.'
                    : 'Staff directory updated.',
                ),
            },
          )
        }}
      />
    )
  }
  return (
    <div className="grid min-w-0 grid-cols-1 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">Staff Management</h1>
        <Editor
          tenant={tenant}
          disabled={disabled}
          initial={params.has('invite')}
          notify={notify}
        />
      </div>
      {readOnly && (
        <p>Staff changes are unavailable during read-only access.</p>
      )}
      {isDemo && (
        <p>
          Use fictional details only. You can add and edit sample staff here.
          The signed-in demo administrator is fixed.
        </p>
      )}
      <div role="status">{message}</div>
      {action.error && <p role="alert">{action.error.message}</p>}
      <div
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        onChange={() => setPage(1)}
      >
        <Input
          type="search"
          label="Search staff"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          label="Role filter"
          value={role}
          onChange={(e) => setRole(e.target.value)}
        >
          <option value="">All roles</option>
          {staffRoles.map((r) => (
            <option value={r} key={r}>
              {labels[r]}
            </option>
          ))}
        </Select>
        <Select
          label="Membership status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">All statuses</option>
          {['Active', 'Inactive', 'Pending'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
        <Select
          label="Sort by"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          <option value="name">Name A–Z</option>
          <option value="reverse">Name Z–A</option>
          <option value="joined">Newest joined</option>
          <option value="role">Role</option>
        </Select>
      </div>
      {query.isError ? (
        <p role="alert">
          Could not load staff.{' '}
          <Button onClick={() => void query.refetch()}>Retry</Button>
        </p>
      ) : query.isPending ? (
        <p role="status">Loading staff…</p>
      ) : !filtered.length ? (
        <p>No matching staff or invitations.</p>
      ) : (
        <>
          <DataTable
            caption="Hospital staff"
            rows={filtered.slice((current - 1) * 10, current * 10)}
            rowKey={(m) => m.id}
            columns={{
              Staff: (m) => (
                <div className="min-w-36 [overflow-wrap:anywhere]">
                  <strong>{name(m)}</strong>
                  <p>{m.email}</p>
                </div>
              ),
              Role: (m) => labels[m.role],
              Status: (m) => <Badge>{m.status}</Badge>,
              Joined: joined,
              Actions: (m) => (
                <div className="flex min-w-36 flex-wrap gap-2">
                  <Details m={m} tenant={tenant} />
                  {isDemo && m.id === id ? (
                    <span className="self-center text-sm">Your account</span>
                  ) : m.status === 'Pending' ? (
                    <>
                      {control(m, 'resend', 'Resend invitation')}
                      {control(m, 'cancel', 'Cancel invitation')}
                    </>
                  ) : (
                    <>
                      <Editor
                        member={m}
                        tenant={tenant}
                        disabled={disabled}
                        notify={notify}
                      />
                      {m.status === 'Active'
                        ? control(m, 'deactivate', 'Deactivate')
                        : control(m, 'activate', 'Activate')}
                    </>
                  )}
                </div>
              ),
            }}
          />
          {pages > 1 && (
            <Pagination page={current} total={pages} onChange={setPage} />
          )}
        </>
      )}
      <h2 className="text-xl">Role permissions</h2>
      <DataTable
        caption="Hospital role permissions"
        rows={matrix}
        rowKey={(r) => r.role}
        columns={{
          Role: (r) => r.role,
          Workspace: (r) => r.workspace,
          'Pets and owners': (r) =>
            r.role === 'Hospital Admin' ? 'Manage' : 'Read only',
          Inbox: () => 'Manage',
          Administration: (r) => r.admin,
        }}
      />
    </div>
  )
}
