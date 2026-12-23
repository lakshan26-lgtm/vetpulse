import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { fileSchema } from '@vetpulse/validation'
import { Button } from '@vetpulse/ui/components/button'
import { Card, Input, Select } from '@vetpulse/ui/components/elements'
import { getSupabase } from '../supabase'
import { useAuth } from '../auth/context'
import type { Database } from '@vetpulse/api-client'
type Tables = Database['public']['Tables']
type Plan = Tables['subscription_plans']['Row']
type Clinic = Tables['clinics']['Row']
type Payment = Tables['payments']['Row']
const stack = 'grid min-w-0 gap-4 [overflow-wrap:anywhere]'
const grid = 'grid min-w-0 gap-4 lg:grid-cols-2'
const when = (date: string) => new Date(date).toLocaleString()
function useAction() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (action: () => Promise<void>) => action(),
    onSuccess: async () => {
      await client.invalidateQueries()
    },
  })
}
function Feedback({ action }: { action: ReturnType<typeof useAction> }) {
  return action.isError ? (
    <p role="alert">
      Unable to complete this request. Check your access and reload for the
      latest details.
    </p>
  ) : action.isSuccess ? (
    <p role="status">Done</p>
  ) : null
}
function PlanForm({ plan }: { plan?: Plan }) {
  const { register, handleSubmit, reset } = useForm<
    Pick<
      Plan,
      | 'name'
      | 'price'
      | 'currency'
      | 'instructions'
      | 'description'
      | 'features'
      | 'term'
      | 'available'
    >
  >({
    defaultValues: plan
      ? {
          name: plan.name,
          price: plan.price,
          currency: plan.currency,
          instructions: plan.instructions,
          description: plan.description,
          features: plan.features,
          term: plan.term,
          available: plan.available,
        }
      : undefined,
  })
  const save = useAction()
  return (
    <Card>
      <details open={!plan}>
        <summary className="cursor-pointer font-semibold">
          {plan
            ? plan.name +
              ' · ' +
              plan.term +
              ' · ' +
              (plan.available ? 'Available' : 'Inactive')
            : 'Create a billing option'}
        </summary>
        <form
          className={stack + ' mt-4'}
          onSubmit={handleSubmit((values) =>
            save.mutate(async () => {
              const { term, ...fields } = values
              const table = getSupabase().from('subscription_plans')
              const query = plan
                ? table
                    .update(fields)
                    .eq('id', plan.id)
                    .eq('updated_at', plan.updated_at)
                : table.insert({ ...fields, term })
              await query.select('id').single().throwOnError()
              if (!plan) reset()
            }),
          )}
        >
          <div className={grid}>
            <Input label="Option name" required {...register('name')} />
            <Select
              label="Billing interval"
              {...register('term')}
              disabled={!!plan}
            >
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </Select>
            <Input
              label="Price per term"
              type="number"
              min="0.0001"
              step="0.0001"
              required
              {...register('price', { valueAsNumber: true })}
            />
            <Input
              label="Currency (three uppercase letters)"
              pattern="[A-Z]{3}"
              required
              {...register('currency')}
            />
          </div>
          <Input label="Description" {...register('description')} />
          <Input label="Features" {...register('features')} />
          <Input
            label="Payment instructions"
            required
            {...register('instructions')}
          />
          <label>
            <input type="checkbox" {...register('available')} /> Available for
            new payments
          </label>
          <Button disabled={save.isPending}>Save option</Button>
          <Feedback action={save} />
        </form>
      </details>
    </Card>
  )
}
function Trial({
  clinic,
  admin,
  now,
}: {
  clinic: Clinic
  admin: boolean
  now: number
}) {
  const extend = useAction()
  const { register, handleSubmit } = useForm<{ end: string }>()
  const days = Math.max(
    0,
    Math.ceil((Date.parse(clinic.trial_end) - now) / 86400000),
  )
  return (
    <Card className={stack}>
      <h2 className="text-xl">{clinic.name}</h2>
      <p>
        Trial · {when(clinic.trial_start)} – {when(clinic.trial_end)}
      </p>
      <strong>{days ? days + ' days remaining' : 'Trial expired'}</strong>
      {admin && (
        <form
          className={stack}
          onSubmit={handleSubmit(({ end }) =>
            extend.mutate(async () => {
              await getSupabase()
                .rpc('extend_trial', {
                  tenant: clinic.id,
                  until_time: new Date(end).toISOString(),
                })
                .throwOnError()
            }),
          )}
        >
          <Input
            type="datetime-local"
            required
            label="New expiry (local time)"
            {...register('end')}
          />
          <Button disabled={extend.isPending}>Extend trial</Button>
          <Feedback action={extend} />
        </form>
      )}
    </Card>
  )
}
const bucket = () => getSupabase().storage.from('payment-evidence')
function Upload({
  tenant,
  plan,
  payment,
}: {
  tenant: string
  plan?: Plan
  payment?: string
}) {
  const action = useAction()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<{ proof: FileList }>()
  const [sent, setSent] = useState(false)
  const [requestId] = useState(() => crypto.randomUUID())
  if (sent) return <p role="status">Evidence submitted for review.</p>
  return (
    <form
      className={stack}
      onSubmit={handleSubmit(({ proof }) => {
        const parsed = fileSchema.safeParse(proof[0])
        if (!parsed.success)
          return setError('proof', {
            message: 'Choose a non-empty PDF, JPEG or PNG up to 10 MiB.',
          })
        action.mutate(async () => {
          let id = payment
          if (plan) {
            const { data } = await getSupabase()
              .rpc('start_payment', {
                request_id: requestId,
                tenant,
                option_id: plan.id,
                quoted_at: plan.updated_at,
              })
              .throwOnError()
            id = data
          }
          if (!id) throw Error()
          const { error } = await bucket().upload(
            tenant + '/' + id,
            parsed.data,
          )
          if (error) throw error
          setSent(true)
        })
      })}
    >
      <Input
        label="Evidence · PDF, JPEG or PNG up to 10 MiB"
        type="file"
        accept="application/pdf,image/jpeg,image/png"
        required
        {...register('proof')}
        error={errors.proof?.message}
      />
      <Button disabled={action.isPending}>Submit evidence</Button>
      <Feedback action={action} />
      {action.isError && (
        <p>
          Check payment history before retrying. Reload to finish an incomplete
          upload.
        </p>
      )}
    </form>
  )
}
function Review({ payment: p }: { payment: Payment }) {
  const download = useAction()
  const decide = useAction()
  const [reason, setReason] = useState('')
  const [opened, setOpened] = useState(false)
  function submit(approve: boolean) {
    if (
      !window.confirm(
        approve
          ? 'Approve this payment and activate coverage?'
          : 'Reject this payment?',
      )
    )
      return
    decide.mutate(async () => {
      const { error, data } = await getSupabase().functions.invoke(
        'review-payment',
        { body: { payment_id: p.id, approve, reason } },
      )
      if (error || !data?.ok) throw Error()
    })
  }
  return (
    <div className={stack}>
      <Button
        variant="outline"
        disabled={download.isPending}
        onClick={() =>
          download.mutate(async () => {
            const { data, error } = await bucket().download(
              p.clinic_id + '/' + p.id,
            )
            if (error) throw error
            const link = document.createElement('a')
            link.href = URL.createObjectURL(data)
            link.download = 'evidence-' + p.id
            link.click()
            setTimeout(() => URL.revokeObjectURL(link.href), 60000)
            setOpened(true)
          })
        }
      >
        Download evidence
      </Button>
      {download.isError && (
        <p role="alert">Evidence unavailable. The upload may be incomplete.</p>
      )}
      {p.status === 'pending' && (
        <>
          <Button
            disabled={!opened || decide.isPending || p.amount === null}
            onClick={() => submit(true)}
          >
            Approve payment
          </Button>
          <Input
            label="Reason for rejection"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button
            variant="danger"
            disabled={!reason.trim() || decide.isPending}
            onClick={() => submit(false)}
          >
            Reject payment
          </Button>
          <Feedback action={decide} />
        </>
      )}
    </div>
  )
}
const titles = {
  plans: 'Subscription plans',
  subscriptions: 'Subscriptions',
  payments: 'Payments',
  subscription: 'Subscription',
}
// PostgREST caps responses. Read successive ranges in a deterministic order.
async function allRows<T>(query: {
  range: (
    start: number,
    end: number,
  ) => PromiseLike<{ data: T[] | null; error: unknown }>
}) {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await query.range(rows.length, rows.length + 499)
    if (error || !data) throw Error('Billing unavailable')
    rows.push(...data)
    if (data.length < 500) return rows
  }
}
export function Billing({
  page,
  tenant,
}: {
  page: keyof typeof titles
  tenant?: string
}) {
  const { id } = useAuth()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [interval, setInterval] = useState('monthly')
  const query = useQuery({
    queryKey: ['billing', id, page, tenant],
    gcTime: 0,
    retry: false,
    refetchInterval: 30000,
    queryFn: async () => {
      const db = getSupabase()
      const history = page === 'payments' || page === 'subscription'
      const clinics = db.from('clinics').select('*').order('name')
      const terms = db
        .from('subscriptions')
        .select('*')
        .order('ends_at', { ascending: false })
      const payments = db
        .from('payments')
        .select('*')
        .order('created_at', { ascending: false })
      if (tenant) {
        clinics.eq('id', tenant)
        terms.eq('clinic_id', tenant)
        payments.eq('clinic_id', tenant)
      }
      const [h, t, p, o, e] = await Promise.all([
        page !== 'plans' ? allRows(clinics.order('id')) : null,
        page !== 'plans' ? allRows(terms.order('id')) : null,
        history ? allRows(payments.order('id')) : null,
        page === 'plans' || tenant
          ? allRows(
              db
                .from('subscription_plans')
                .select('*')
                .order('name')
                .order('id'),
            )
          : null,
        tenant ? allRows(db.rpc('uploaded_payments')) : null,
      ])
      return {
        clinics: h ?? [],
        terms: t ?? [],
        payments: p ?? [],
        plans: o ?? [],
        uploaded: e ?? [],
        now: Date.now(),
      }
    },
  })
  const heading = <h1 className="text-3xl">{titles[page]}</h1>
  if (query.isError)
    return (
      <Card>
        {heading}
        <p role="alert">Could not load billing details.</p>
        <Button onClick={() => void query.refetch()}>Retry</Button>
      </Card>
    )
  if (!query.data)
    return (
      <Card>
        {heading}
        <p role="status">Loading billing details…</p>
      </Card>
    )
  const { clinics, terms, payments, plans, uploaded, now } = query.data
  if (page === 'plans')
    return (
      <>
        {heading}
        <p>
          Use a separate named option for each billing interval. Updates apply
          to new submissions.
        </p>
        <PlanForm />
        {plans.map((plan) => (
          <PlanForm key={plan.updated_at + plan.id} plan={plan} />
        ))}
      </>
    )
  const options = plans.filter((p) => p.available && p.term === interval)
  const rows = payments.filter(
    (p) =>
      (!status || status === p.status) &&
      [
        p.id,
        clinics.find((c) => c.id === p.clinic_id)?.name,
        terms.find((t) => t.id === p.subscription_id)?.plan_name,
      ]
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase()),
  )
  return (
    <div className={stack}>
      {heading}
      {page !== 'payments' && (
        <>
          {!clinics.length && <p>No hospitals found.</p>}
          <div className={grid}>
            {clinics.map((c) => {
              const coverage = terms.filter(
                (t) =>
                  t.clinic_id === c.id &&
                  t.status === 'active' &&
                  Date.parse(t.ends_at) > now,
              )
              return (
                <div key={c.id} className={stack}>
                  <Trial clinic={c} admin={!tenant} now={now} />
                  {!coverage.length && <p>No active subscription</p>}
                  {coverage.map((t) => (
                    <Card key={t.id}>
                      <strong>
                        {Date.parse(t.starts_at) > now
                          ? 'Scheduled'
                          : 'Current'}{' '}
                        · {t.plan_name ?? 'Subscription'} {t.billing_term}
                      </strong>
                      <p>
                        {t.currency} {t.price}
                      </p>
                      <p>
                        {when(t.starts_at)} – {when(t.ends_at)}
                      </p>
                      <p>
                        Expires in{' '}
                        {Math.ceil((Date.parse(t.ends_at) - now) / 86400000)}{' '}
                        days
                      </p>
                    </Card>
                  ))}
                </div>
              )
            })}
          </div>
        </>
      )}
      {tenant && (
        <>
          <h2 className="text-xl">Available plans</h2>
          <Select
            label="Billing interval"
            value={interval}
            onChange={(e) => setInterval(e.target.value)}
          >
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
          </Select>
          {!options.length && <p>No options available for this interval.</p>}
          <div className={grid}>
            {options.map((p) => (
              <Card className={stack} key={p.id}>
                <h3 className="text-xl">
                  {p.name} · {p.currency} {p.price}
                </h3>
                <p>{p.description}</p>
                <p>{p.features}</p>
                <strong>Payment instructions</strong>
                <p>{p.instructions}</p>
                <Upload key={p.updated_at} tenant={tenant} plan={p} />
              </Card>
            ))}
          </div>
        </>
      )}
      {page !== 'subscriptions' && (
        <>
          <h2 className="text-xl">Payment history</h2>
          <div className={grid}>
            <Input
              label="Search hospital, plan or payment ID"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select
              label="Verification status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">All payments</option>
              <option value="pending">Pending</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
            </Select>
          </div>
          {!rows.length && <p>No matching payments.</p>}
          <div className={grid}>
            {rows.map((p) => {
              const term = terms.find((t) => t.id === p.subscription_id)
              return (
                <Card className={stack} key={p.id}>
                  <h3 className="text-xl">
                    {clinics.find((c) => c.id === p.clinic_id)?.name} ·{' '}
                    {p.status}
                  </h3>
                  <p>
                    {term?.plan_name} {term?.billing_term} · {p.currency}{' '}
                    {p.amount ?? 'Price unavailable'}
                  </p>
                  <p>
                    {when(p.created_at)} · {p.id}
                  </p>
                  {p.reviewed_at && (
                    <p>
                      Reviewed {when(p.reviewed_at)} {p.rejection_reason}
                    </p>
                  )}
                  {!tenant ? (
                    <Review payment={p} />
                  ) : (
                    p.status === 'pending' &&
                    p.submitted_by === id &&
                    (uploaded.includes(p.id) ? (
                      <p>Evidence received</p>
                    ) : (
                      <Upload tenant={tenant} payment={p.id} />
                    ))
                  )}
                </Card>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
