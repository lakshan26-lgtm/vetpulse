import { useUnread } from '../inbox/data'
import { Compliance } from '../vaccinations/compliance'
import { ScheduleSummary } from '../calendar/summary'
import { useState } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import {
  ChartPie,
  ClipboardPlus,
  Mail,
  PawPrint,
  Stethoscope,
  Syringe,
  UserPlus,
  Users,
  CalendarPlus,
  UserRoundPlus,
  Clock3,
  ArrowRight,
} from 'lucide-react'
import { Badge, Card, Skeleton } from '@vetpulse/ui/components/elements'
import { Button } from '@vetpulse/ui/components/button'
import { clinicDashboardSchema } from '@vetpulse/validation'
import type { Access } from '../auth/permissions'
import { getSupabase, isDemo } from '../supabase'
import pets from '../pets.svg'

const metrics = [
  ['Registered pets', PawPrint],
  ['Pet owners', Users],
  ['Unread messages', Mail],
] as const
const actions = [
  ['Register pet', PawPrint],
  ['Register pet owner', UserRoundPlus],
  ['Book appointment', CalendarPlus],
  ['Record vaccination', Syringe],
  ['Invite staff member', UserPlus],
] as const
const widgets = [
  [
    'Recent patient registrations',
    ClipboardPlus,
    'No active patient registrations.',
  ],
  ['Patient species distribution', ChartPie, 'No species recorded.'],
] as const
const topics = {
  clinics: 'Hospital',
  clinic_settings: 'Hospital settings',
  payments: 'Payment',
  subscriptions: 'Subscription',
}
const verbs = { INSERT: 'created', UPDATE: 'updated', DELETE: 'removed' }
function HospitalLogo({
  clinic,
  available,
}: {
  clinic: Access
  available: boolean
}) {
  const { data } = useQuery({
    queryKey: ['logo', clinic.clinic_id],
    enabled: available,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .storage.from('hospital-logos')
        .download(clinic.clinic_id + '/logo.png')
      if (error) throw error
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(data)
      })
    },
  })
  const src = data
  const [failed, setFailed] = useState(false)
  return src && available && !failed ? (
    <img
      className="size-12 rounded-xl bg-card object-contain"
      alt={clinic.hospital + ' logo'}
      src={src}
      onError={() => setFailed(true)}
    />
  ) : (
    <span
      aria-hidden
      className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary font-bold text-primary-foreground"
    >
      {clinic.hospital
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase()}
    </span>
  )
}
export default function Dashboard({ clinic }: { clinic: Access }) {
  const unread = useUnread(clinic.clinic_id)
  const admin = clinic.staff_role === 'CLINIC_ADMIN'
  const query = useQuery({
    queryKey: ['clinic-dashboard', clinic.clinic_id, clinic.staff_role],
    retry: false,
    gcTime: 0,
    refetchInterval: 30000,
    queryFn: async ({ signal }) => {
      const { data } = await getSupabase()
        .rpc('clinic_dashboard', { tenant: clinic.clinic_id })
        .abortSignal(signal)
        .throwOnError()
      return clinicDashboardSchema.parse(data)
    },
  })
  const summary = query.isError ? undefined : query.data
  const now = new Date()
  const active =
    clinic.entitlement === 'trial' || clinic.entitlement === 'subscription'
  return (
    <div className="grid min-w-0 grid-cols-1 gap-5 [overflow-wrap:anywhere]">
      <Card className="relative flex items-center justify-between gap-4 overflow-hidden bg-gradient-to-r from-card to-muted">
        <div className="grid min-w-0 gap-3">
          <div className="flex items-center gap-3">
            <HospitalLogo clinic={clinic} available={!!summary?.has_logo} />
            <div>
              <p className="font-bold">{clinic.hospital}</p>
              <time
                className="text-sm text-muted-foreground"
                dateTime={now.toISOString()}
              >
                {now.toLocaleDateString(undefined, { dateStyle: 'full' })}
              </time>
            </div>
          </div>
          <h1 className="text-2xl sm:text-3xl">
            Welcome, {clinic.display_name}
          </h1>
        </div>
        <img
          alt=""
          src={pets}
          className="hidden w-44 self-end sm:block lg:w-52 -mb-6"
        />
      </Card>
      {!isDemo && (
        <section
          aria-label="Subscription status"
          className="flex flex-wrap items-center gap-3 rounded-panel border border-line bg-muted p-4 text-sm"
        >
          <Badge>
            {!active
              ? 'Read-only'
              : clinic.entitlement === 'trial'
                ? 'Active trial'
                : 'Active subscription'}
          </Badge>
          {summary && (
            <span>
              {summary.trial_days} trial{' '}
              {summary.trial_days === 1 ? 'day' : 'days'} remaining
            </span>
          )}
          {active ? (
            <span>
              Expires {new Date(clinic.expires_at).toLocaleString()}. Access may
              become read-only.
            </span>
          ) : (
            <span>
              No active trial or subscription. Hospital changes are restricted.
            </span>
          )}
          {admin && (
            <Link
              to="/clinic/subscription"
              className="inline-flex min-h-11 items-center gap-2 font-bold text-primary underline"
            >
              Manage subscription <ArrowRight size={16} />
            </Link>
          )}
        </section>
      )}
      {query.isError && (
        <div role="alert">
          Hospital overview unavailable.{' '}
          <Button variant="outline" onClick={() => void query.refetch()}>
            Retry
          </Button>
        </div>
      )}
      <section className="grid gap-3">
        <h2 className="text-xl">Hospital overview</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Card className="flex flex-col items-start gap-2 bg-primary p-4 text-primary-foreground sm:p-4">
            <Stethoscope aria-hidden />
            <strong className="text-2xl">
              {query.isPending ? <Skeleton /> : (summary?.vets ?? '—')}
            </strong>
            <span className="text-sm">Active veterinarians</span>
          </Card>
          {metrics.map(([name, Icon]) => (
            <Card
              key={name}
              className="flex flex-col items-start gap-2 p-4 sm:p-4"
            >
              <Icon className="text-primary" aria-hidden />
              <span className="text-sm font-semibold">{name}</span>
              {name === 'Unread messages' ? (
                <strong className="text-xl">
                  {unread.data?.length ?? '—'}
                </strong>
              ) : name === 'Registered pets' || name === 'Pet owners' ? (
                <strong className="text-xl">
                  {(name === 'Registered pets'
                    ? summary?.patients
                    : summary?.owners) ?? '—'}
                </strong>
              ) : (
                <span className="mt-auto text-xs text-muted-foreground">
                  Coming soon
                </span>
              )}
            </Card>
          ))}
        </div>
      </section>
      <Compliance tenant={clinic.clinic_id} compact />
      <ScheduleSummary tenant={clinic.clinic_id} />
      <Card>
        <h2 className="text-xl">Quick actions</h2>
        <p className="my-3 text-sm text-muted-foreground">
          {isDemo
            ? 'Add a sample staff member or edit existing users in Staff Management.'
            : 'Unavailable actions are disabled.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {actions
            .filter(([name]) => !isDemo || name === 'Invite staff member')
            .map(([name, Icon]) =>
              [
                'Book appointment',
                'Register pet',
                'Register pet owner',
                'Invite staff member',
              ].includes(name) &&
              admin &&
              active ? (
                <Link
                  key={name}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground"
                  to={
                    name === 'Book appointment'
                      ? '/clinic/appointments?book=1'
                      : name === 'Register pet'
                        ? '/clinic/pets?register=1'
                        : name === 'Register pet owner'
                          ? '/clinic/owners?register=1'
                          : '/clinic/staff?invite'
                  }
                >
                  <Icon size={16} />
                  {isDemo ? 'Add user' : name}
                </Link>
              ) : (
                <Button
                  disabled
                  variant="outline"
                  key={name}
                  className="gap-2 px-3"
                >
                  <Icon size={16} />
                  {name}
                </Button>
              ),
            )}
        </div>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {admin && (
          <Card>
            <h2 className="mb-3 text-lg">Recent hospital activities</h2>
            {query.isPending ? (
              <Skeleton />
            ) : !summary ? (
              <p>Activity unavailable.</p>
            ) : summary.activity?.length ? (
              <ul className="divide-y divide-line">
                {summary.activity.map(({ topic, action, at }, i) => (
                  <li
                    key={at + i}
                    className="flex flex-wrap items-center gap-2 py-2 text-sm"
                  >
                    <Clock3 size={16} aria-hidden />
                    {topics[topic]} {verbs[action]}
                    <time
                      className="ml-auto text-xs text-muted-foreground"
                      dateTime={at}
                    >
                      {new Date(at).toLocaleString()}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No recent hospital activity.</p>
            )}
          </Card>
        )}
        {widgets.map(([title, Icon, message]) => (
          <Card key={title}>
            <Icon aria-hidden className="mb-3 text-primary" />
            <h2 className="text-lg">{title}</h2>
            <div className="mt-2 grid gap-2 text-sm text-muted-foreground">
              {title === 'Recent patient registrations'
                ? summary?.recent_patients?.map((p) => (
                    <Link
                      className="text-primary underline"
                      key={p.id}
                      to={'/clinic/pets/' + p.id}
                    >
                      {p.name} · {p.species}
                    </Link>
                  )) || 'Registration data unavailable.'
                : title === 'Patient species distribution'
                  ? summary?.distribution?.map((s) => (
                      <p key={s.species}>
                        {s.species} · {s.total}
                      </p>
                    )) || 'Species data unavailable.'
                  : message}
              {((title === 'Recent patient registrations' &&
                summary?.recent_patients?.length === 0) ||
                (title === 'Patient species distribution' &&
                  summary?.distribution?.length === 0)) &&
                message}
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}
