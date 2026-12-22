import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { Card, Input, Select } from '@vetpulse/ui/components/elements'
import { Button } from '@vetpulse/ui/components/button'
import { getSupabase } from '../supabase'
import { useVaccines, type Vaccine } from './data'

function Product({
  tenant,
  item,
  write,
  vet,
}: {
  tenant: string
  item?: Vaccine
  write: boolean
  vet: boolean
}) {
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm({
    defaultValues: {
      name: item?.name ?? '',
      code: item?.code ?? '',
      species: item?.species ?? '',
      manufacturer: item?.manufacturer ?? '',
      description: item?.description ?? '',
      interval_count: String(item?.interval_count ?? ''),
      interval_unit: item?.interval_unit ?? '',
      booster: item?.booster ?? '',
      active: item?.active ?? true,
    },
  })
  const cache = useQueryClient()
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  async function save(
    details: Record<string, string | boolean | null>,
    approve = false,
  ) {
    setMessage('')
    setFailed(false)
    try {
      await getSupabase()
        .rpc('vaccine_catalog_save', { tenant, details, approve })
        .throwOnError()
      await cache.invalidateQueries()
      setMessage(approve ? 'Schedule approved.' : 'Catalogue saved.')
    } catch {
      setFailed(true)
      setMessage(
        'Unable to save catalogue settings. Check permissions and interval fields.',
      )
    }
  }
  return (
    <Card className="grid gap-3">
      <h2 className="text-xl">{item?.name ?? 'New vaccine'}</h2>
      {item && (
        <p>
          {item.species} · {item.active ? 'Active' : 'Inactive'} ·{' '}
          {item.approved_by ? 'Approved' : 'Awaiting veterinarian approval'}
        </p>
      )}
      {write && vet && item?.active && !item.approved_by && (
        <Button onClick={() => void save({ id: item.id }, true)}>
          Approve schedule
        </Button>
      )}
      {vet && item && (
        <p>
          {item.interval_count
            ? item.interval_count + ' ' + item.interval_unit
            : 'No routine interval'}{' '}
          · {item.booster || 'No booster instructions'}
        </p>
      )}
      {write && !vet && (
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={handleSubmit((values) =>
            save({
              ...values,
              ...(item ? { id: item.id } : {}),
              interval_count: values.interval_count || null,
              interval_unit: values.interval_unit || null,
            }),
          )}
        >
          <Input required label="Vaccine name" {...register('name')} />
          <Input required label="Vaccine code" {...register('code')} />
          <Input required label="Applicable species" {...register('species')} />
          <Input label="Manufacturer" {...register('manufacturer')} />
          <Input label="Description" {...register('description')} />
          <Input
            label="Recommended interval"
            type="number"
            min={1}
            max={3650}
            {...register('interval_count')}
          />
          <Select label="Interval unit" {...register('interval_unit')}>
            <option value="">No interval</option>
            {['days', 'weeks', 'months', 'years'].map((u) => (
              <option key={u}>{u}</option>
            ))}
          </Select>
          <Input label="Booster requirements" {...register('booster')} />
          <label>
            <input type="checkbox" {...register('active')} /> Active
          </label>
          <Button disabled={isSubmitting}>Save vaccine</Button>
        </form>
      )}
      {message && <p role={failed ? 'alert' : 'status'}>{message}</p>}
    </Card>
  )
}
export function Catalogue({
  tenant,
  write,
  vet,
}: {
  tenant: string
  write: boolean
  vet: boolean
}) {
  const query = useVaccines(tenant)
  if (query.isError) return <p role="alert">Vaccine catalogue unavailable.</p>
  if (!query.data) return <p role="status">Loading catalogue…</p>
  return (
    <div className="grid gap-4">
      <h1 className="text-3xl">Vaccine catalogue</h1>
      {!query.data.catalog.length && <p>No vaccines configured.</p>}
      {!vet && write && <Product tenant={tenant} write vet={false} />}
      {query.data.catalog.map((v) => (
        <Product key={v.id} item={v} tenant={tenant} write={write} vet={vet} />
      ))}
    </div>
  )
}
