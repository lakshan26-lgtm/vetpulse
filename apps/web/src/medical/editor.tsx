import { useEffect, useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { Button } from '@vetpulse/ui/components/button'
import { Input, Select } from '@vetpulse/ui/components/elements'
import {
  attachmentCategories,
  clinicalContent,
  clinicalFile,
  prescriptionFields,
  soapSections,
  vitalFields,
  type Prescription,
} from '@vetpulse/validation'
import { getSupabase } from '../supabase'
import { bucket, title, type MedicalRecord, type Snapshot } from './data'

type Attachment = {
  path: string
  filename: string
  category: (typeof attachmentCategories)[number]
}
type Fields = {
  soap: Record<string, string>
  vitals: Record<string, string>
  diagnoses: Record<string, string>
  prescriptions: Prescription[]
  follow_up: string
  reason: string
}
const blank: Prescription = {
  medication: '',
  dosage: '',
  unit: '',
  route: '',
  frequency: '',
  duration: '',
  instructions: '',
}
export function Editor({
  tenant,
  patient,
  appointment,
  record,
  snapshot,
  initial,
  done,
}: {
  tenant: string
  patient: string
  appointment?: string
  record?: MedicalRecord
  snapshot?: Snapshot
  initial?: Partial<Fields>
  done: (id: string) => void
}) {
  const { register, handleSubmit, control, formState, reset } = useForm<Fields>(
    {
      defaultValues: {
        ...initial,
        prescriptions:
          snapshot?.prescriptions.map((p) => ({
            ...p,
            instructions: p.instructions ?? '',
          })) ?? [],
        diagnoses: Object.fromEntries(
          snapshot?.diagnoses.map((d) => [d.kind, d.description]) ?? [],
        ),
        vitals: Object.fromEntries(
          Object.keys(vitalFields).map((k) => [
            k,
            String(snapshot?.vitals?.[k as keyof typeof vitalFields] ?? ''),
          ]),
        ),
      },
    },
  )
  const rx = useFieldArray({ control, name: 'prescriptions' })
  const [files, setFiles] = useState<Attachment[]>(
    () =>
      snapshot?.attachments.map((a) => ({
        path: a.path,
        filename: a.filename,
        category: a.category as Attachment['category'],
      })) ?? [],
  )
  const [category, setCategory] = useState<Attachment['category']>('Lab report')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [changed, setChanged] = useState(false)
  const dirty = formState.isDirty || changed
  const amendment = !!record && record.status !== 'DRAFT'
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  async function upload(file: File) {
    setError('')
    if (
      !clinicalFile.safeParse(file).success ||
      file.name.length > 255 ||
      files.length >= 30
    ) {
      setError(
        'Choose a PDF, PNG or JPEG up to 10 MiB. Maximum 30 attachments.',
      )
      return
    }
    setUploading(true)
    try {
      const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer())
      const valid =
        file.type === 'application/pdf'
          ? new TextDecoder().decode(bytes).startsWith('%PDF-')
          : file.type === 'image/png'
            ? [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b)
            : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
      if (!valid) throw Error()
      const path = tenant + '/' + crypto.randomUUID()
      const result = await bucket().upload(path, file)
      if (result.error) throw result.error
      setFiles((items) => [...items, { path, filename: file.name, category }])
      setChanged(true)
    } catch {
      setError('Attachment upload failed. Check the file format and access.')
    } finally {
      setUploading(false)
    }
  }
  function save(operation: string) {
    return handleSubmit(async (values) => {
      setError('')
      const parsed = clinicalContent.safeParse({
        ...values,
        soap: values.soap ?? {},
        reason: values.reason ?? '',
        follow_up: values.follow_up || null,
        vitals: Object.fromEntries(
          Object.keys(vitalFields).map((k) => [
            k,
            values.vitals[k] ? Number(values.vitals[k]) : null,
          ]),
        ),
        attachments: files,
      })
      if (!parsed.success) {
        setError(
          parsed.error.issues
            .map((x) => x.path.join(' ') + ' · ' + x.message)
            .join('. '),
        )
        return
      }
      if (
        operation !== 'draft' &&
        !window.confirm(
          operation === 'amend'
            ? 'Save this amendment as a new permanent version?'
            : 'Finalize this consultation?',
        )
      )
        return
      const args = {
        tenant,
        patient,
        appointment: appointment ?? null,
        record_key: record?.id ?? null,
        expected_revision: record?.revision ?? 0,
        operation,
        content: parsed.data,
      }
      // PostgreSQL accepts null UUID arguments even though generated RPC types mark them as strings.
      const { data, error } = await getSupabase().rpc(
        'save_medical_record',
        args as unknown as Omit<typeof args, 'appointment' | 'record_key'> & {
          appointment: string
          record_key: string
        },
      )
      if (error) {
        setError(
          {
            stale_record: 'This record changed. Reopen the consultation.',
            chief_complaint_required:
              'Enter the chief complaint before finalizing.',
            amendment_reason_required: 'Enter an amendment reason.',
          }[error.message] ??
            (error.code === '23505'
              ? 'A consultation already exists for this appointment. Reopen it from the appointment.'
              : 'Unable to save clinical record. Check the fields and your access.'),
        )
        return
      }
      reset(values)
      setChanged(false)
      done(data)
    })
  }
  return (
    <form className="grid gap-5" onSubmit={(e) => e.preventDefault()}>
      {dirty && <p role="status">Unsaved changes</p>}
      <fieldset
        disabled={formState.isSubmitting || uploading}
        className="grid min-w-0 gap-5"
      >
        {Object.entries(soapSections).map(([section, fields], index) => (
          <fieldset
            key={section}
            className="grid min-w-0 gap-3 rounded-xl border border-line p-4"
          >
            <legend className="px-2 text-xl font-bold">
              {'SOAP'[index]} · {section}
            </legend>
            {fields.map((key) => (
              <label className="grid gap-2 text-sm font-semibold" key={key}>
                {title(key)}
                <textarea
                  className="rounded-xl border border-border bg-card p-3"
                  rows={2}
                  maxLength={4000}
                  {...register(`soap.${key}`)}
                />
              </label>
            ))}
            {section === 'Objective' &&
              Object.entries(vitalFields).map(([key, label]) => (
                <Input
                  key={key}
                  label={label}
                  type="number"
                  step={key.endsWith('_rate') ? 1 : 'any'}
                  {...register(`vitals.${key}`)}
                />
              ))}
            {section === 'Assessment' &&
              ['preliminary', 'confirmed', 'differential'].map((key) => (
                <Input
                  key={key}
                  label={title(key) + ' diagnosis'}
                  maxLength={4000}
                  {...register(`diagnoses.${key}`)}
                />
              ))}
            {section === 'Plan' && (
              <Input
                label="Follow-up date"
                type="date"
                {...register('follow_up')}
              />
            )}
          </fieldset>
        ))}
        <h2 className="text-xl">Prescriptions</h2>
        {rx.fields.map((row, index) => (
          <fieldset
            key={row.id}
            className="grid gap-3 rounded-xl border border-line p-4 sm:grid-cols-2"
          >
            <legend>Prescription {index + 1}</legend>
            {prescriptionFields.map((key) => (
              <Input
                key={key}
                label={title(key)}
                {...register(`prescriptions.${index}.${key}`)}
              />
            ))}
            <Button
              type="button"
              variant="outline"
              onClick={() => rx.remove(index)}
            >
              Remove prescription
            </Button>
          </fieldset>
        ))}
        <Button
          type="button"
          variant="outline"
          onClick={() => rx.append(blank)}
        >
          Add prescription
        </Button>
        <h2 className="text-xl">Clinical attachments</h2>
        <Select
          label="Attachment category"
          value={category}
          onChange={(e) =>
            setCategory(e.target.value as Attachment['category'])
          }
        >
          {attachmentCategories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
        <Input
          label="Upload attachment (PDF, PNG or JPEG)"
          type="file"
          accept="application/pdf,image/png,image/jpeg"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void upload(file)
          }}
        />
        {uploading && <p role="status">Uploading…</p>}
        {files.map((file, i) => (
          <div key={file.path} className="flex flex-wrap items-center gap-2">
            {file.category} · {file.filename}
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setFiles(files.filter((_, j) => i !== j))
                setChanged(true)
              }}
            >
              Remove attachment
            </Button>
          </div>
        ))}
        {amendment && (
          <Input
            label="Amendment reason"
            maxLength={4000}
            {...register('reason')}
          />
        )}
        {error && <p role="alert">{error}</p>}
        <div className="flex flex-wrap gap-3">
          {!amendment && (
            <Button
              type="button"
              variant="outline"
              onClick={() => void save('draft')()}
            >
              Save draft
            </Button>
          )}
          <Button
            type="button"
            onClick={() => void save(amendment ? 'amend' : 'finalize')()}
          >
            {amendment ? 'Save amendment' : 'Finalize record'}
          </Button>
        </div>
      </fieldset>
    </form>
  )
}
