import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@vetpulse/ui/components/button'
import { Input, Select } from '@vetpulse/ui/components/elements'
import { ownerInput, petInput } from '@vetpulse/validation'
import { getSupabase } from '../supabase'
import { display, type Directory, type Kind, type Row } from './data'
import { PhotoInput, upload, type Upload } from './photo'

export const ownerLabels = {
  first_name: 'First name',
  last_name: 'Last name',
  email: 'Email address',
  telephone: 'Primary telephone',
  secondary_phone: 'Secondary telephone',
  address: 'Residential address',
  emergency_contact: 'Emergency contact',
  channel: 'Preferred channel',
  consent: 'Contact consent',
  notes: 'Additional notes',
}
export const petLabels = {
  name: 'Pet name',
  species: 'Species',
  breed: 'Breed',
  gender: 'Gender',
  birth_date: 'Date of birth',
  estimated_age: 'Estimated age (include units)',
  markings: 'Colour and markings',
  weight_kg: 'Weight (kg)',
  measured_on: 'Measurement date',
  microchip: 'Microchip number',
  sterilized: 'Neutered or spayed',
  allergies: 'Known allergies',
  patient_status: 'Patient status',
  notes: 'Additional notes',
}
const grid = 'grid min-w-0 gap-4 sm:grid-cols-2'
function clean(fields: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(fields).map(([k, v]) => [k, v === '' ? null : v]),
  )
}
export function Editor({
  tenant,
  kind,
  row: initialRow,
  directory,
  finish,
  cancel,
  initialOwner,
}: {
  tenant: string
  kind: Kind
  row?: Row
  directory: Directory
  finish: (id: string) => void
  cancel: () => void
  initialOwner?: string
}) {
  // Keep the original version through background refetches for optimistic locking.
  const [row] = useState(initialRow)
  const isPet = kind === 'pet'
  const cache = useQueryClient()
  const [petPhoto, setPetPhoto] = useState<Upload>({
    path: isPet ? (row?.photo ?? null) : null,
  })
  const [ownerPhoto, setOwnerPhoto] = useState<Upload>({
    path: isPet ? null : (row?.photo ?? null),
  })
  const linked = directory.links
    .filter((l) => l.pet_id === row?.id)
    .map((l) => l.owner_id)
  const options = directory.owners.filter(
    (o) => !o.archived || linked.includes(o.id),
  )
  const [ids, setIds] = useState<string[]>(
    initialOwner ? [initialOwner] : linked,
  )
  const [add, setAdd] = useState(isPet && !options.length)
  const [primary, setPrimary] = useState(
    row && 'primary_owner_id' in row
      ? row.primary_owner_id
      : (initialOwner ?? ''),
  )
  const [warning, setWarning] = useState(false)
  const [error, setError] = useState('')
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<{
    owner: Record<string, string | boolean>
    pet: Record<string, string>
  }>()
  const submit = handleSubmit(async (values) => {
    setError('')
    try {
      const owner =
        !isPet || add ? ownerInput.safeParse(values.owner) : undefined
      const pet = isPet ? petInput.safeParse(values.pet) : undefined
      for (const result of [owner, pet])
        if (result && !result.success) {
          const issue = result.error.issues[0]
          throw Error(
            (issue?.path[0]
              ? String(issue.path[0]).replaceAll('_', ' ') + ' — '
              : '') + issue?.message,
          )
        }
      if (isPet && !(ids.includes(primary) || (add && primary === '')))
        throw Error('Choose a primary owner.')
      const attach = async (value: Upload, change: (next: Upload) => void) => {
        const path = await upload(tenant, value)
        if (value.file) change({ path })
        return path
      }
      const contact = owner?.data
        ? {
            ...clean(owner.data),
            photo: await attach(ownerPhoto, setOwnerPhoto),
          }
        : undefined
      const patient = pet?.data
        ? {
            ...clean(pet.data),
            photo: await attach(petPhoto, setPetPhoto),
            primary_owner_id: primary || null,
          }
        : undefined
      const { data, error } = await getSupabase().rpc('save_directory', {
        tenant,
        kind,
        details: {
          ...(patient ?? contact),
          ...(row ? { id: row.id, updated_at: row.updated_at } : {}),
        },
        owners: ids,
        ...(add ? { new_owner: contact } : {}),
        allow_match: warning,
      })
      if (error) {
        if (error.message === 'possible_duplicate') {
          setWarning(true)
          return
        }
        throw Error(
          error.message === 'stale'
            ? 'This record changed. Reopen it before editing.'
            : 'Could not save. Check dates, contact information, access and connection.',
        )
      }
      await cache.invalidateQueries()
      finish(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save this record.')
    }
  })
  const today = new Date().toISOString().slice(0, 10)
  return (
    <form
      onSubmit={submit}
      className="grid min-w-0 gap-6"
      onChange={() => setWarning(false)}
    >
      <fieldset disabled={isSubmitting} className="grid min-w-0 gap-6">
        <h1 className="text-2xl">
          {row ? 'Edit' : 'Register'} {isPet ? 'pet' : 'pet owner'}
        </h1>
        {isPet && (
          <>
            <PhotoInput kind="pet" value={petPhoto} change={setPetPhoto} />
            <div className={grid}>
              {Object.entries(petLabels).map(([key, label]) => {
                const item = row && 'name' in row ? row : undefined
                const value = String(
                  item?.[key as keyof typeof petLabels] ?? '',
                )
                const date = key === 'birth_date' || key === 'measured_on'
                return key === 'sterilized' ? (
                  <Select
                    key={key}
                    label={label}
                    defaultValue={value}
                    {...register('pet.sterilized')}
                  >
                    <option value="">Unknown</option>
                    <option value="true">Yes</option>
                    <option value="false">No</option>
                  </Select>
                ) : (
                  <Input
                    key={key}
                    label={label}
                    required={key === 'name' || key === 'species'}
                    defaultValue={value}
                    type={
                      date ? 'date' : key === 'weight_kg' ? 'number' : 'text'
                    }
                    max={date ? today : undefined}
                    min={key === 'weight_kg' ? 0 : undefined}
                    step={key === 'weight_kg' ? 'any' : undefined}
                    {...register(('pet.' + key) as `pet.${string}`)}
                  />
                )
              })}
            </div>
            <fieldset className="grid min-w-0 gap-3">
              <legend className="mb-3 text-xl font-bold">Owners</legend>
              <p>Select one or more owners, then choose the primary contact.</p>
              <div className="grid max-h-56 gap-2 overflow-auto p-1">
                {options.map((o) => (
                  <label
                    className="flex items-center gap-3 rounded-xl bg-muted p-3 text-sm [overflow-wrap:anywhere]"
                    key={o.id}
                  >
                    <input
                      type="checkbox"
                      checked={ids.includes(o.id)}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...ids, o.id]
                          : ids.filter((id) => id !== o.id)
                        setIds(next)
                        if (!next.includes(primary) && (!add || primary))
                          setPrimary(next[0] ?? '')
                      }}
                    />
                    {display(o)} · {o.telephone || o.email || o.id}{' '}
                    {o.archived ? '(archived)' : ''}
                  </label>
                ))}
              </div>
              <label>
                <input
                  type="checkbox"
                  checked={add}
                  onChange={(e) => {
                    setAdd(e.target.checked)
                    if (!e.target.checked && !primary) setPrimary(ids[0] ?? '')
                  }}
                />{' '}
                Register a new owner with this pet
              </label>
              <Select
                label="Primary owner"
                value={primary}
                onChange={(e) => setPrimary(e.target.value)}
              >
                <option value="" disabled={!add}>
                  {add ? 'New owner' : 'Select an owner'}
                </option>
                {options
                  .filter((o) => ids.includes(o.id))
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {display(o)} · {o.telephone || o.email || o.id}
                    </option>
                  ))}
              </Select>
            </fieldset>
          </>
        )}
        {(!isPet || add) && (
          <>
            <h2 className="text-xl">Owner information</h2>
            <PhotoInput
              kind="owner"
              value={ownerPhoto}
              change={setOwnerPhoto}
            />
            <div className={grid}>
              {Object.entries(ownerLabels).map(([key, label]) => {
                const item = row && 'first_name' in row ? row : undefined
                const value = String(
                  item?.[key as keyof typeof ownerLabels] ?? '',
                )
                if (key === 'consent')
                  return (
                    <label key={key} className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        defaultChecked={!!item?.consent}
                        {...register('owner.consent')}
                      />
                      Owner consents to contact through the preferred channel
                    </label>
                  )
                if (key === 'channel')
                  return (
                    <Select
                      key={key}
                      label={label}
                      defaultValue={value}
                      {...register('owner.channel')}
                    >
                      <option value="">No preference</option>
                      <option>Email</option>
                      <option>SMS</option>
                      <option>Telephone</option>
                    </Select>
                  )
                return (
                  <Input
                    key={key}
                    label={label}
                    defaultValue={value}
                    required={key === 'first_name' || key === 'last_name'}
                    type={
                      key === 'email'
                        ? 'email'
                        : key === 'telephone' || key === 'secondary_phone'
                          ? 'tel'
                          : 'text'
                    }
                    {...register(('owner.' + key) as `owner.${string}`)}
                  />
                )
              })}
            </div>
          </>
        )}
        {warning && (
          <p role="alert">
            Another owner has this email or primary telephone. Check the owner
            directory, including archived records. Continue only if these are
            different people.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <Button disabled={isSubmitting}>
            {isSubmitting
              ? 'Saving…'
              : warning
                ? 'Save as a separate owner'
                : row
                  ? 'Save changes'
                  : isPet
                    ? 'Save pet'
                    : 'Save owner'}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={cancel}
          >
            Cancel
          </Button>
        </div>
      </fieldset>
    </form>
  )
}
