import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { Button } from '@vetpulse/ui/components/button'
import { Input, Select } from '@vetpulse/ui/components/elements'
import { getSupabase } from '../supabase'
import { display, type Directory } from '../patients/data'
import {
  base,
  documents,
  type Administration,
  type Vaccines,
  type Version,
} from './data'
const fields = {
  administered: 'Administered date',
  dose: 'Administered dose',
  batch: 'Batch or lot number',
  expiry: 'Vaccine expiry date',
  route: 'Administration route',
  site: 'Administration site',
  reactions: 'Adverse reactions',
  notes: 'Clinical notes',
  next_due: 'Reviewed next due date',
  override_reason: 'Due date override reason',
  amendment_reason: 'Amendment reason',
} as const
export function RecordForm({
  tenant,
  directory,
  data,
  record,
  version,
  patient,
  appointment,
  schedule,
  finish,
}: {
  tenant: string
  directory: Directory
  data: Vaccines
  record?: Administration
  version?: Version
  patient?: string
  appointment?: string
  schedule?: string
  finish?: () => void
}) {
  const task = data.schedules.find((s) => s.id === schedule)
  const form = useForm<
    Record<keyof typeof fields | 'pet_id' | 'vaccine_id', string> & {
      external: boolean
      override: boolean
    }
  >({
    defaultValues: {
      ...Object.fromEntries(
        Object.keys(fields).map((k) => [
          k,
          version?.[k as keyof typeof fields] ?? '',
        ]),
      ),
      pet_id: record?.pet_id ?? task?.pet_id ?? patient ?? '',
      vaccine_id: record?.vaccine_id ?? task?.vaccine_id ?? '',
      external: !!version?.external,
      override: !!version?.override_reason,
      amendment_reason: '',
    },
  })
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = form
  const [selected, setSelected] = useState(
    record?.pet_id ?? task?.pet_id ?? patient ?? '',
  )
  const [override, setOverride] = useState(!!version?.override_reason)
  const [file, setFile] = useState<File>()
  const [path, setPath] = useState(version?.document_path ?? null)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const cache = useQueryClient()
  const species = directory.pets.find((p) => p.id === selected)?.species
  const [vaccineId, administered] = useWatch({
    control: form.control,
    name: ['vaccine_id', 'administered'],
  })
  const due = useQuery({
    queryKey: ['vaccine-preview', tenant, vaccineId, administered],
    enabled: !!vaccineId && !!administered,
    retry: false,
    gcTime: 0,
    queryFn: async () => {
      const { data } = await getSupabase()
        .rpc('vaccine_due_preview', {
          tenant,
          vaccine: vaccineId,
          administered,
        })
        .throwOnError()
      return data
    },
  })
  const submit = handleSubmit(async (values) => {
    if (
      !window.confirm(
        record ? 'Append this amendment?' : 'Finalize this vaccination record?',
      )
    )
      return
    setError('')
    try {
      let objectPath = path
      if (file) {
        const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer())
        const valid =
          file.type === 'application/pdf'
            ? new TextDecoder().decode(bytes).startsWith('%PDF-')
            : file.type === 'image/png'
              ? [137, 80, 78, 71, 13, 10, 26, 10].every(
                  (b, i) => bytes[i] === b,
                )
              : file.type === 'image/jpeg' &&
                bytes[0] === 255 &&
                bytes[1] === 216 &&
                bytes[2] === 255
        if (!valid || !file.size || file.size > 10485760)
          throw new Error('Choose a valid PDF, PNG or JPEG up to 10 MiB.')
        objectPath = tenant + '/' + crypto.randomUUID()
        const result = await documents().upload(objectPath, file)
        if (result.error) throw new Error('Document upload failed.')
        setPath(objectPath)
        setFile(undefined)
      }
      const details = {
        ...Object.fromEntries(
          Object.entries(values)
            .filter(([k]) => k !== 'next_due' || override)
            .map(([k, v]) => [k, v === '' ? null : v]),
        ),
        pet_id: selected,
        vaccine_id: record?.vaccine_id ?? task?.vaccine_id ?? values.vaccine_id,
        document_path: objectPath,
        appointment_id: appointment ?? null,
        schedule_id: schedule ?? null,
        ...(record ? { id: record.id, revision: record.revision } : {}),
      }
      const { data: id } = await getSupabase()
        .rpc('vaccine_record_save', { tenant, details })
        .throwOnError()
      await cache.invalidateQueries()
      finish?.()
      navigate(base + '/' + id, { replace: true })
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Unable to save. Verify dates, access, appointment assignment and record version.',
      )
    }
  })
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <h1 className="text-3xl">
        {record ? 'Amend vaccination' : 'Record vaccination'}
      </h1>
      <fieldset className="grid gap-4 sm:grid-cols-2" disabled={isSubmitting}>
        <Select
          label="Patient"
          required
          value={selected}
          disabled={!!record || !!task || !!appointment}
          onChange={(e) => {
            setSelected(e.target.value)
            form.setValue('vaccine_id', '')
          }}
        >
          <option value="">Select patient</option>
          {directory.pets
            .filter((p) => !p.archived || p.id === selected)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {display(p)} · {p.species}
              </option>
            ))}
        </Select>
        <Select
          label="Vaccine"
          required
          disabled={!!record || !!task}
          {...register('vaccine_id')}
        >
          <option value="">Select vaccine</option>
          {data.catalog
            .filter(
              (v) =>
                v.id === record?.vaccine_id ||
                v.id === task?.vaccine_id ||
                (v.active &&
                  v.species.trim().toLowerCase() ===
                    species?.trim().toLowerCase()),
            )
            .map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} · {v.code}
              </option>
            ))}
        </Select>
        {Object.entries(fields)
          .filter(
            ([k]) =>
              (k !== 'amendment_reason' || !!record) &&
              (!['next_due', 'override_reason'].includes(k) || override),
          )
          .map(([k, label]) => (
            <Input
              key={k}
              label={label}
              type={
                ['administered', 'expiry', 'next_due'].includes(k)
                  ? 'date'
                  : 'text'
              }
              required={[
                'administered',
                'dose',
                'batch',
                'override_reason',
                'amendment_reason',
              ].includes(k)}
              {...register(k as keyof typeof fields)}
            />
          ))}
        <label>
          <input type="checkbox" {...register('external')} /> Administered
          externally
        </label>
        <label>
          <input
            type="checkbox"
            checked={override}
            onChange={(e) => setOverride(e.target.checked)}
          />{' '}
          Override calculated due date
        </label>
        <Input
          label="Supporting document (PDF, PNG or JPEG)"
          type="file"
          accept="application/pdf,image/png,image/jpeg"
          onChange={(e) => setFile(e.target.files?.[0])}
        />
        {path && (
          <Button type="button" variant="outline" onClick={() => setPath(null)}>
            Remove document from this version
          </Button>
        )}
        <p>
          {due.isFetching
            ? 'Calculating due date…'
            : due.isError
              ? 'Due date preview unavailable.'
              : due.data
                ? 'Calculated next due date · ' + due.data + '. '
                : 'No approved interval for these inputs. '}
          Due dates use the veterinarian-approved catalogue interval when one is
          configured. An override requires a reason.
        </p>
        <Button type="submit">
          {isSubmitting
            ? 'Saving…'
            : record
              ? 'Save amendment'
              : 'Finalize vaccination'}
        </Button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}
