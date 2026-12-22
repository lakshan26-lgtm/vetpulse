import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Card,
  Input,
  Select,
  Pagination,
} from '@vetpulse/ui/components/elements'
import { Button } from '@vetpulse/ui/components/button'
import { getSupabase } from '../supabase'
import { useAuth } from '../auth/context'
import { pages } from '../patients/data'
import { ReportSeries } from './chart'
import { downloadReport, printReport } from './export'
import {
  periods,
  reportDates,
  sortMetrics,
  valueText,
  type Period,
  type Metric,
} from './model'

const sections = [
  ['overview', 'Overview'],
  ['patients', 'Patient analytics'],
  ['appointments', 'Appointment analytics'],
  ['clinical', 'Clinical analytics'],
  ['vaccinations', 'Vaccination compliance'],
  ['communication', 'Communication analytics'],
  ['staff', 'Staff activity'],
] as const
type Choice = { id: string; label: string }
type Context = {
  name: string
  zone: string
  role?: string
  vets?: Choice[]
  types?: Choice[]
  species?: string[]
}
const options = (values: Choice[]) =>
  values.map((v) => (
    <option value={v.id} key={v.id}>
      {v.label}
    </option>
  ))
const appointmentStatuses = [
  'SCHEDULED',
  'CONFIRMED',
  'CHECKED_IN',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
]
export default function Reports({ tenant }: { tenant?: string }) {
  const { id } = useAuth()
  const context = useQuery({
    queryKey: ['report-context', id, tenant],
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const response = await getSupabase()
        .rpc('reporting_context', { tenant: tenant ?? null! })
        .throwOnError()
      return response.data as Context
    },
  })
  if (context.isError)
    return (
      <p role="alert">
        Reports are unavailable.{' '}
        <Button variant="outline" onClick={() => void context.refetch()}>
          Retry
        </Button>
      </p>
    )
  return context.data ? (
    <ReportBody
      key={id + ':' + tenant}
      context={context.data}
      tenant={tenant}
    />
  ) : (
    <p role="status">Loading reporting options…</p>
  )
}

