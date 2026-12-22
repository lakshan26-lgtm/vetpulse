import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  ReceiptText,
  RefreshCw,
  type LucideIcon,
} from 'lucide-react'
import { Card, DataTable, State } from '@vetpulse/ui/components/elements'
import { Button } from '@vetpulse/ui/components/button'
import { dashboardSchema, type DashboardData } from '@vetpulse/validation'
import { getSupabase } from '../supabase'
import { useAuth } from '../auth/context'
import { Report, reportData, HospitalLink, date, linkStyle } from './shared'

function Metric({
  title,
  value,
  icon: Icon,
}: {
  title: string
  value: number
  icon: LucideIcon
}) {
  return (
    <Card className="flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-2 text-sm font-medium text-muted-foreground">
        {title}
        <Icon aria-hidden size={19} className="shrink-0 text-primary" />
      </div>
      <strong className="font-display text-4xl tabular-nums">
        {value.toLocaleString()}
      </strong>
    </Card>
  )
}
function Distribution({ data: d }: { data: DashboardData }) {
  const split = d.total ? (100 * d.subscribed) / d.total : 0
  const active = d.total ? (100 * d.active) / d.total : 0
  const groups = [
    ['Subscribed', d.subscribed, 'bg-primary'],
    ['Trial only', d.active - d.subscribed, 'bg-secondary'],
    ['Read-only', d.total - d.active, 'bg-border'],
  ] as const
  return (
    <Card>
      <h2>Hospital access</h2>
      <div className="mt-6 flex flex-wrap items-center justify-evenly gap-5">
        <div
          aria-hidden
          className="grid size-36 place-items-center rounded-full"
          style={{
            background: d.total
              ? 'conic-gradient(var(--color-primary) ' +
                split +
                '%, var(--color-secondary) 0 ' +
                active +
                '%, var(--color-border) 0)'
              : 'var(--color-line)',
          }}
        >
          <div className="grid size-28 place-content-center rounded-full bg-card text-center">
            <strong className="font-display text-3xl">
              {d.total ? Math.round(active) + '%' : '—'}
            </strong>
            <span className="text-xs text-muted-foreground">Active</span>
          </div>
        </div>
        <dl className="grid flex-1 gap-4 text-sm">
          {groups.map(([label, n, color]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="flex items-center gap-2">
                <span className={'size-2.5 rounded-full ' + color} />
                {label}
              </dt>
              <dd className="font-semibold">{n}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  )
}
function Trials({ data: d }: { data: DashboardData }) {
  return (
    <Card>
      <h2>Trial periods</h2>
      <div className="mt-6 space-y-5">
        {[
          ['Active trials', d.trials],
          ['Expired trials', d.expired],
          ['Scheduled', d.total - d.expired - d.trials],
        ].map(([name, n]) => (
          <div key={name}>
            <div className="mb-2 flex justify-between text-sm">
              <span>{name}</span>
              <strong>{n}</strong>
            </div>
            <div aria-hidden className="h-2 rounded-full bg-muted">
              <div
                className={
                  'h-full rounded-full ' +
                  (name === 'Expired trials' ? 'bg-secondary' : 'bg-primary')
                }
                style={{
                  width: (d.total ? (Number(n) * 100) / d.total : 0) + '%',
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}
const actions: Record<string, string> = {
  INSERT: 'Created',
  UPDATE: 'Updated',
  DELETE: 'Deleted',
  VIEW: 'Viewed',
}
export function Dashboard() {
  const { id } = useAuth()
  const query = useQuery({
    queryKey: ['platform', id, 'dashboard'],
    queryFn: async () =>
      dashboardSchema.parse(
        reportData(await getSupabase().rpc('platform_dashboard')),
      ),
    retry: false,
    gcTime: 0,
    refetchInterval: 60000,
  })
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl sm:text-4xl">Dashboard</h1>
          {query.data && !query.isError && (
            <p className="mt-1 text-sm text-muted-foreground">
              Updated {new Date(query.data.as_of).toLocaleString()}
            </p>
          )}
        </div>
        <Button
          variant="outline"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          <RefreshCw size={16} />
          Refresh
        </Button>
      </div>
      <Report query={query}>
        {(d) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Metric
                title="Total hospitals"
                value={d.total}
                icon={Building2}
              />
              <Metric
                title="Active hospitals"
                value={d.active}
                icon={CheckCircle2}
              />
              <Metric
                title="Active paid subscriptions"
                value={d.paid}
                icon={CreditCard}
              />
              <Metric
                title="Pending payments"
                value={d.pending}
                icon={ReceiptText}
              />
            </div>
            <div className="grid gap-5 md:grid-cols-2">
              <Distribution data={d} />
              <Trials data={d} />
            </div>
            <Card className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2>Verified subscription revenue</h2>
                <p className="text-sm text-muted-foreground">
                  All time · Grouped by currency
                </p>
              </div>
              <div className="grid gap-2">
                {d.revenue.map((r) => (
                  <strong
                    key={r.currency}
                    className="text-2xl text-primary wrap-anywhere"
                  >
                    {r.currency} {r.total}
                  </strong>
                ))}
                {!d.revenue.length && !d.unpriced && (
                  <p>No verified payments</p>
                )}
                {d.unpriced > 0 && (
                  <p className="text-sm text-destructive">
                    {d.unpriced} verified payments missing amounts. Totals are
                    incomplete.
                  </p>
                )}
              </div>
            </Card>
            <div className="grid gap-5 xl:grid-cols-2">
              <Card className="min-w-0">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <h2>Recent registrations</h2>
                  <Link
                    className={
                      linkStyle + ' inline-flex items-center gap-1 text-sm'
                    }
                    to="/platform/hospitals"
                  >
                    View all <ArrowRight size={16} />
                  </Link>
                </div>
                {d.recent.length ? (
                  <DataTable
                    caption="Recent hospital registrations"
                    rows={d.recent}
                    rowKey={(r) => r.id}
                    columns={{
                      Hospital: (r) => <HospitalLink {...r} />,
                      Registered: (r) => date(r.created_at),
                    }}
                  />
                ) : (
                  <State title="No hospitals registered" />
                )}
              </Card>
              <Card className="min-w-0">
                <h2 className="mb-4">Upcoming expirations</h2>
                {d.expiring.length ? (
                  <DataTable
                    caption="Upcoming subscription expirations"
                    rows={d.expiring}
                    rowKey={(r) => r.id}
                    columns={{
                      Hospital: (r) => (
                        <HospitalLink id={r.clinic_id} name={r.name} />
                      ),
                      Expires: (r) => date(r.ends_at),
                    }}
                  />
                ) : (
                  <State title="No subscriptions expiring" />
                )}
              </Card>
            </div>
            <Card className="min-w-0">
              <h2 className="mb-4">Recent administrative activity</h2>
              {d.activity.length ? (
                <DataTable
                  caption="Recent administrative activity"
                  rows={d.activity}
                  rowKey={(r) => r.id}
                  columns={{
                    Event: (r) =>
                      (actions[r.action] ?? r.action) +
                      ' · ' +
                      r.resource.replaceAll('_', ' '),
                    Hospital: (r) => (
                      <span className="wrap-anywhere">
                        {r.hospital ?? 'Platform'}
                      </span>
                    ),
                    Time: (r) => new Date(r.at).toLocaleString(),
                  }}
                />
              ) : (
                <State title="No recent activity" />
              )}
            </Card>
          </>
        )}
      </Report>
    </>
  )
}
