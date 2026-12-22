import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Card } from '@vetpulse/ui/components/elements'
import { useAuth } from '../auth/context'
import { getSupabase } from '../supabase'
import { base, link, title, useRecords } from './data'
import { AttachmentList } from './index'

export function Timeline({
  tenant,
  patient,
  allergies,
}: {
  tenant: string
  patient: string
  allergies: string | null
}) {
  const { id, clinic } = useAuth()
  const records = useRecords(tenant, patient)
  const visits = records.data ?? []
  const query = useQuery({
    queryKey: [
      'medical-timeline',
      id,
      tenant,
      patient,
      visits.map((r) => [r.id, r.revision]),
    ],
    enabled: !!records.data,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const db = getSupabase()
      return Promise.all(
        visits.map(async (record) => {
          const { data: version } = await db
            .from('medical_record_versions')
            .select(
              'id,follow_up,soap,medical_record_diagnoses(kind,description),medical_record_prescriptions(id,medication,dosage,unit,prescriber),patient_vitals(weight_kg),medical_record_attachments(id,path,filename,category)',
            )
            .eq('clinic_id', tenant)
            .eq('record_id', record.id)
            .eq('revision', record.revision)
            .single()
            .throwOnError()
          return { record, version }
        }),
      )
    },
  })
  if (records.isError || query.isError)
    return <p role="alert">Unable to load patient medical history.</p>
  if (!query.data) return <p role="status">Loading medical history…</p>
  const finalized = query.data.filter((x) => x.record.status !== 'DRAFT')
  const weights = [...finalized].reverse().flatMap(({ record, version }) => {
    const vital = Array.isArray(version.patient_vitals)
      ? version.patient_vitals[0]
      : version.patient_vitals
    return vital?.weight_kg == null
      ? []
      : [
          {
            id: record.id,
            date: new Date(record.created_at).toLocaleDateString(),
            weight: vital.weight_kg,
          },
        ]
  })
  const max = Math.max(1, ...weights.map((w) => w.weight))
  const today = new Date().toISOString().slice(0, 10)
  return (
    <div className="grid gap-4">
      <p className="rounded-xl bg-muted p-3 font-bold">
        Known allergies · {allergies?.trim() || 'None documented'}
      </p>
      {['trial', 'subscription'].includes(clinic?.entitlement ?? '') && (
        <Link className={link} to={base + '/new?patient=' + patient}>
          New consultation
        </Link>
      )}
      <Card>
        <h2 className="text-xl">Weight history</h2>
        {!weights.length && <p>No finalized weight measurements.</p>}
        {weights.map((w) => (
          <div key={w.id} className="my-2 flex flex-wrap items-center gap-3">
            <span>{w.date}</span>
            <progress
              aria-label={'Weight on ' + w.date}
              value={w.weight}
              max={max}
              className="accent-primary"
            />
            <span>{w.weight} kg</span>
          </div>
        ))}
      </Card>
      <h2 className="text-xl">Consultation timeline</h2>
      {!query.data.length && <p>No consultations recorded.</p>}
      {query.data.map(({ record, version }) => (
        <Card className="grid gap-3" key={record.id}>
          <Link className={link} to={base + '/' + record.id}>
            {new Date(record.created_at).toLocaleString()} · {record.status}
          </Link>
          {record.status !== 'DRAFT' && (
            <>
              <p>{(version.soap as Record<string, string>).chief_complaint}</p>
              {version.medical_record_diagnoses.map((d) => (
                <p key={d.kind}>
                  {title(d.kind)} diagnosis · {d.description}
                </p>
              ))}
              {version.medical_record_prescriptions.map((p) => (
                <p key={p.id}>
                  Medication · {p.medication} · {p.dosage} {p.unit}
                </p>
              ))}
              {version.follow_up && version.follow_up >= today && (
                <p>Upcoming follow-up · {version.follow_up}</p>
              )}
              <AttachmentList files={version.medical_record_attachments} />
            </>
          )}
        </Card>
      ))}
    </div>
  )
}
