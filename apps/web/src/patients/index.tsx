import { useState } from 'react'
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
  useLocation,
} from 'react-router'
import {
  Card,
  DataTable,
  Input,
  Pagination,
  Select,
} from '@vetpulse/ui/components/elements'
import { Button } from '@vetpulse/ui/components/button'
import {
  useDirectory,
  useRecord,
  display,
  type Directory,
  type Kind,
} from './data'
import { Editor } from './editor'
import { Profile, link } from './profile'
import { Photo } from './photo'
const route = (kind: Kind) =>
  kind === 'pet' ? '/clinic/pets' : '/clinic/owners'
type Item = Directory['pets'][number] | Directory['owners'][number]
function Listing({
  directory,
  kind,
  write,
}: {
  directory: Directory
  kind: Kind
  write: boolean
}) {
  const pet = kind === 'pet'
  const [page, setPage] = useState(1)
  const [q, search] = useState('')
  const [sort, setSort] = useState('recent')
  const [filter, setFilter] = useState('active')
  const [species, setSpecies] = useState('')
  const [cards, setCards] = useState(false)
  const items: Item[] = pet ? directory.pets : directory.owners
  const matches = items.filter(
    (i) =>
      (filter === 'all' || i.archived === (filter === 'archived')) &&
      (!species || ('species' in i && i.species === species)) &&
      [
        display(i),
        i.id,
        ...('name' in i
          ? [i.breed, i.microchip, i.species, i.patient_status]
          : [i.email, i.telephone]),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  )
  matches.sort((a, b) =>
    sort === 'recent'
      ? b.created_at.localeCompare(a.created_at)
      : display(a).localeCompare(display(b)) * (sort === 'asc' ? 1 : -1),
  )
  const pages = Math.ceil(matches.length / 10)
  const current = Math.min(page, pages)
  const rows = matches.slice((current - 1) * 10, current * 10)
  const title = (item: Item) => (
    <Link className={link} to={route(kind) + '/' + item.id}>
      {display(item)}
    </Link>
  )
  const details = (item: Item) =>
    'species' in item
      ? [item.species, item.breed, item.patient_status]
          .filter(Boolean)
          .join(' · ')
      : [item.telephone, item.email].filter(Boolean).join(' · ')
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">{pet ? 'Pets' : 'Pet Owners'}</h1>
        {write && (
          <Link
            to="?register=1"
            className="rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground"
          >
            Register {pet ? 'pet' : 'pet owner'}
          </Link>
        )}
      </div>
      <div
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        onChange={() => setPage(1)}
      >
        <Input
          type="search"
          label={pet ? 'Search pets' : 'Search owners'}
          value={q}
          onChange={(e) => search(e.target.value)}
          placeholder={
            pet ? 'Name, ID, breed or chip' : 'Name, ID, email or phone'
          }
        />
        <Select
          label="Record status"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="active">Active</option>
          <option value="archived">Archived</option>
          <option value="all">All records</option>
        </Select>
        <Select
          label="Sort by"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          <option value="recent">Newest first</option>
          <option value="asc">Name A–Z</option>
          <option value="desc">Name Z–A</option>
        </Select>
        {pet && (
          <Select
            label="Species"
            value={species}
            onChange={(e) => setSpecies(e.target.value)}
          >
            <option value="">All species</option>
            {[...new Set(directory.pets.map((p) => p.species))]
              .sort()
              .map((v) => (
                <option key={v}>{v}</option>
              ))}
          </Select>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status">{matches.length} records</p>
        {pet && (
          <Button variant="outline" onClick={() => setCards(!cards)}>
            {cards ? 'Table view' : 'Card view'}
          </Button>
        )}
      </div>
      {!rows.length ? (
        <p>
          {items.length
            ? 'No matching records. Try another search or filter.'
            : 'No registrations yet.'}
        </p>
      ) : cards ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((i) => (
            <Card key={i.id} className="grid gap-2">
              <Photo kind={kind} path={i.photo} />
              {title(i)}
              <p>{details(i)}</p>
              <p className="text-sm">
                {i.archived ? 'Archived' : 'Active'} · {i.id}
              </p>
            </Card>
          ))}
        </div>
      ) : (
        <DataTable
          caption={pet ? 'Patients' : 'Owners'}
          rows={rows}
          rowKey={(i) => i.id}
          columns={{
            Name: (i) => (
              <div className="min-w-36">
                {title(i)}
                <p className="text-xs text-muted-foreground">{i.id}</p>
              </div>
            ),
            Details: details,
            Status: (i) => (i.archived ? 'Archived' : 'Active'),
            Registered: (i) => new Date(i.created_at).toLocaleDateString(),
          }}
        />
      )}
      {pages > 1 && (
        <Pagination page={current} total={pages} onChange={setPage} />
      )}
    </>
  )
}
export default function Patients({
  tenant,
  kind,
  write,
}: {
  tenant: string
  kind: Kind
  write: boolean
}) {
  const { recordId } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { state } = useLocation()
  const directory = useDirectory(tenant)
  const record = useRecord(tenant, kind, recordId)
  const row = record.data
  const editor =
    write &&
    (recordId ? params.has('edit') && !row?.archived : params.has('register'))
  const base = route(kind)
  if (directory.isError || record.isError)
    return (
      <div role="alert">
        Record unavailable. Check the hospital and your permissions.{' '}
        <Button
          onClick={() => {
            void directory.refetch()
            if (recordId) void record.refetch()
          }}
        >
          Retry
        </Button>{' '}
        <Link className={link} to={base}>
          Return to directory
        </Link>
      </div>
    )
  if (!directory.data || (recordId && !row))
    return <p role="status">Loading directory…</p>
  const owner = directory.data.owners.find(
    (o) => !o.archived && o.id === params.get('owner'),
  )
  return (
    <div className="grid min-w-0 grid-cols-1 gap-5 [overflow-wrap:anywhere]">
      {recordId && (
        <Link className={link} to={base}>
          Back to {kind === 'pet' ? 'pets' : 'pet owners'}
        </Link>
      )}
      {state?.saved && <p role="status">Record saved.</p>}
      {editor ? (
        <Editor
          key={recordId ?? 'create'}
          kind={kind}
          initialOwner={owner?.id}
          directory={directory.data}
          tenant={tenant}
          row={row}
          cancel={() => navigate(recordId ? base + '/' + recordId : base)}
          finish={(id) =>
            navigate(base + '/' + id, { replace: true, state: { saved: true } })
          }
        />
      ) : row ? (
        <Profile
          key={row.id}
          row={row}
          directory={directory.data}
          write={write}
        />
      ) : (
        <Listing kind={kind} write={write} directory={directory.data} />
      )}
    </div>
  )
}