function ReportBody({
  context,
  tenant,
}: {
  context: Context
  tenant?: string
}) {
  const { id } = useAuth()
  const [report, section] = useState(tenant ? 'overview' : 'platform')
  const [period, setPeriod] = useState<Period>('Last 30 days')
  const [start, startAt] = useState('')
  const [end, endAt] = useState('')
  const [vet, setVet] = useState('')
  const [species, setSpecies] = useState('')
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [exportError, setExportError] = useState(false)
  const hasDates = report !== 'vaccinations'
  const appointments = ['appointments', 'overview'].includes(report)
  const bySpecies = [
    'patients',
    'clinical',
    'appointments',
    'overview',
  ].includes(report)
  const dates = reportDates(hasDates ? period : 'Today', context.zone)
  const first = hasDates && period === 'Custom date range' ? start : dates[0]
  const last = hasDates && period === 'Custom date range' ? end : dates[1]
  const days = (Date.parse(last) - Date.parse(first)) / 86400000
  const valid = days >= 0 && days <= 365
  const metrics = useQuery({
    queryKey: [
      'report-metrics',
      id,
      tenant,
      report,
      first,
      last,
      appointments && vet,
      bySpecies && species,
      appointments && type,
      appointments && status,
    ],
    enabled: valid,
    gcTime: 0,
    retry: false,
    queryFn: () =>
      pages(
        getSupabase()
          .rpc('report_metrics', {
            tenant: tenant ?? null!,
            report,
            first_day: first,
            last_day: last,
            ...(appointments && vet ? { vet } : {}),
            ...(bySpecies && species ? { species_filter: species } : {}),
            ...(appointments && type ? { appointment_type: type } : {}),
            ...(appointments && status ? { status_filter: status } : {}),
          })
          .order('series')
          .order('label'),
      ).then((rows) => rows.sort(sortMetrics)),
  })
  const schedule = useQuery({
    queryKey: ['report-schedule', id, tenant, page],
    enabled: !!tenant && report === 'vaccinations',
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const { data } = await getSupabase()
        .rpc('report_vaccine_schedule', {
          tenant: tenant!,
          page_size: 11,
          page_offset: (page - 1) * 10,
        })
        .throwOnError()
      return data
    },
  })
  const title =
    sections.find(([key]) => key === report)?.[1] ?? 'Platform analytics'
  const metadata = () => [
    ['Report', title],
    ['Hospital or scope', context.name],
    ['Time zone', context.zone],
    [
      'Reporting period',
      hasDates
        ? first + ' through ' + last
        : 'M12 current snapshot and latest 12 vaccination months',
    ],
    ['Date filter', hasDates ? period : 'Snapshot'],
    ...(appointments
      ? [
          [
            'Veterinarian',
            context.vets?.find((v) => v.id === vet)?.label ?? 'All permitted',
          ],
          [
            'Appointment type',
            context.types?.find((t) => t.id === type)?.label ?? 'All',
          ],
          ['Status', status || 'All'],
        ]
      : []),
    ...(bySpecies ? [['Species', species || 'All']] : []),
    [
      'Generated',
      new Date().toLocaleString(undefined, { timeZone: context.zone }) +
        ' ' +
        context.zone,
    ],
  ]
  const groups = new Map<string, Metric[]>()
  for (const row of metrics.data ?? []) {
    const existing = groups.get(row.series)
    if (existing) existing.push(row)
    else groups.set(row.series, [row])
  }
  const upcoming: Metric[] = (schedule.data ?? []).slice(0, 10).map((row) => ({
    series: 'Upcoming vaccine doses · page ' + page,
    label: [row.due_on, row.species, row.vaccine].join(' · '),
    value: row.doses,
  }))
  const exportRows = [...(metrics.data ?? []), ...upcoming]
  const navigation = sections.filter(([key]) =>
    key === 'clinical'
      ? context.role === 'VET'
      : ['communication', 'staff'].includes(key)
        ? context.role === 'CLINIC_ADMIN'
        : true,
  )
  return (
    <section className="min-w-0 space-y-5">
      <header>
        <h1 className="text-2xl font-bold">
          {tenant ? 'Hospital reports' : 'Platform reports'}
        </h1>
        <p className="text-sm text-muted-foreground">
          {context.name} · {context.zone}
        </p>
      </header>
      {tenant && (
        <Select
          label="Report"
          aria-label="Report"
          value={report}
          onChange={(e) => {
            section(e.target.value)
            setPage(1)
            setExportError(false)
          }}
        >
          {navigation.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {hasDates && (
          <Select
            label="Reporting period"
            aria-label="Reporting period"
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value as Period)
              if (!start) startAt(dates[0])
              if (!end) endAt(dates[1])
            }}
          >
            {periods.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
        )}
        {hasDates && period === 'Custom date range' && (
          <>
            <Input
              type="date"
              label="From"
              value={start}
              onChange={(e) => startAt(e.target.value)}
            />
            <Input
              type="date"
              label="Through"
              value={end}
              onChange={(e) => endAt(e.target.value)}
            />
          </>
        )}
        {bySpecies && (
          <Select
            label="Species"
            aria-label="Species"
            value={species}
            onChange={(e) => setSpecies(e.target.value)}
          >
            <option value="">All species</option>
            {context.species?.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        )}
        {appointments && (
          <>
            <Select
              label="Veterinarian"
              value={vet}
              onChange={(e) => setVet(e.target.value)}
            >
              <option value="">All permitted</option>
              {options(context.vets ?? [])}
            </Select>
            <Select
              label="Appointment type"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="">All types</option>
              {options(context.types ?? [])}
            </Select>
            <Select
              label="Appointment status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">All statuses</option>
              {appointmentStatuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </>
        )}
      </div>
      {!valid ? (
        <p role="alert">Select a valid reporting period of up to 366 days.</p>
      ) : metrics.isError ? (
        <p role="alert">
          Could not load report.{' '}
          <Button variant="outline" onClick={() => void metrics.refetch()}>
            Retry
          </Button>
        </p>
      ) : metrics.isPending ? (
        <p role="status">Calculating report…</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-auto text-xl font-semibold">{title}</h2>
            <Button
              variant="outline"
              disabled={!exportRows.length}
              onClick={() => downloadReport(metadata(), exportRows)}
            >
              Export CSV
            </Button>
            <Button
              variant="outline"
              disabled={!exportRows.length}
              onClick={() =>
                setExportError(!printReport(metadata(), exportRows))
              }
            >
              Print or save PDF
            </Button>
          </div>
          {exportError && (
            <p role="alert">Allow pop-ups to open the printable report.</p>
          )}
          <p className="text-sm text-muted-foreground">
            {hasDates
              ? first + ' through ' + last
              : 'Current compliance and latest recorded vaccination months'}
          </p>
          {report === 'platform' && (
            <p className="text-sm text-muted-foreground">
              Trial, subscription and recurring revenue figures are current
              snapshots. Verified revenue and renewals use the selected dates.
              Each currency is shown separately.
            </p>
          )}
          {report === 'communication' && (
            <p className="text-sm text-muted-foreground">
              Mock deliveries are simulated. Mixed mock and live response times
              are labeled separately from notification delivery rates.
            </p>
          )}
          {report === 'clinical' && (
            <p className="text-sm text-muted-foreground">
              Your own consultations only. A diagnosis appears after it has been
              recorded for at least three consultations in this period.
            </p>
          )}
          {metrics.data?.length === 0 && (
            <p>No report data matches your selection.</p>
          )}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {groups.get('Summary')?.map((row) => (
              <Card key={row.label} className="min-w-0">
                <h3 className="text-sm text-muted-foreground">{row.label}</h3>
                <p className="text-xl font-bold tabular-nums">
                  {valueText(row.value)}
                </p>
              </Card>
            ))}
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            {[...groups]
              .filter(([group]) => group !== 'Summary')
              .map(([group, rows]) => (
                <ReportSeries
                  key={group + report + first + last}
                  title={group}
                  rows={rows ?? []}
                />
              ))}
          </div>
          {report === 'vaccinations' && (
            <section aria-label="Upcoming vaccination schedules">
              {schedule.isError ? (
                <p role="alert">Upcoming schedule unavailable.</p>
              ) : schedule.isPending ? (
                <p role="status">Loading schedules…</p>
              ) : upcoming.length ? (
                <>
                  <ReportSeries
                    key={page}
                    title="Upcoming doses by date, species and vaccine"
                    rows={upcoming}
                  />
                  <Pagination
                    page={page}
                    total={page + ((schedule.data?.length ?? 0) === 11 ? 1 : 0)}
                    onChange={setPage}
                  />
                </>
              ) : (
                <p>No upcoming vaccination schedules on this page.</p>
              )}
              <p className="text-sm text-muted-foreground">
                Exports include the current schedule page.
              </p>
            </section>
          )}
        </>
      )}
    </section>
  )
}
