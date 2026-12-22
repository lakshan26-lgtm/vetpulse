import type { Database } from '@vetpulse/api-client'
export type Access =
  Database['public']['Functions']['my_access']['Returns'][number]
export const destinations = {
  SUPER_ADMIN: '/platform/dashboard',
  CLINIC_ADMIN: '/clinic/dashboard',
  VET: '/clinic/dashboard',
  RECEPTIONIST: '/clinic/appointments',
  OWNER: '/403',
}
export function isStaff(row: Access) {
  return (
    !!row.clinic_id &&
    ['CLINIC_ADMIN', 'VET', 'RECEPTIONIST'].includes(row.staff_role) &&
    row.account_state === 'enabled'
  )
}
export function resolveAccess(rows: Access[], selected: string | null) {
  const profile = rows[0]
  const hospitals = rows.filter(isStaff)
  const clinic =
    hospitals.find((h) => h.clinic_id === selected) ??
    (hospitals.length === 1 ? hospitals[0] : undefined)
  const platform = profile?.account_state === 'enabled' && profile.super_admin
  const home =
    profile?.account_state === 'expired'
      ? '/session-expired'
      : platform
        ? destinations.SUPER_ADMIN
        : clinic
          ? destinations[clinic.staff_role as keyof typeof destinations]
          : hospitals.length
            ? '/select-hospital'
            : '/403'
  return { profile, hospitals, clinic, platform, home }
}
export function hasPermission(
  row: Access,
  permission:
    | 'dashboard'
    | 'appointments'
    | 'edit-settings'
    | 'staff'
    | 'manage-staff'
    | 'directory'
    | 'manage-directory',
) {
  if (!isStaff(row)) return false
  switch (permission) {
    case 'dashboard':
      return row.staff_role === 'CLINIC_ADMIN' || row.staff_role === 'VET'
    case 'appointments':
      return true
    case 'staff':
      return row.staff_role === 'CLINIC_ADMIN'
    case 'directory':
      return true
    case 'manage-directory':
    case 'manage-staff':
    case 'edit-settings':
      return (
        row.staff_role === 'CLINIC_ADMIN' &&
        ['trial', 'subscription'].includes(row.entitlement)
      )
  }
}
