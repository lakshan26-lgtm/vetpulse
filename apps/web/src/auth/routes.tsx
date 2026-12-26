import { Invitations } from '../staff/offers'
import { isDemo } from '../supabase'
import { Authenticator } from './authenticator'
import { lazy } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import {
  Building2,
  PawPrint,
  Users,
  ClipboardList,
  Syringe,
  MessagesSquare,
  UserCog,
  ChartColumn,
  CreditCard,
  Settings,
  CalendarDays,
  LayoutDashboard,
  ShieldAlert,
} from 'lucide-react'
import {
  AuthenticationLayout,
  HospitalAdminLayout,
  VeterinaryStaffLayout,
} from '@vetpulse/ui/components/layouts'
import { Button } from '@vetpulse/ui/components/button'
import { Badge, Card } from '@vetpulse/ui/components/elements'
import { AuthProvider, useAuth } from './context'
import { Credentials, SetPassword } from './forms'
import { destinations, hasPermission, type Access } from './permissions'

const Dashboard = lazy(() => import('../clinic/dashboard'))
const Billing = lazy(async () => ({
  default: (await import('../billing')).Billing,
}))
import { useLiveInbox } from '../inbox/data'
const Reports = lazy(() => import('../reports'))
const Inbox = lazy(() => import('../inbox'))
const Notifications = lazy(() => import('../notifications'))
const Vaccinations = lazy(() => import('../vaccinations'))
const Medical = lazy(() => import('../medical'))
const CalendarPage = lazy(() => import('../calendar'))
const Patients = lazy(() => import('../patients'))
const Staff = lazy(() => import('../staff/directory'))
const Portal = lazy(() => import('../platform/portal'))
function Exit({ label = 'Sign out' }: { label?: string }) {
  const auth = useAuth()
  const navigate = useNavigate()
  return (
    <>
      <Button
        onClick={async () => {
          if (!auth.id || (await auth.logout()))
            navigate('/login', { replace: true })
        }}
      >
        {label}
      </Button>
      {auth.logoutError && (
        <p role="alert">Sign out failed. Check your connection and retry.</p>
      )}
    </>
  )
}
function Expired() {
  return (
    <AuthenticationLayout>
      <h1 className="text-3xl">Session expired</h1>
      <p>Sign in again to continue.</p>
      <Exit label="Sign in again" />
    </AuthenticationLayout>
  )
}
function Denied() {
  const { profile, id, home } = useAuth()
  const navigate = useNavigate()
  return (
    <AuthenticationLayout>
      <ShieldAlert aria-hidden className="text-destructive" />
      <h1 className="text-3xl">403 · Access denied</h1>
      <p>
        {profile?.account_state === 'disabled'
          ? 'Your account is disabled or has not been provisioned. Contact your administrator.'
          : profile?.owner_reserved && home === '/403'
            ? 'Pet owner access is reserved for Phase 2.'
            : 'You do not have permission to open this page.'}
      </p>
      <div className="flex flex-wrap gap-3">
        {home !== '/403' && (
          <Button
            variant="outline"
            onClick={() => navigate(home, { replace: true })}
          >
            My workspace
          </Button>
        )}
        {id && !isDemo && (
          <Button variant="outline" onClick={() => navigate('/authenticator')}>
            Two-step verification
          </Button>
        )}
        <Exit label={id ? 'Sign out' : 'Sign in'} />
      </div>
    </AuthenticationLayout>
  )
}
function Selection() {
  const { hospitals, select } = useAuth()
  const navigate = useNavigate()
  if (!hospitals.length) return <Navigate to="/403" replace />
  return (
    <AuthenticationLayout>
      <h1 className="text-3xl">Select hospital</h1>
      <div className="grid gap-3">
        {hospitals.map((h) => (
          <Button
            key={h.clinic_id}
            className="h-auto justify-start rounded-xl py-4 text-left"
            variant="outline"
            onClick={() => {
              select(h.clinic_id)
              navigate(
                h.staff_role === 'RECEPTIONIST'
                  ? destinations.RECEPTIONIST
                  : destinations.VET,
                { replace: true },
              )
            }}
          >
            <Building2 size={18} />
            <span className="min-w-0 wrap-anywhere">
              {h.hospital}
              <span className="block text-xs font-normal">
                {h.staff_role.replace('_', ' ')}
              </span>
            </span>
          </Button>
        ))}
      </div>
      <Exit />
    </AuthenticationLayout>
  )
}
function Status({ clinic }: { clinic: Access }) {
  const active = ['trial', 'subscription'].includes(clinic.entitlement)
  const date = new Date(clinic.expires_at)
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-3 rounded-xl bg-muted p-4 text-sm"
    >
      <Badge>
        {!active
          ? 'Read-only'
          : clinic.entitlement === 'trial'
            ? 'Active trial'
            : 'Active subscription'}
      </Badge>
      {active ? (
        <span>
          Expires{' '}
          <time dateTime={clinic.expires_at}>{date.toLocaleString()}</time>.
          Access may become read-only.
        </span>
      ) : (
        <span>
          No current trial or subscription. Hospital changes are restricted.
        </span>
      )}
    </div>
  )
}
function Workspace() {
  const { clinic, platform, hospitals, profile, logout, logoutError } =
    useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const unread = useLiveInbox(
    pathname.startsWith('/clinic/') ? clinic?.clinic_id : undefined,
  )
  if (pathname.startsWith('/platform/'))
    return platform ? <Portal /> : <Navigate to="/403" replace />
  if (!clinic)
    return (
      <Navigate to={hospitals.length ? '/select-hospital' : '/403'} replace />
    )
  const links = []
  const recordsClinic = isDemo
    ? { ...clinic, entitlement: 'read_only' }
    : clinic
  if (platform)
    links.push({
      href: destinations.SUPER_ADMIN,
      label: 'Platform dashboard',
      icon: LayoutDashboard,
    })
  if (clinic && hasPermission(clinic, 'dashboard'))
    links.push({
      href: destinations.VET,
      label: 'Dashboard',
      icon: Building2,
    })
  if (clinic && hasPermission(clinic, 'appointments'))
    links.push({
      href: destinations.RECEPTIONIST,
      label: 'Appointments',
      icon: CalendarDays,
    })
  if (hasPermission(clinic, 'directory'))
    links.push(
      { label: 'Pets', icon: PawPrint, href: '/clinic/pets' },
      { label: 'Pet Owners', icon: Users, href: '/clinic/owners' },
    )
  if (hasPermission(clinic, 'directory'))
    links.push({
      label:
        'Messages' +
        (unread.data?.length ? ' (' + unread.data.length + ')' : ''),
      icon: MessagesSquare,
      href: '/clinic/messages',
    })
  if (hasPermission(clinic, 'dashboard')) {
    links.push({ label: 'Reports', icon: ChartColumn, href: '/clinic/reports' })
    if (hasPermission(clinic, 'staff')) {
      links.push({
        label: 'Staff Management',
        icon: UserCog,
        href: '/clinic/staff',
      })
      if (!isDemo)
        links.push(
          {
            href: '/clinic/subscription',
            label: 'Subscription',
            icon: CreditCard,
          },
          { label: 'Settings', icon: Settings },
        )
    }
  }
  if (clinic.staff_role === 'VET')
    links.push({
      label: 'Medical Records',
      icon: ClipboardList,
      href: '/clinic/medical-records',
    })
  links.push({
    label: 'Vaccinations',
    icon: Syringe,
    href: '/clinic/vaccinations',
  })
  if (!isDemo && hasPermission(clinic, 'staff'))
    links.push({
      label: 'Notifications',
      icon: MessagesSquare,
      href: '/clinic/notifications',
    })
  const notification =
    pathname === '/clinic/notifications' ||
    pathname === '/clinic/settings/notification-templates'
  const section = pathname.split('/').slice(0, 3).join('/')
  const kind =
    section === '/clinic/pets'
      ? 'pet'
      : section === '/clinic/owners'
        ? 'owner'
        : null
  const vaccineSettings = pathname === '/clinic/settings/vaccines'
  const vaccination = section === '/clinic/vaccinations' || vaccineSettings
  const medical = section === '/clinic/medical-records'
  const current = links.find(
    (l) =>
      l.href ===
      (notification
        ? '/clinic/notifications'
        : vaccination
          ? '/clinic/vaccinations'
          : kind || medical
            ? section
            : pathname),
  )
  if (!current) return <Navigate to="/403" replace />
  const Layout =
    clinic.staff_role === 'CLINIC_ADMIN'
      ? HospitalAdminLayout
      : VeterinaryStaffLayout
  const actions: Record<string, () => void> = {}
  if (hospitals.length > 1 || (platform && hospitals.length))
    actions['Select hospital'] = () => navigate('/select-hospital')
  actions['Sign out'] = async () => {
    if (await logout()) navigate('/login', { replace: true })
  }
  return (
    <Layout
      user={profile?.display_name ?? 'Account'}
      current={current.label}
      links={links}
      actions={actions}
    >
      <div className="grid grid-cols-1 gap-5">
        {logoutError && (
          <p role="alert">
            Unable to sign out. Check your connection and retry.
          </p>
        )}
        {pathname === destinations.CLINIC_ADMIN ? (
          <Dashboard key={clinic.clinic_id} clinic={clinic} />
        ) : (
          <>
            {clinic && (
              <>
                <p className="font-semibold">
                  {clinic.hospital} · {clinic.staff_role.replace('_', ' ')}
                </p>
                {!isDemo && <Status clinic={clinic} />}
              </>
            )}
            <Card>
              {pathname === '/clinic/reports' ? (
                <Reports tenant={clinic.clinic_id} />
              ) : pathname === '/clinic/messages' ? (
                <Inbox key={clinic.clinic_id} clinic={recordsClinic} />
              ) : notification ? (
                <Notifications key={clinic.clinic_id} clinic={clinic} />
              ) : vaccination ? (
                <Vaccinations
                  key={clinic.clinic_id}
                  clinic={recordsClinic}
                  settings={vaccineSettings}
                />
              ) : medical ? (
                <Medical key={clinic.clinic_id} clinic={clinic} />
              ) : pathname === destinations.RECEPTIONIST ? (
                <CalendarPage key={clinic.clinic_id} clinic={recordsClinic} />
              ) : kind ? (
                <Patients
                  key={clinic.clinic_id + kind}
                  tenant={clinic.clinic_id}
                  kind={kind}
                  write={hasPermission(recordsClinic, 'manage-directory')}
                />
              ) : pathname === '/clinic/staff' ? (
                <Staff
                  key={clinic.clinic_id}
                  tenant={clinic.clinic_id}
                  readOnly={!hasPermission(clinic, 'manage-staff')}
                />
              ) : pathname === '/clinic/subscription' ? (
                <Billing
                  key={clinic.clinic_id}
                  page="subscription"
                  tenant={clinic.clinic_id}
                />
              ) : (
                <>
                  <h1 className="text-3xl">{current.label}</h1>
                  <p className="mt-3 text-muted-foreground">
                    You’re signed in. This workspace is ready for future
                    modules.
                  </p>
                </>
              )}
            </Card>
          </>
        )}
      </div>
    </Layout>
  )
}
function Gate() {
  const { id, expired, loading, failed, retry, profile } = useAuth()
  const { pathname } = useLocation()
  if (loading)
    return (
      <AuthenticationLayout>
        <p role="status">Checking your access…</p>
      </AuthenticationLayout>
    )
  if (pathname === '/authenticator' && !isDemo)
    return id && !expired ? <Authenticator key={id} /> : <Credentials />
  if (pathname === '/login' && (!id || expired)) return <Credentials />
  if (expired) return <Navigate to="/session-expired" replace />
  if (!id) return <Navigate to="/login" replace />
  if (failed)
    return (
      <AuthenticationLayout>
        <p role="alert">Could not verify your access.</p>
        <Button onClick={() => void retry()}>Retry</Button>
        <Exit />
      </AuthenticationLayout>
    )
  if (pathname === '/login') return <Invitations />
  if (pathname === '/403') return <Denied />
  if (profile?.account_state !== 'enabled')
    return <Navigate to="/403" replace />
  return pathname === '/select-hospital' ? <Selection /> : <Workspace />
}
export default function AuthRoutes() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/forgot-password" element={<Credentials forgot />} />
        <Route path="/reset-password" element={<SetPassword />} />
        <Route path="/accept-invitation" element={<SetPassword invite />} />
        <Route path="/session-expired" element={<Expired />} />
        {[
          '/login',
          '/authenticator',
          '/select-hospital',
          '/403',
          '/platform/*',
          '/clinic/subscription',
          '/clinic/staff',
          '/clinic/medical-records/:recordId?',
          '/clinic/vaccinations/:recordId?',
          '/clinic/settings/vaccines',
          '/clinic/messages',
          '/clinic/reports',
          '/clinic/notifications',
          '/clinic/settings/notification-templates',
          '/clinic/pets/:recordId?',
          '/clinic/owners/:recordId?',
          destinations.VET,
          destinations.RECEPTIONIST,
        ].map((path) => (
          <Route key={path} path={path} element={<Gate />} />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  )
}
