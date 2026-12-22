import { Card, DataTable } from '@vetpulse/ui/components/elements'
import { useCompliance, numberLabel } from './data'

export function Compliance({
  tenant,
  compact = false,
}: {
  tenant: string
  compact?: boolean
}) {
  const q = useCompliance(tenant)
  if (q.isError) return <p role="alert">Vaccination statistics unavailable.</p>
  if (!q.data) return <p role="status">Loading vaccination statistics…</p>
  const d = q.data
  const counts = compact
    ? {
        'Patients with upcoming vaccinations': d.upcoming,
        'Patients with overdue vaccinations': d.overdue,
        'Vaccinations due today': d.today,
      }
    : {
        'Eligible patients': d.eligible,
        'Up-to-date patients': d.current,
        'Patients with upcoming vaccinations': d.upcoming,
        'Patients with overdue vaccinations': d.overdue,
        'Due today': d.today,
        'Due in 7 days': d.within7,
        'Due in 14 days': d.within14,
        'Due in 30 days': d.within30,
        Compliance: numberLabel(d.current, d.eligible),
      }
  return (
    <section className="grid gap-4">
      <h2 className="text-xl">Vaccination compliance</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {Object.entries(counts).map(([label, n]) => (
          <Card key={label}>
            <strong className="block text-xl">{n}</strong>
            {label}
          </Card>
        ))}
      </div>
      {!compact && (
        <>
          <p>
            Eligible patients have at least one applicable schedule. Patients
            with a vaccination due today or overdue are excluded from the
            up-to-date count. Due windows are cumulative and start tomorrow.
          </p>
          <h3>Compliance by species</h3>
          {d.species.length ? (
            <DataTable
              caption="Vaccination compliance by species"
              rows={d.species}
              rowKey={(s) => s.name}
              columns={{
                Species: (s) => s.name,
                Eligible: (s) => s.eligible,
                'Up to date': (s) => numberLabel(s.current, s.eligible),
              }}
            />
          ) : (
            <p>No eligible patients.</p>
          )}
          <h3>Monthly administrations</h3>
          {!d.months.length && <p>No administrations recorded.</p>}
          {d.months.map((m) => (
            <div key={m.month} className="flex flex-wrap items-center gap-3">
              {m.month}
              <progress
                aria-label={'Administrations ' + m.month}
                value={m.total}
                max={Math.max(...d.months.map((i) => i.total))}
                className="accent-primary"
              />
              {m.total}
            </div>
          ))}
        </>
      )}
    </section>
  )
}
