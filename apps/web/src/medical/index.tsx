import { VaccinationWarnings } from '../vaccinations'
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import {
  Badge,
  Card,
  Input,
  Pagination,
  Select,
} from '@vetpulse/ui/components/elements'
import { Button } from '@vetpulse/ui/components/button'
import type { Access } from '../auth/permissions'
import { useAuth } from '../auth/context'
import { getSupabase } from '../supabase'
import { useDirectory, useRecord } from '../patients/data'
import { Editor } from './editor'
import {
  base,
  downloadFile,
  link,
  title,
  useRecords,
  useSnapshot,
  useVersions,
  type MedicalRecord,
} from './data'
import { vitalFields } from '@vetpulse/validation'
import { workflow } from '../calendar/model'

function PatientHeader({
  tenant,
  patient,
}: {
  tenant: string
  patient: string
}) {
  const query = useRecord(tenant, 'pet', patient)
  const pet = query.data
  if (!pet || !('species' in pet))
    return (
      <p role={query.isError ? 'alert' : 'status'}>
        {query.isError ? 'Patient unavailable.' : 'Loading patient…'}
      </p>
    )
  return (
    <Card className="grid gap-2">
      <Link to={'/clinic/pets/' + pet.id} className={link}>
        {pet.name} · {pet.species}
      </Link>
      <p className="rounded-lg bg-muted p-3 font-bold">
        Known allergies · {pet.allergies?.trim() || 'None documented'}
      </p>
      <VaccinationWarnings tenant={tenant} patient={patient} />
    </Card>
  )
}
function AppointmentStatus({
  tenant,
  id,
  write,
}: {
  tenant: string
  id: string
  write: boolean
}) {
  const cache = useQueryClient()
  const [status, setStatus] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const query = useQuery({
    queryKey: ['consultation-appointment', tenant, id],
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const { data } = await getSupabase()
        .from('appointments')
        .select('*')
        .eq('clinic_id', tenant)
        .eq('id', id)
        .single()
        .throwOnError()
      return data
    },
  })
  const a = query.data
  if (!a)
    return (
      <p role={query.isError ? 'alert' : 'status'}>
        {query.isError ? 'Appointment unavailable.' : 'Loading appointment…'}
      </p>
    )
  const next = workflow[a.status] ?? []
  return (
    <Card className="grid gap-3">
      <p>Linked appointment · {title(a.status.toLowerCase())}</p>
      {write && next.length > 0 && (
        <form
          className="grid gap-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            setError('')
            try {
              await getSupabase()
                .rpc('change_appointment_status', {
                  tenant,
                  booking: id,
                  version_at: a.updated_at,
                  next_status: status,
                  reason,
                })
                .throwOnError()
              setStatus('')
              await cache.invalidateQueries()
            } catch {
              setError(
                'Could not update appointment status. Check your assignment and reload.',
              )
            } finally {
              setBusy(false)
            }
          }}
        >
          <Select
            label="Next appointment status"
            required
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">Select status</option>
            {next.map((s) => (
              <option key={s} value={s}>
                {title(s.toLowerCase())}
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
          <Button disabled={busy}>Update appointment status</Button>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
    </Card>
  )
}
function RecordView({
  record,
  write,
}: {
  record: MedicalRecord
  write: boolean
}) {
  const { id } = useAuth()
  const [selected, select] = useState('')
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState('')
  const versions = useVersions(record.clinic_id, record.id)
  const version =
    versions.data?.find((v) => v.id === selected) ?? versions.data?.[0]
  const snapshot = useSnapshot(record.clinic_id, version?.id)
  const cache = useQueryClient()
  if (versions.isError || snapshot.isError)
    return <p role="alert">Unable to load clinical history.</p>
  if (!version || !snapshot.data)
    return <p role="status">Loading consultation…</p>
  const content = snapshot.data
  const soap = version.soap as Record<string, string>
  const canEdit =
    write && record.author === id && version.revision === record.revision
  return (
    <div className="grid gap-4">
      <Link to={base} className={link}>
        Back to medical records
      </Link>
      <h1 className="text-3xl">Consultation</h1>
      <PatientHeader tenant={record.clinic_id} patient={record.pet_id} />
      <Badge>{record.status}</Badge>
      <p className="text-sm">
        Created {new Date(record.created_at).toLocaleString()} · Modified{' '}
        {new Date(record.updated_at).toLocaleString()}
        {record.finalized_at
          ? ' · Finalized ' + new Date(record.finalized_at).toLocaleString()
          : ''}
      </p>
      {record.appointment_id && (
        <AppointmentStatus
          tenant={record.clinic_id}
          id={record.appointment_id}
          write={write}
        />
      )}
      {notice && <p role="status">{notice}</p>}
      {!editing && (
        <Select
          label="Record version"
          value={version.id}
          onChange={(e) => select(e.target.value)}
        >
          {versions.data?.map((v) => (
            <option key={v.id} value={v.id}>
              {v.revision} · {v.status} ·{' '}
              {new Date(v.created_at).toLocaleString()}
            </option>
          ))}
        </Select>
      )}
      {editing ? (
        <Editor
          key={version.id}
          tenant={record.clinic_id}
          patient={record.pet_id}
          record={record}
          snapshot={content}
          initial={{ soap, follow_up: version.follow_up ?? '' }}
          done={async () => {
            setEditing(false)
            select('')
            setNotice('Consultation saved.')
            await cache.invalidateQueries()
          }}
        />
      ) : (
        <>
          {canEdit && (
            <Button onClick={() => setEditing(true)}>
              {record.status === 'DRAFT' ? 'Edit draft' : 'Amend record'}
            </Button>
          )}
          <p className="text-sm [overflow-wrap:anywhere]">
            Author ID · {version.author}
          </p>
          {version.amendment_reason && (
            <p>Amendment reason · {version.amendment_reason}</p>
          )}
          <dl className="grid gap-3 sm:grid-cols-2">
            {Object.entries({
              ...soap,
              ...Object.fromEntries(
                content.diagnoses.map((d) => [
                  d.kind + '_diagnosis',
                  d.description,
                ]),
              ),
              follow_up: version.follow_up,
            })
              .filter(([, value]) => !!value)
              .map(([key, value]) => (
                <div key={key}>
                  <dt className="font-bold">{title(key)}</dt>
                  <dd className="whitespace-pre-wrap">{value}</dd>
                </div>
              ))}
            {Object.entries(vitalFields).map(([key, label]) => (
              <div key={key}>
                <dt className="font-bold">{label}</dt>
                <dd>
                  {content.vitals?.[key as keyof typeof vitalFields] ?? '—'}
                </dd>
              </div>
            ))}
          </dl>
          <h2 className="text-xl">Prescriptions</h2>
          {!content.prescriptions.length && <p>No prescriptions recorded.</p>}
          {content.prescriptions.map((p) => (
            <Card key={p.id}>
              <strong>
                {p.medication} · {p.dosage} {p.unit}
              </strong>
              <p>
                {p.route} · {p.frequency} · {p.duration}
              </p>
              <p>{p.instructions}</p>
              <p className="text-sm">Prescriber ID · {p.prescriber}</p>
            </Card>
          ))}
          <h2 className="text-xl">Attachments</h2>
          <AttachmentList files={content.attachments} />
        </>
      )}
    </div>
  )
}
export function AttachmentList({
  files,
}: {
  files: { id: string; path: string; filename: string; category: string }[]
}) {
  const [error, setError] = useState(false)
  return (
    <div className="grid gap-2">
      {!files.length && <p>No attachments.</p>}
      {files.map((f) => (
        <Button
          key={f.id}
          variant="outline"
          onClick={() => {
            setError(false)
            void downloadFile(f.path, f.filename).catch(() => setError(true))
          }}
        >
          {f.category} · {f.filename}
        </Button>
      ))}
      {error && <p role="alert">Could not download attachment.</p>}
    </div>
  )
}
function NewRecord({
  clinic,
  write,
  records,
}: {
  clinic: Access
  write: boolean
  records: MedicalRecord[]
}) {
  const [params] = useSearchParams()
  const appointment = params.get('appointment') ?? undefined
  const existing =
    appointment && records.find((r) => r.appointment_id === appointment)
  const [patient, setPatient] = useState(params.get('patient') ?? '')
  const directory = useDirectory(clinic.clinic_id)
  const navigate = useNavigate()
  const { id } = useAuth()
  const cache = useQueryClient()
  const visit = useQuery({
    queryKey: ['new-consultation', clinic.clinic_id, appointment],
    enabled: !!appointment,
    retry: false,
    gcTime: 0,
    queryFn: async () => {
      const { data } = await getSupabase()
        .from('appointments')
        .select('*')
        .eq('clinic_id', clinic.clinic_id)
        .eq('id', appointment!)
        .single()
        .throwOnError()
      return data
    },
  })
  if (existing)
    return (
      <p>
        Consultation already exists.{' '}
        <Link to={base + '/' + existing.id} className={link}>
          Open consultation
        </Link>
      </p>
    )
  if (!write)
    return <p>Clinical authoring is unavailable during read-only access.</p>
  if (
    appointment &&
    (!visit.data ||
      visit.data.vet_id !== id ||
      !['CHECKED_IN', 'IN_PROGRESS', 'COMPLETED'].includes(visit.data.status))
  )
    return (
      <p>
        {visit.isPending
          ? 'Loading appointment…'
          : 'Consultations require an assigned appointment that has been checked in.'}
      </p>
    )
  const selected = visit.data?.pet_id ?? patient
  return (
    <div className="grid min-w-0 gap-4">
      <h1 className="text-3xl">New consultation</h1>
      {visit.data ? (
        <Card>
          Assigned veterinarian · {clinic.display_name}
          <p>Appointment · {appointment}</p>
        </Card>
      ) : (
        <>
          {directory.isError && <p role="alert">Unable to load patients.</p>}
          <Select
            label="Patient"
            value={patient}
            onChange={(e) => {
              if (
                !patient ||
                window.confirm(
                  'Switch patient? Unsaved changes will be discarded.',
                )
              )
                setPatient(e.target.value)
            }}
          >
            <option value="">Select patient</option>
            {directory.data?.pets
              .filter((p) => !p.archived)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.species}
                </option>
              ))}
          </Select>
        </>
      )}
      {selected && (
        <>
          <PatientHeader tenant={clinic.clinic_id} patient={selected} />
          <Editor
            key={selected}
            tenant={clinic.clinic_id}
            patient={selected}
            appointment={appointment}
            done={async (id) => {
              await cache.invalidateQueries()
              navigate(base + '/' + id, { replace: true })
            }}
          />
        </>
      )}
    </div>
  )
}
export default function Medical({ clinic }: { clinic: Access }) {
  const { recordId } = useParams()
  const query = useRecords(clinic.clinic_id)
  const directory = useDirectory(clinic.clinic_id)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('recent')
  const [page, setPage] = useState(1)
  const write = ['trial', 'subscription'].includes(clinic.entitlement)
  if (query.isError)
    return (
      <p role="alert">
        Unable to load medical records.{' '}
        <Button onClick={() => void query.refetch()}>Retry</Button>
      </p>
    )
  if (!query.data) return <p role="status">Loading records…</p>
  if (recordId === 'new')
    return <NewRecord clinic={clinic} records={query.data} write={write} />
  if (recordId) {
    const record = query.data.find((r) => r.id === recordId)
    return record ? (
      <RecordView key={record.id} record={record} write={write} />
    ) : (
      <p role="alert">Record unavailable.</p>
    )
  }
  const name = (patient: string) =>
    directory.data?.pets.find((p) => p.id === patient)?.name ?? patient
  const rows = query.data.filter(
    (r) =>
      (!status || r.status === status) &&
      [r.id, name(r.pet_id), r.appointment_id]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  if (sort === 'old') rows.reverse()
  const count = Math.ceil(rows.length / 10)
  const current = Math.min(page, count || 1)
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">Medical Records</h1>
        {write && (
          <Link className={link} to={base + '/new'}>
            New consultation
          </Link>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-3" onChange={() => setPage(1)}>
        <Input
          label="Search patient or record ID"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          label="Record status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">All statuses</option>
          {['DRAFT', 'FINALIZED', 'AMENDED'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
        <Select
          label="Sort by"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          <option value="recent">Newest first</option>
          <option value="old">Oldest first</option>
        </Select>
      </div>
      {!rows.length && <p>No matching medical records.</p>}
      {rows.slice((current - 1) * 10, current * 10).map((r) => (
        <Card key={r.id} className="grid gap-2">
          <Link className={link} to={base + '/' + r.id}>
            {name(r.pet_id)}
          </Link>
          <p>
            {new Date(r.created_at).toLocaleString()} · {r.status}
          </p>
        </Card>
      ))}
      {count > 1 && (
        <Pagination page={current} total={count} onChange={setPage} />
      )}
    </div>
  )
}
