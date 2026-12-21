import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import {
  Palette,
  Shapes,
  PanelsTopLeft,
  MessageSquare,
  Check,
  Plus,
  Star,
  Table2,
  LayoutGrid,
} from 'lucide-react'
import { Button, IconButton } from '@vetpulse/ui/components/button'
import {
  Badge,
  Card,
  DataTable,
  DatePicker,
  Input,
  Pagination,
  Select,
  Skeleton,
  State,
  Tabs,
  Tooltip,
  toast,
} from '@vetpulse/ui/components/elements'
import { Dialog, Drawer, ConfirmDialog } from '@vetpulse/ui/components/overlays'
import {
  PortalLayout,
  AuthenticationLayout,
  HospitalAdminLayout,
  SuperAdminLayout,
  VeterinaryStaffLayout,
} from '@vetpulse/ui/components/layouts'
import pets from './pets.svg'
const links = [
  { label: 'Foundations', href: '#foundations', icon: Palette },
  { label: 'Controls', href: '#controls', icon: Shapes },
  { label: 'Data display', href: '#data', icon: Table2 },
  { label: 'Overlays', href: '#overlays', icon: PanelsTopLeft },
  { label: 'Feedback', href: '#feedback', icon: MessageSquare },
  { label: 'Layouts', href: '#layouts', icon: LayoutGrid },
]
const palette = [
  ['Primary', '#11768F', 'var(--brand-primary)'],
  ['Secondary', '#F64460', 'var(--brand-secondary)'],
  ['Background', '#F6F4F0', 'var(--brand-canvas)'],
]
function Foundations() {
  return (
    <>
      <Card className="relative flex items-center justify-between overflow-hidden bg-muted px-7 sm:px-10">
        <div className="py-4">
          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-primary">
            VetPulse UI
          </p>
          <h1 className="text-4xl sm:text-5xl">Design system</h1>
          <p className="mt-3 text-muted-foreground">
            Shared styles and components for veterinary teams.
          </p>
        </div>
        <img className="hidden w-52 md:block" src={pets} alt="" />
      </Card>
      <Card>
        <h2>Brand colors</h2>
        <div className="mt-5 grid gap-5 sm:grid-cols-3">
          {palette.map(([name, hex, color]) => (
            <div key={name}>
              <div
                className="mb-3 h-28 rounded-xl border border-line"
                style={{ background: color }}
              />
              <div className="flex flex-wrap justify-between gap-1 text-sm">
                <strong>{name}</strong>
                <code className="text-muted-foreground">{hex}</code>
              </div>
            </div>
          ))}
        </div>
      </Card>
      <div className="grid gap-5 md:grid-cols-2">
        {['Nunito Sans', 'Inter'].map((font, i) => (
          <Card key={font}>
            <Badge>{i ? 'Body & labels' : 'Headings'}</Badge>
            <p
              className={
                'my-4 text-4xl ' + (i ? '' : 'font-display font-extrabold')
              }
            >
              {font}
            </p>
            <p className="text-sm text-muted-foreground">
              {i ? 'Regular · Medium · Semibold' : 'Bold · Extra bold · Black'}
            </p>
          </Card>
        ))}
      </div>
    </>
  )
}
function Controls() {
  const [star, setStar] = useState(false)
  return (
    <>
      <Card>
        <h2>Buttons & badges</h2>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button onClick={() => toast.success('Added')}>
            <Plus size={16} />
            Add item
          </Button>
          <Button variant="outline" onClick={() => setStar(false)}>
            Reset
          </Button>
          <Button disabled>Disabled</Button>
          <Tooltip text="Mark as favorite">
            <IconButton
              label="Favorite"
              aria-pressed={star}
              onClick={() => setStar(!star)}
            >
              <Star fill={star ? 'currentColor' : 'none'} />
            </IconButton>
          </Tooltip>
          <Badge>
            <Check size={14} />
            Ready
          </Badge>
        </div>
      </Card>
      <Card>
        <h2>Form fields</h2>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Input label="Display name" placeholder="Enter a name" />
          <Select label="Size">
            <option>Small</option>
            <option>Large</option>
          </Select>
          <DatePicker label="Date" />
          <Input
            label="Email"
            error="Enter a valid email address."
            defaultValue="sample"
          />
          <Input readOnly label="Read only" value="Preview" />
          <Input disabled label="Disabled" />
        </div>
      </Card>
    </>
  )
}
function Data() {
  const [page, setPage] = useState(1)
  return (
    <Card>
      <h2 className="mb-4">Component inventory</h2>
      <DataTable
        caption="Components"
        rows={['Button', 'Select', 'Dialog', 'Drawer'].slice(
          (page - 1) * 2,
          page * 2,
        )}
        rowKey={(r) => r}
        columns={{ Name: (r) => r, Status: () => <Badge>Ready</Badge> }}
      />
      <Pagination page={page} total={2} onChange={setPage} />
    </Card>
  )
}
function Overlays() {
  return (
    <Card className="flex flex-wrap gap-3">
      <Dialog
        title="Preview"
        description="This is a modal dialog."
        trigger={<Button>Open dialog</Button>}
      />
      <Drawer
        title="Side panel"
        description="A drawer for supporting details."
        trigger={<Button variant="outline">Open drawer</Button>}
      />
      <ConfirmDialog
        title="Reset preview?"
        description="Only this example will be affected."
        trigger={<Button variant="danger">Reset preview</Button>}
        onConfirm={() => toast.success('Preview reset')}
      />
    </Card>
  )
}
function Feedback() {
  return (
    <Card>
      <Tabs
        label="Display state"
        items={{
          Empty: <State title="No items yet" />,
          Error: (
            <State error title="Unable to load">
              <Button onClick={() => toast('Retry requested')}>Retry</Button>
            </State>
          ),
          Loading: (
            <div role="status" className="grid gap-3">
              <span className="sr-only">Loading</span>
              <Skeleton />
              <Skeleton className="w-2/3" />
            </div>
          ),
          Toast: (
            <Button onClick={() => toast.success('Changes saved')}>
              Show toast
            </Button>
          ),
        }}
      />
    </Card>
  )
}
const portals = {
  'Super Admin': SuperAdminLayout,
  'Hospital Admin': HospitalAdminLayout,
  'Veterinary staff': VeterinaryStaffLayout,
}
export default function Showcase() {
  const { hash } = useLocation()
  const navigate = useNavigate()
  const current = links.find((l) => l.href === hash)?.label ?? 'Foundations'
  const props = {
    current,
    links,
    user: 'Alex Morgan',
    actions: {
      'View foundations': () => navigate('#foundations'),
      'View layouts': () => navigate('#layouts'),
    },
  }
  const back = (
    <Button onClick={() => navigate('#layouts')}>Back to layouts</Button>
  )
  if (hash === '#auth')
    return (
      <AuthenticationLayout>
        <h1 className="text-2xl">Authentication layout</h1>
        {back}
      </AuthenticationLayout>
    )
  const preview = Object.entries(portals).find(
    ([name]) => hash === '#' + encodeURIComponent(name),
  )
  if (preview) {
    const [name, Layout] = preview
    return (
      <Layout {...props} current="Preview">
        <Card>
          <h1 className="mb-5 text-3xl">{name}</h1>
          {back}
        </Card>
      </Layout>
    )
  }
  return (
    <PortalLayout {...props} title="Design library">
      <div className="grid min-w-0 gap-5">
        {current !== 'Foundations' && <h1 className="text-4xl">{current}</h1>}
        {current === 'Foundations' && <Foundations />}
        {current === 'Controls' && <Controls />}
        {current === 'Data display' && <Data />}
        {current === 'Overlays' && <Overlays />}
        {current === 'Feedback' && <Feedback />}
        {current === 'Layouts' && (
          <Card className="flex flex-wrap gap-3">
            <Button onClick={() => navigate('#auth')}>Authentication</Button>
            {Object.keys(portals).map((name) => (
              <Button
                key={name}
                onClick={() => navigate('#' + encodeURIComponent(name))}
              >
                {name}
              </Button>
            ))}
          </Card>
        )}
      </div>
    </PortalLayout>
  )
}
