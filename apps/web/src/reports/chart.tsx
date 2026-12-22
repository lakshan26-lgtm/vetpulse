import { Card, Pagination } from '@vetpulse/ui/components/elements'
import { useState } from 'react'
import { valueText, type Metric } from './model'
const colors = [
  'var(--color-primary)',
  'var(--color-secondary)',
  '#71717a',
  '#a16207',
  '#0f766e',
  '#7c3aed',
]
export function ReportSeries({
  title,
  rows,
}: {
  title: string
  rows: Metric[]
}) {
  const [page, setPage] = useState(1)
  const count = Math.ceil(rows.length / 10)
  const active = Math.min(page, count)
  const visible = rows.slice((active - 1) * 10, active * 10)
  const chart = rows.filter((r) => r.value !== null && r.value >= 0)
  const max = Math.max(1, ...chart.map((r) => r.value ?? 0))
  const total = chart.reduce((s, r) => s + (r.value ?? 0), 0)
  const pie =
    ['Species', 'Age distribution', 'Active billing terms'].includes(title) &&
    chart.length <= colors.length &&
    total > 0
  const trend = /trend|registrations|renewals|Monthly vaccinations/i.test(title)
  const gradient = chart
    .map((row, i) => {
      const from =
        (100 *
          chart.slice(0, i).reduce((sum, item) => sum + (item.value ?? 0), 0)) /
        (total || 1)
      const offset = from + (100 * (row.value ?? 0)) / (total || 1)
      return (colors[i] ?? colors[0]) + ' ' + from + '% ' + offset + '%'
    })
    .join(',')
  return (
    <Card className="min-w-0 space-y-3">
      <h2 className="font-semibold">{title}</h2>
      {pie ? (
        <div
          aria-hidden
          className="mx-auto h-36 w-36 rounded-full p-8"
          style={{ background: 'conic-gradient(' + gradient + ')' }}
        >
          <div className="h-full rounded-full bg-card" />
        </div>
      ) : trend && chart.length > 1 ? (
        <svg
          aria-hidden="true"
          viewBox="0 0 390 100"
          className="max-h-40 w-full text-primary"
        >
          <polyline
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            points={chart
              .map((r, i) =>
                [
                  5 + (i * 380) / (chart.length - 1),
                  95 - (90 * (r.value ?? 0)) / max,
                ].join(','),
              )
              .join(' ')}
          />
          {chart.map((r, i) => (
            <circle
              key={r.label}
              cx={5 + (i * 380) / (chart.length - 1)}
              cy={95 - (90 * (r.value ?? 0)) / max}
              r="3"
              fill="currentColor"
            >
              <title>
                {r.label} · {valueText(r.value)}
              </title>
            </circle>
          ))}
        </svg>
      ) : null}
      <table className="w-full text-sm">
        <caption className="sr-only">{title} chart data</caption>
        <thead>
          <tr>
            <th scope="col" className="text-left">
              Measure
            </th>
            <th scope="col" className="text-right">
              Value
            </th>
          </tr>
        </thead>
        <tbody>
          {visible.map((row) => (
            <tr className="border-t" key={row.label}>
              <th
                scope="row"
                className="py-2 text-left font-normal break-words"
              >
                {pie && (
                  <span
                    aria-hidden
                    className="mr-2 inline-block size-3 rounded-full"
                    style={{ backgroundColor: colors[chart.indexOf(row)] }}
                  />
                )}
                {row.label}
                {!pie &&
                  !trend &&
                  !/revenue/.test(title) &&
                  row.value !== null &&
                  row.value > 0 && (
                    <span
                      aria-hidden
                      title={valueText(row.value)}
                      className="block h-1.5 rounded bg-primary"
                      style={{ width: (100 * row.value) / max + '%' }}
                    />
                  )}
              </th>
              <td className="pl-3 text-right tabular-nums">
                {valueText(row.value)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {count > 1 && (
        <Pagination page={active} total={count} onChange={setPage} />
      )}
    </Card>
  )
}
