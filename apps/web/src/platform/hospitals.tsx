import { useQuery } from '@tanstack/react-query'
import { Link, useParams, useSearchParams } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import {
  Card,
  DataTable,
  Input,
  Pagination,
  Select,
  State,
} from '@vetpulse/ui/components/elements'
import { Button } from '@vetpulse/ui/components/button'
import { detailSchema, directorySchema } from '@vetpulse/validation'
import { getSupabase } from '../supabase'
import { useAuth } from '../auth/context'
import { InviteAdministrator, OnboardHospital } from './onboard'
import {
  Report,
  reportData,
  HospitalLink,
  AccessBadge,
  date,
  linkStyle,
} from './shared'

export function Hospitals() {
  const { id } = useAuth()
  const [params, setParams] = useSearchParams()
  const page = Number(params.get('page')) || 1
  const args = {
    search_text: params.get('q') ?? '',
    state_filter: params.get('status') ?? 'all',
    sort_by: params.get('sort') ?? 'newest',
    page_number: page,
  }
  function change(field: string, value: string) {
    // Rapid edits may arrive before the previous navigation has rendered.
    const next = new URLSearchParams(window.location.search)
    next.delete('page')
    if (value) next.set(field, value)
    else next.delete(field)
    setParams(next, { replace: true })
  }
  const query = useQuery({
    queryKey: ['platform', id, 'directory', args],
    queryFn: async ({ signal }) =>
      directorySchema.parse(
        reportData(
          await getSupabase()
            .rpc('platform_hospitals', args)
            .abortSignal(signal),
        ),
      ),
    retry: false,
    gcTime: 0,
  })
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl sm:text-4xl">Hospitals</h1>
        <div className="flex flex-wrap gap-2">
          <InviteAdministrator />
          <OnboardHospital />
        </div>
      </div>
      <Card className="min-w-0 space-y-6">
        <div className="grid gap-4 md:grid-cols-[2fr_1fr_1fr]">
          <Input
            label="Search hospitals"
            type="search"
            placeholder="Hospital name or ID"
            maxLength={150}
            value={args.search_text}
            onChange={(e) => change('q', e.target.value)}
          />
          <Select
            label="Status"
            value={args.state_filter}
            onChange={(e) => change('status', e.target.value)}
          >
            <option value="all">All hospitals</option>
            <option value="trial">Trial only</option>
            <option value="subscription">Subscribed</option>
            <option value="read_only">Read-only</option>
            <option value="expired">Trial expired</option>
          </Select>
          <Select
            label="Sort by"
            value={args.sort_by}
            onChange={(e) => change('sort', e.target.value)}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name">Name A–Z</option>
            <option value="name_desc">Name Z–A</option>
            <option value="trial_end">Trial end</option>
          </Select>
        </div>
        <Report query={query}>
          {(d) =>
            d.items.length ? (
              <>
                <p role="status" className="text-sm text-muted-foreground">
                  {d.total} {d.total === 1 ? 'hospital' : 'hospitals'}
                </p>
                <div className="hidden md:block">
                  <DataTable
                    caption="Hospital directory"
                    rows={d.items}
                    rowKey={(h) => h.id}
                    columns={{
                      Hospital: (h) => <HospitalLink {...h} />,
                      Access: (h) => <AccessBadge status={h.access} />,
                      Registered: (h) => date(h.created_at),
                      'Trial ends': (h) => date(h.trial_end),
                      Plan: (h) => h.plan ?? 'None active',
                    }}
                  />
                </div>
                <ul className="divide-y divide-line md:hidden">
                  {d.items.map((h) => (
                    <li
                      key={h.id}
                      className="grid justify-items-start gap-2 py-4"
                    >
                      <HospitalLink {...h} />
                      <AccessBadge status={h.access} />
                      <span className="text-sm text-muted-foreground">
                        Registered {date(h.created_at)}
                      </span>
                    </li>
                  ))}
                </ul>
                <Pagination
                  page={page}
                  total={Math.ceil(d.total / 10)}
                  onChange={(n) => change('page', String(n))}
                />
              </>
            ) : (
              <State title="No hospitals found">
                <Button variant="outline" onClick={() => setParams({})}>
                  Clear filters
                </Button>
              </State>
            )
          }
        </Report>
      </Card>
    </>
  )
}

export function HospitalDetails() {
  const { id } = useAuth()
  const { hospitalId = '' } = useParams()
  const query = useQuery({
    queryKey: ['platform', id, 'hospital', hospitalId],
    queryFn: async () => {
      if (!/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(hospitalId))
        return null
      return detailSchema.parse(
        reportData(
          await getSupabase().rpc('platform_hospital', {
            hospital_id: hospitalId,
          }),
        ),
      )
    },
    refetchOnWindowFocus: false,
    retry: false,
    gcTime: 0,
  })
  return (
    <>
      <Link
        className={linkStyle + ' flex items-center gap-2'}
        to="/platform/hospitals"
      >
        <ArrowLeft size={18} />
        All hospitals
      </Link>
      <Report query={query}>
        {(h) =>
          !h ? (
            <State title="Hospital not found" />
          ) : (
            <>
              <div className="space-y-3">
                <h1 className="text-3xl wrap-anywhere">{h.name}</h1>
                <AccessBadge status={h.access} />
                <p className="text-sm text-muted-foreground">
                  Registered {date(h.created_at)}
                </p>
              </div>
              <div className="grid gap-5 md:grid-cols-2">
                <Card>
                  <h2>Hospital administrators</h2>
                  <ul className="mt-4 grid gap-2">
                    {h.admins.map((name, i) => (
                      <li key={i} className="wrap-anywhere">
                        {name}
                      </li>
                    ))}
                  </ul>
                  {!h.admins.length && <p>No active administrators</p>}
                </Card>
                <Card>
                  <h2>Trial period</h2>
                  <p className="mt-4 capitalize">{h.trial}</p>
                  <p className="text-sm text-muted-foreground">
                    {date(h.trial_start)} – {date(h.trial_end)}
                  </p>
                </Card>
              </div>
              <Card className="min-w-0">
                <h2 className="mb-4">Subscriptions</h2>
                {h.subscriptions.length ? (
                  <DataTable
                    caption="Hospital subscriptions"
                    rows={h.subscriptions}
                    rowKey={(s) => s.id}
                    columns={{
                      Plan: (s) => s.plan,
                      Term: (s) => s.term,
                      Status: (s) => s.status,
                      Starts: (s) => date(s.starts_at),
                      Ends: (s) => date(s.ends_at),
                    }}
                  />
                ) : (
                  <State title="No subscriptions" />
                )}
              </Card>
            </>
          )
        }
      </Report>
    </>
  )
}
