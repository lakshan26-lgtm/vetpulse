export const periods = [
  'Today',
  'Last 7 days',
  'Last 30 days',
  'This month',
  'Last month',
  'This year',
  'Custom date range',
] as const
export type Period = (typeof periods)[number]
export type Metric = { series: string; label: string; value: number | null }
const iso = (day: Date) => day.toISOString().slice(0, 10)
export function reportDates(period: Period, zone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: zone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(now)
  const part = (name: string) =>
    Number(parts.find((p) => p.type === name)?.value)
  const year = part('year'),
    month = part('month') - 1,
    day = part('day')
  const date = (m: number, d: number) => new Date(Date.UTC(year, m, d))
  const start =
    period === 'Last 7 days'
      ? date(month, day - 6)
      : period === 'Last 30 days'
        ? date(month, day - 29)
        : period === 'This month'
          ? date(month, 1)
          : period === 'Last month'
            ? date(month - 1, 1)
            : period === 'This year'
              ? date(0, 1)
              : date(month, day)
  return [
    iso(start),
    iso(period === 'Last month' ? date(month, 0) : date(month, day)),
  ] as const
}
export const sortMetrics = (a: Metric, b: Metric) =>
  a.series.localeCompare(b.series) || a.label.localeCompare(b.label)
export const valueText = (value: number | null) =>
  value === null
    ? 'Unavailable'
    : new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(
        value,
      )
export function reportCsv(metadata: string[][], rows: Metric[]) {
  const cell = (value: string | number) =>
    '"' +
    (typeof value === 'string' && /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(value)
      ? "'" + value
      : String(value)
    ).replaceAll('"', '""') +
    '"'
  return [
    ...metadata,
    [],
    ['Series', 'Measure', 'Value'],
    ...rows.map((r) => [r.series, r.label, r.value ?? '']),
  ]
    .map((r) => r.map(cell).join(','))
    .join('\r\n')
}
