import { it, expect } from 'vitest'
import { resolveAccess, hasPermission, type Access } from './permissions'

const admin: Access = {
  account_state: 'enabled',
  display_name: 'A',
  super_admin: false,
  owner_reserved: false,
  clinic_id: 'a',
  hospital: 'A',
  staff_role: 'CLINIC_ADMIN',
  entitlement: 'trial',
  expires_at: '2030-02-01T00:00:00Z',
}
it.each([
  ['CLINIC_ADMIN', '/clinic/dashboard'],
  ['VET', '/clinic/dashboard'],
  ['RECEPTIONIST', '/clinic/appointments'],
  ['OWNER', '/403'],
  ['SUPER_ADMIN', '/403'],
  ['invalid', '/403'],
])('resolves staff role %s', (staff_role, expected) => {
  expect(resolveAccess([{ ...admin, staff_role }], null).home).toBe(expected)
})
it('separates platform authority and disabled accounts', () => {
  expect(resolveAccess([{ ...admin, super_admin: true }], null).home).toBe(
    '/platform/dashboard',
  )
  expect(
    resolveAccess(
      [{ ...admin, super_admin: true, account_state: 'disabled' }],
      null,
    ).home,
  ).toBe('/403')
})
it('requires membership for a remembered hospital', () => {
  const rows = [admin, { ...admin, clinic_id: 'b', staff_role: 'RECEPTIONIST' }]
  expect(resolveAccess(rows, 'foreign').home).toBe('/select-hospital')
  expect(resolveAccess(rows, 'b').home).toBe('/clinic/appointments')
})
it('requires both entitlement and role for writes', () => {
  expect(hasPermission(admin, 'edit-settings')).toBe(true)
  expect(
    hasPermission({ ...admin, entitlement: 'subscription' }, 'edit-settings'),
  ).toBe(true)
  expect(
    hasPermission({ ...admin, entitlement: 'read_only' }, 'edit-settings'),
  ).toBe(false)
  expect(hasPermission({ ...admin, staff_role: 'VET' }, 'edit-settings')).toBe(
    false,
  )
})
it('limits staff visibility to administrators and management to writable hospitals', () => {
  expect(hasPermission(admin, 'manage-staff')).toBe(true)
  expect(hasPermission({ ...admin, entitlement: 'read_only' }, 'staff')).toBe(
    true,
  )
  expect(
    hasPermission({ ...admin, entitlement: 'read_only' }, 'manage-staff'),
  ).toBe(false)
  for (const staff_role of ['VET', 'RECEPTIONIST', 'OWNER', 'SUPER_ADMIN']) {
    expect(hasPermission({ ...admin, staff_role }, 'staff')).toBe(false)
    expect(hasPermission({ ...admin, staff_role }, 'manage-staff')).toBe(false)
  }
})
