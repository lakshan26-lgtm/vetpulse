import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import {
  Building2,
  CalendarDays,
  LayoutDashboard,
  ShieldAlert,
} from 'lucide-react'
import {
  AuthenticationLayout,
  HospitalAdminLayout,
  SuperAdminLayout,
  VeterinaryStaffLayout,
} from '@vetpulse/ui/components/layouts'
import { Button } from '@vetpulse/ui/components/button'
import { Badge, Card } from '@vetpulse/ui/components/elements'
import { AuthProvider, useAuth } from './context'
import { Credentials, SetPassword } from './forms'
import { destinations, hasPermission, type Access } from './permissions'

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
  const isPlatform = pathname === destinations.SUPER_ADMIN
  if (isPlatform && !platform) return <Navigate to="/403" replace />
  if (!isPlatform && !clinic)
    return (
      <Navigate to={hospitals.length ? '/select-hospital' : '/403'} replace />
    )
  const links = []
  if (platform)
    links.push({
      href: destinations.SUPER_ADMIN,
      label: 'Platform dashboard',
      icon: LayoutDashboard,
    })
  if (clinic && hasPermission(clinic, 'dashboard'))
    links.push({
      href: destinations.VET,
      label: 'Hospital dashboard',
      icon: Building2,
    })
  if (clinic && hasPermission(clinic, 'appointments'))
    links.push({
      href: destinations.RECEPTIONIST,
      label: 'Appointments',
      icon: CalendarDays,
    })
  const current = links.find((l) => l.href === pathname)
  if (!current) return <Navigate to="/403" replace />
  const Layout = isPlatform
    ? SuperAdminLayout
    : clinic?.staff_role === 'CLINIC_ADMIN'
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
      <div className="grid gap-5">
        {logoutError && (
          <p role="alert">
            Unable to sign out. Check your connection and retry.
          </p>
        )}
        {!isPlatform && clinic && (
          <>
            <p className="font-semibold">
              {clinic.hospital} · {clinic.staff_role.replace('_', ' ')}
            </p>
            <Status clinic={clinic} />
          </>
        )}
        <Card>
          <h1 className="text-3xl">{current.label}</h1>
          <p className="mt-3 text-muted-foreground">
            You’re signed in. This workspace is ready for future modules.
          </p>
        </Card>
      </div>
    </Layout>
  )
}
function Gate() {
  const { id, home, expired, loading, failed, retry, profile } = useAuth()
  const { pathname } = useLocation()
  if (loading)
    return (
      <AuthenticationLayout>
        <p role="status">Checking your access…</p>
      </AuthenticationLayout>
    )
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
  if (pathname === '/login') return <Navigate to={home} replace />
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
          '/select-hospital',
          '/403',
          destinations.SUPER_ADMIN,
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
