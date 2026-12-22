import { ProfileInbox } from '../inbox/data'
import { PatientVaccinations } from '../vaccinations'
import { Timeline } from '../medical/timeline'
import { useAuth } from '../auth/context'
import { PatientVisits } from '../calendar/summary'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Badge, Tabs } from '@vetpulse/ui/components/elements'
import { Button } from '@vetpulse/ui/components/button'
import { ConfirmDialog } from '@vetpulse/ui/components/overlays'
import { getSupabase } from '../supabase'
import { Photo } from './photo'
import { display, type Row, type Directory } from './data'
import { ownerLabels, petLabels } from './editor'
export const link = 'font-semibold text-primary underline underline-offset-4'
function History({ tenant, id }: { tenant: string; id: string }) {
  const query = useQuery({
    queryKey: ['patient-history', tenant, id],
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const { data } = await getSupabase()
        .rpc('patient_history', { tenant, patient: id })
        .throwOnError()
      return data
    },
  })
  if (query.isError)
    return (
      <p role="alert">
        History unavailable.{' '}
        <Button onClick={() => void query.refetch()}>Retry</Button>
      </p>
    )
  if (!query.data) return <p role="status">Loading history…</p>
  return query.data.length ? (
    <ol className="divide-y divide-line">
      {query.data.map(({ event, occurred }, i) => (
        <li key={i} className="py-3">
          {event === 'INSERT'
            ? 'Patient registered'
            : event === 'UPDATE'
              ? 'Patient updated'
              : event}{' '}
          · {new Date(occurred).toLocaleString()}
        </li>
      ))}
    </ol>
  ) : (
    <p>No activity recorded.</p>
  )
}
export function Profile({
  row,
  directory,
  write,
}: {
  row: Row
  directory: Directory
  write: boolean
}) {
  const { clinic } = useAuth()
  const pet = 'name' in row
  const kind = pet ? 'pet' : 'owner'
  const tenant = row.clinic_id
  const cache = useQueryClient()
  const change = useMutation({
    mutationFn: async () => {
      await getSupabase()
        .rpc('archive_directory', {
          tenant,
          kind,
          record_id: row.id,
          archive: !row.archived,
        })
        .throwOnError()
    },
    onSuccess: async () => {
      await cache.invalidateQueries()
    },
  })
  const ids = directory.links
    .filter((l) => (pet ? l.pet_id === row.id : l.owner_id === row.id))
    .map((l) => (pet ? l.owner_id : l.pet_id))
  const related = (pet ? directory.owners : directory.pets).filter((item) =>
    ids.includes(item.id),
  )
  const association = (
    <div className="grid gap-3">
      {related.map((item) => (
        <div
          key={item.id}
          className="flex flex-wrap items-center gap-3 rounded-xl bg-muted p-4"
        >
          <Link
            className={link}
            to={'/clinic/' + (pet ? 'owners' : 'pets') + '/' + item.id}
          >
            {display(item)}
          </Link>
          {'telephone' in item ? item.telephone || item.email : item.species}
          {item.archived && <Badge>Archived</Badge>}
          {pet && row.primary_owner_id === item.id && (
            <Badge>Primary owner</Badge>
          )}
        </div>
      ))}
      {!related.length && <p>No linked {pet ? 'owners' : 'pets'}.</p>}
      {!pet && write && !row.archived && (
        <Link className={link} to={'/clinic/pets?register=1&owner=' + row.id}>
          Register another pet
        </Link>
      )}
    </div>
  )
  const info = (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Object.entries({
        ...(pet ? petLabels : ownerLabels),
        ...(!pet ? { consent_changed_at: 'Consent last recorded' } : {}),
        created_at: 'Registration date',
      }).map(([key, label]) => {
        const value = row[key as keyof Row]
        return (
          <div key={key}>
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-1 whitespace-pre-wrap font-semibold">
              {value == null || value === ''
                ? '—'
                : typeof value === 'boolean'
                  ? value
                    ? 'Yes'
                    : 'No'
                  : key.endsWith('_at')
                    ? new Date(String(value)).toLocaleString()
                    : String(value)}
            </dd>
          </div>
        )
      })}
    </dl>
  )
  const verb = row.archived ? 'Restore' : 'Archive'
  return (
    <>
      <div className="flex flex-wrap items-center gap-4">
        <Photo path={row.photo} kind={kind} />
        <div className="min-w-0 flex-1 basis-48">
          <h1 className="text-3xl">{display(row)}</h1>
          <p className="text-sm text-muted-foreground">
            {pet ? 'Patient' : 'Owner'} ID · {row.id}
          </p>
        </div>
        <Badge>{row.archived ? 'Archived' : 'Active'}</Badge>
        {write && (
          <>
            {!row.archived && (
              <Link className={link} to="?edit=1">
                Edit {kind}
              </Link>
            )}
            <ConfirmDialog
              title={verb + ' ' + display(row) + '?'}
              description="Linked records and registration history will be preserved."
              trigger={
                <Button variant="outline" disabled={change.isPending}>
                  {verb}
                </Button>
              }
              onConfirm={() => change.mutate()}
            />
          </>
        )}
      </div>
      <ProfileInbox tenant={tenant} pet={pet} record={row.id} />
      {change.isError && (
        <p role="alert">
          Could not change archive status. Refresh and check your access.
        </p>
      )}
      {change.isSuccess && (
        <p role="status">
          {row.archived ? 'Record archived.' : 'Record restored.'}
        </p>
      )}
      {pet ? (
        <Tabs
          label="Patient profile"
          items={{
            Overview: info,
            Owners: association,
            Appointments: <PatientVisits tenant={tenant} patient={row.id} />,
            ...(clinic?.staff_role === 'VET'
              ? {
                  'Medical Records': (
                    <Timeline
                      tenant={tenant}
                      patient={row.id}
                      allergies={row.allergies}
                    />
                  ),
                }
              : {}),
            Vaccinations: (
              <PatientVaccinations tenant={tenant} patient={row.id} />
            ),
            Documents: <p>Document management is not available yet.</p>,
            'Activity History': <History tenant={tenant} id={row.id} />,
          }}
        />
      ) : (
        <>
          {info}
          <h2 className="text-xl">Associated pets</h2>
          {association}
        </>
      )}
    </>
  )
}
