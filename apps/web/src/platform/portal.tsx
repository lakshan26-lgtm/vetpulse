import Reports from '../reports'
import { NotificationMonitoring } from '../notifications'
import { Billing } from '../billing'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import {
  Building2,
  Users,
  LayoutDashboard,
  Layers,
  CalendarDays,
  CreditCard,
  ScrollText,
  Settings,
} from 'lucide-react'
import { SuperAdminLayout } from '@vetpulse/ui/components/layouts'
import { Card } from '@vetpulse/ui/components/elements'
import { useAuth } from '../auth/context'
import { Dashboard } from './dashboard'
import { HospitalDetails, Hospitals } from './hospitals'

const upcoming = [
  { path: 'users', label: 'Users', icon: Users },
  { path: 'plans', label: 'Subscription plans', icon: Layers },
  { path: 'subscriptions', label: 'Subscriptions', icon: CalendarDays },
  { path: 'payments', label: 'Payments', icon: CreditCard },
  { path: 'audit-logs', label: 'Audit logs', icon: ScrollText },
  { path: 'settings', label: 'Settings', icon: Settings },
]
const links = [
  { path: 'reports', label: 'Reports', icon: ScrollText },
  { path: 'notifications', label: 'Notifications', icon: ScrollText },
  { path: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { path: 'hospitals', label: 'Hospitals', icon: Building2 },
  ...upcoming,
].map((item) => ({ ...item, href: '/platform/' + item.path }))
export default function Portal() {
  const { profile, platform, hospitals, logout, logoutError } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  if (!platform) return <Navigate replace to="/403" />
  const current = links.find(
    (item) => pathname === item.href || pathname.startsWith(item.href + '/'),
  )
  const actions: Record<string, () => void> = {}
  if (hospitals.length)
    actions['Select hospital'] = () => navigate('/select-hospital')
  actions['Sign out'] = async () => {
    if (await logout()) navigate('/login', { replace: true })
  }
  return (
    <SuperAdminLayout
      user={profile?.display_name ?? 'Super Admin'}
      links={links}
      current={current?.label ?? 'Dashboard'}
      actions={actions}
    >
      <div className="grid grid-cols-1 gap-5">
        {logoutError && (
          <p role="alert">
            Unable to sign out. Check your connection and retry.
          </p>
        )}
        <Routes>
          <Route path="reports" element={<Reports />} />
          <Route path="notifications" element={<NotificationMonitoring />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="hospitals" element={<Hospitals />} />
          <Route path="hospitals/:hospitalId" element={<HospitalDetails />} />
          {(['plans', 'subscriptions', 'payments'] as const).map((page) => (
            <Route key={page} path={page} element={<Billing page={page} />} />
          ))}
          {upcoming
            .filter(
              (item) =>
                !['plans', 'subscriptions', 'payments'].includes(item.path),
            )
            .map(({ path, label, icon: Icon }) => (
              <Route
                key={path}
                path={path}
                element={
                  <Card>
                    <Icon className="mb-4 text-primary" />
                    <h1 className="text-3xl">{label}</h1>
                    <p className="mt-3 text-muted-foreground">
                      This section is planned for a future milestone.
                    </p>
                  </Card>
                }
              />
            ))}
          <Route
            path="*"
            element={<Navigate to="/platform/dashboard" replace />}
          />
        </Routes>
      </div>
    </SuperAdminLayout>
  )
}
