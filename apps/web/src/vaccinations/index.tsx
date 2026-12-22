import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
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
import { useDirectory, display, type Directory } from '../patients/data'
import {
  base,
  documents,
  link,
  useVaccines,
  type Administration,
  type Vaccines,
} from './data'
import { Catalogue } from './catalog'
import { Compliance } from './compliance'
import { RecordForm } from './record'
import { Certificate } from './certificate'
function ScheduleForm({
  tenant,
  data,
  directory,
}: {
  tenant: string
  data: Vaccines
  directory: Directory
}) {
  const cache = useQueryClient()
  const [notice, setNotice] = useState('')
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<{ patient: string; vaccine: string; due: string }>()
  return (
    <details className="rounded-xl border border-line p-4">
      <summary className="cursor-pointer font-bold">
        Schedule a vaccination
      </summary>
      <form
        className="mt-3 grid gap-3 sm:grid-cols-2"
        onSubmit={handleSubmit(async (fields) => {
          setNotice('')
          const { error } = await getSupabase().rpc('vaccine_schedule_save', {
            tenant,
            operation: 'SCHEDULED',
            ...fields,
          })
          setNotice(
            error
              ? 'Unable to schedule. Check species match and vaccine approval.'
              : 'Vaccination scheduled.',
          )
          if (!error) await cache.invalidateQueries()
        })}
      >
        <Select required label="Schedule patient" {...register('patient')}>
          <option value="">Select patient</option>
          {directory.pets
            .filter((p) => !p.archived)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {display(p)} · {p.species}
              </option>
            ))}
        </Select>
        <Select required label="Schedule vaccine" {...register('vaccine')}>
          <option value="">Select approved vaccine</option>
          {data.catalog
            .filter((v) => v.active && v.approved_by)
            .map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} · {v.species}
              </option>
            ))}
        </Select>
        <Input label="Due date" type="date" required {...register('due')} />
        <Button disabled={isSubmitting}>Save schedule</Button>
      </form>
      {notice && <p role="status">{notice}</p>}
    </details>
  )
}
function RecordDetail({
  tenant,
  data,
  directory,
  record,
  write,
}: {
  tenant: string
  data: Vaccines
  directory: Directory
  record: Administration
  write: boolean
}) {
  const [revision, setRevision] = useState(record.revision)
  const [amend, setAmend] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const current = saved ? record.revision : revision
  const versions = data.versions.filter((v) => v.record_id === record.id)
  const version = versions.find((v) => v.revision === current)
  if (!version) return <p role="alert">Version unavailable.</p>
  return (
    <div className="grid gap-4">
      <Link className={link} to={base}>
        Back to vaccinations
      </Link>
      {saved && <p role="status">Amendment saved.</p>}
      {amend ? (
        <RecordForm
          tenant={tenant}
          data={data}
          directory={directory}
          record={record}
          version={version}
          finish={() => {
            setAmend(false)
            setSaved(true)
          }}
        />
      ) : (
        <>
          <h1 className="text-3xl">{version.vaccine_name}</h1>
          <Link className={link} to={'/clinic/pets/' + record.pet_id}>
            {directory.pets.find((p) => p.id === record.pet_id)?.name ??
              'Patient'}
          </Link>
          <p>Record ID · {record.id}</p>
          <Select
            label="Record version"
            value={current}
            onChange={(e) => {
              setSaved(false)
              setRevision(Number(e.target.value))
            }}
          >
            {versions.map((v) => (
              <option key={v.id} value={v.revision}>
                {v.revision} · {new Date(v.created_at).toLocaleString()}
              </option>
            ))}
          </Select>
          <dl className="grid gap-3 sm:grid-cols-2">
            {Object.entries({
              'Administered date': version.administered,
              Dose: version.dose,
              Batch: version.batch,
              Expiry: version.expiry,
              Route: version.route,
              Site: version.site,
              'Responsible veterinarian ID': record.vet_id,
              Appointment: record.appointment_id,
              'Administration source': version.external ? 'External' : 'Clinic',
              'Calculated due date': version.calculated_due,
              'Next due': version.next_due,
              'Override reason': version.override_reason,
              'Adverse reactions': version.reactions,
              Notes: version.notes,
              'Amendment reason': version.amendment_reason,
            }).map(([label, value]) => (
              <div key={label}>
                <dt className="font-bold">{label}</dt>
                <dd>{value || '—'}</dd>
              </div>
            ))}
          </dl>
          {version.document_path && (
            <Button
              variant="outline"
              onClick={async () => {
                setError('')
                const { data, error } = await documents().download(
                  version.document_path!,
                )
                if (error) {
                  setError('Unable to download supporting document.')
                  return
                }
                const url = URL.createObjectURL(data)
                const a = document.createElement('a')
                a.href = url
                a.download =
                  'vaccination-document.' +
                  (data.type === 'application/pdf'
                    ? 'pdf'
                    : data.type === 'image/png'
                      ? 'png'
                      : 'jpg')
                a.click()
                setTimeout(() => URL.revokeObjectURL(url), 30000)
              }}
            >
              Download supporting document
            </Button>
          )}
          {error && <p role="alert">{error}</p>}
          {write && current === record.revision && (
            <Button onClick={() => setAmend(true)}>Amend record</Button>
          )}
        </>
      )}
    </div>
  )
}
function Listing({
  tenant,
  data,
  directory,
  vet,
  write,
  patient,
}: {
  tenant: string
  data: Vaccines
  directory: Directory
  vet: boolean
  write: boolean
  patient?: string
}) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('soon')
  const [page, setPage] = useState(1)
  const [notice, setNotice] = useState('')
  const cache = useQueryClient()
  const labels = (pet: string, vaccine: string) => ({
    pet: directory.pets.find((p) => p.id === pet)?.name ?? 'Patient',
    vaccine: data.catalog.find((v) => v.id === vaccine)?.name ?? 'Vaccine',
  })
  const rows = [
    ...data.schedules.map((s) => ({
      ...labels(s.pet_id, s.vaccine_id),
      id: s.id,
      patient: s.pet_id,
      date: s.due_on,
      status: s.status,
      record: false,
      action: ['SCHEDULED', 'UPCOMING', 'DUE', 'OVERDUE'].includes(s.status),
    })),
    ...data.records.flatMap((r) => {
      const v = data.versions.find(
        (v) => v.record_id === r.id && v.revision === r.revision,
      )
      return v
        ? [
            {
              ...labels(r.pet_id, r.vaccine_id),
              vaccine: v.vaccine_name,
              id: r.id,
              patient: r.pet_id,
              date: v.administered,
              status: 'COMPLETED',
              record: true,
              action: false,
            },
          ]
        : []
    }),
  ]
    .filter(
      (r) =>
        (!patient || patient === r.patient) &&
        (!status || status === r.status) &&
        [r.pet, r.vaccine, r.id]
          .join(' ')
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) =>
      sort === 'soon'
        ? a.date.localeCompare(b.date)
        : b.date.localeCompare(a.date),
    )
  const total = Math.ceil(rows.length / 10)
  const current = Math.min(page, total || 1)
  async function close(task: string, operation: string) {
    if (
      !window.confirm(
        operation === 'CANCELLED'
          ? 'Cancel this schedule?'
          : 'Mark this schedule as not applicable?',
      )
    )
      return
    const { error } = await getSupabase().rpc('vaccine_schedule_save', {
      tenant,
      task,
      operation,
      patient: '00000000-0000-0000-0000-000000000000',
      vaccine: '00000000-0000-0000-0000-000000000000',
      due: '2000-01-01',
    })
    setNotice(error ? 'Unable to update schedule.' : 'Schedule updated.')
    if (!error) await cache.invalidateQueries()
  }
  return (
    <div className="grid gap-4">
      {notice && <p role="status">{notice}</p>}
      <div className="grid gap-3 sm:grid-cols-3" onChange={() => setPage(1)}>
        <Input
          label="Search vaccinations"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          label="Vaccination status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">All statuses</option>
          {[
            'SCHEDULED',
            'UPCOMING',
            'DUE',
            'OVERDUE',
            'COMPLETED',
            'CANCELLED',
            'NOT_APPLICABLE',
          ].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </Select>
        <Select
          label="Sort by date"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          <option value="soon">Earliest first</option>
          <option value="recent">Latest first</option>
        </Select>
      </div>
      {!rows.length && <p>No matching vaccinations.</p>}
      {rows.slice((current - 1) * 10, current * 10).map((r) => (
        <Card key={r.id} className="grid gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <strong>
              {r.pet} · {r.vaccine}
            </strong>
            <Badge>{r.status.replaceAll('_', ' ')}</Badge>
          </div>
          <p>
            {r.record ? 'Administered' : 'Due'} · {r.date}
          </p>
          {r.record && (
            <Link className={link} to={base + '/' + r.id}>
              View vaccination record
            </Link>
          )}
          {r.action && (
            <Link
              className={link}
              to={'/clinic/appointments?book=1&patient=' + r.patient}
            >
              Arrange appointment
            </Link>
          )}
          {r.action && vet && write && (
            <div className="flex flex-wrap gap-2">
              <Link className={link} to={base + '/new?schedule=' + r.id}>
                Record scheduled dose
              </Link>
              <Button
                variant="outline"
                onClick={() => void close(r.id, 'CANCELLED')}
              >
                Cancel schedule
              </Button>
              <Button
                variant="outline"
                onClick={() => void close(r.id, 'NOT_APPLICABLE')}
              >
                Mark not applicable
              </Button>
            </div>
          )}
        </Card>
      ))}
      {total > 1 && (
        <Pagination page={current} total={total} onChange={setPage} />
      )}
    </div>
  )
}
export function VaccinationWarnings({
  tenant,
  patient,
}: {
  tenant: string
  patient: string
}) {
  const q = useVaccines(tenant)
  const warnings = q.data?.schedules.filter(
    (s) => s.pet_id === patient && ['DUE', 'OVERDUE'].includes(s.status),
  )
  if (q.isError) return <p>Vaccination status unavailable.</p>
  if (!warnings?.length) return null
  return (
    <div className="rounded-xl border border-line bg-muted p-3">
      <strong>Vaccinations due</strong>
      <ul>
        {warnings.map((s) => (
          <li key={s.id}>
            {q.data?.catalog.find((v) => v.id === s.vaccine_id)?.name} ·{' '}
            {s.status} · {s.due_on}
          </li>
        ))}
      </ul>
    </div>
  )
}
export function PatientVaccinations({
  tenant,
  patient,
}: {
  tenant: string
  patient: string
}) {
  const { clinic } = useAuth()
  const vet = clinic?.staff_role === 'VET'
  const write = vet && ['trial', 'subscription'].includes(clinic.entitlement)
  const q = useVaccines(tenant, vet)
  const directory = useDirectory(tenant)
  if (q.isError || directory.isError)
    return <p role="alert">Vaccination history unavailable.</p>
  if (!q.data || !directory.data)
    return <p role="status">Loading vaccinations…</p>
  return (
    <div className="grid gap-4">
      {write && (
        <>
          <Link className={link} to={base + '/new?patient=' + patient}>
            Record vaccination
          </Link>
          <Certificate tenant={tenant} patient={patient} />
        </>
      )}
      <Listing
        tenant={tenant}
        data={q.data}
        directory={directory.data}
        vet={vet}
        write={write}
        patient={patient}
      />
    </div>
  )
}
export default function Vaccinations({
  clinic,
  settings = false,
}: {
  clinic: Access
  settings?: boolean
}) {
  const { id } = useAuth()
  const { recordId } = useParams()
  const [params] = useSearchParams()
  const tenant = clinic.clinic_id
  const vet = clinic.staff_role === 'VET'
  const admin = clinic.staff_role === 'CLINIC_ADMIN'
  const write = ['trial', 'subscription'].includes(clinic.entitlement)
  const q = useVaccines(tenant, vet)
  const directory = useDirectory(tenant)
  const appointment = params.get('appointment') ?? undefined
  const visit = useQuery({
    queryKey: ['vaccination-appointment', id, tenant, appointment],
    enabled: !!appointment && vet && recordId === 'new',
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const { data } = await getSupabase()
        .from('appointments')
        .select('id,vet_id,pet_id,status')
        .eq('clinic_id', tenant)
        .eq('id', appointment!)
        .single()
        .throwOnError()
      return data
    },
  })
  if (settings)
    return vet || admin ? (
      <Catalogue tenant={tenant} write={write} vet={vet} />
    ) : (
      <p role="alert">Catalogue settings are unavailable for this role.</p>
    )
  if (recordId === 'compliance')
    return vet || admin ? (
      <Compliance tenant={tenant} />
    ) : (
      <p role="alert">Compliance is unavailable for this role.</p>
    )
  if (q.isError || directory.isError)
    return (
      <p role="alert">
        Unable to load vaccinations.{' '}
        <Button
          onClick={() => {
            void q.refetch()
            void directory.refetch()
          }}
        >
          Retry
        </Button>
      </p>
    )
  if (!q.data || !directory.data)
    return <p role="status">Loading vaccinations…</p>
  if (recordId === 'new') {
    if (!vet || !write)
      return (
        <p role="alert">
          Vaccination recording requires an authorized veterinarian and active
          access.
        </p>
      )
    if (
      appointment &&
      (visit.isError ||
        (visit.data &&
          (visit.data.vet_id !== id ||
            !['CHECKED_IN', 'IN_PROGRESS', 'COMPLETED'].includes(
              visit.data.status,
            ))))
    )
      return (
        <p role="alert">Appointment must be assigned to you and checked in.</p>
      )
    if (appointment && !visit.data)
      return <p role="status">Loading appointment…</p>
    return (
      <RecordForm
        tenant={tenant}
        data={q.data}
        directory={directory.data}
        patient={visit.data?.pet_id ?? params.get('patient') ?? undefined}
        appointment={appointment}
        schedule={params.get('schedule') ?? undefined}
      />
    )
  }
  if (recordId) {
    const record = q.data.records.find((r) => r.id === recordId)
    return record ? (
      <RecordDetail
        key={record.id}
        tenant={tenant}
        data={q.data}
        directory={directory.data}
        record={record}
        write={vet && write && record.vet_id === id}
      />
    ) : (
      <p role="alert">Vaccination record unavailable.</p>
    )
  }
  return (
    <div className="grid gap-4">
      <h1 className="text-3xl">Vaccinations</h1>
      <div className="flex flex-wrap gap-4">
        {vet && write && (
          <Link className={link} to={base + '/new'}>
            Record vaccination
          </Link>
        )}
        {(vet || admin) && (
          <>
            <Link className={link} to={base + '/compliance'}>
              Compliance dashboard
            </Link>
            <Link className={link} to="/clinic/settings/vaccines">
              Vaccine catalogue
            </Link>
          </>
        )}
      </div>
      {vet && write && (
        <ScheduleForm
          tenant={tenant}
          data={q.data}
          directory={directory.data}
        />
      )}
      <Listing
        tenant={tenant}
        data={q.data}
        directory={directory.data}
        vet={vet}
        write={write}
      />
    </div>
  )
}
