import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
const web = 'http://127.0.0.1:5199'
const user = {
  id: 'fixture',
  email: 'user@example.invalid',
  user_metadata: { role: 'SUPER_ADMIN' },
}
const session = {
  user,
  access_token: 'test-session',
  refresh_token: 'test-refresh',
  expires_in: 3600,
  token_type: 'bearer',
}
const staff = {
  account_state: 'enabled',
  display_name: 'Casey',
  clinic_id: 'a',
  hospital: 'Willow',
  staff_role: 'VET',
  super_admin: false,
  owner_reserved: false,
  entitlement: 'trial',
  expires_at: '2030-01-01T00:00:00Z',
}
async function api(page: Page, rows: () => unknown[]) {
  const calls: string[] = []
  await page.route('http://127.0.0.1:55505/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    calls.push(path)
    if (path === '/rest/v1/rpc/my_access')
      return route.fulfill({ json: rows() })
    if (path === '/auth/v1/logout') return route.fulfill({ status: 204 })
    if (path === '/auth/v1/user') return route.fulfill({ json: user })
    if (path === '/auth/v1/recover') return route.fulfill({ json: {} })
    if (path === '/auth/v1/token' || path === '/auth/v1/verify')
      return route.fulfill({ json: session })
    return route.abort()
  })
  return calls
}
async function login(page: Page) {
  await page.goto(web + '/login')
  await page.getByLabel('Email address').fill(user.email)
  await page.getByLabel('Password', { exact: true }).fill('synthetic-test')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}
test('protected routes ignore metadata and logout clears access', async ({
  page,
}) => {
  const calls = await api(page, () => [staff])
  await page.goto(web + '/platform/dashboard')
  await expect(page).toHaveURL(web + '/login')
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  await login(page)
  await expect(page).toHaveURL(web + '/clinic/dashboard')
  await expect(page.getByText('Active trial')).toBeVisible()
  await page.goto(web + '/platform/dashboard')
  await expect(page).toHaveURL(web + '/403')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(web + '/login')
  expect(calls).toContain('/auth/v1/logout')
  await page.goto(web + '/clinic/dashboard')
  await expect(page).toHaveURL(web + '/login')
})
test('hospital selection changes staff scope and preserves read-only navigation', async ({
  page,
}) => {
  await api(page, () => [
    staff,
    {
      ...staff,
      hospital: 'Cedar',
      clinic_id: 'b',
      staff_role: 'RECEPTIONIST',
      entitlement: 'read_only',
    },
  ])
  await login(page)
  await page.getByRole('button', { name: /Cedar/ }).click()
  await expect(page).toHaveURL(web + '/clinic/appointments')
  await expect(page.getByText('Read-only', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByLabel('User menu').click()
  await page.getByText('Select hospital').click()
  await page.getByRole('button', { name: /Willow/ }).click()
  await expect(page).toHaveURL(web + '/clinic/dashboard')
})
test('platform session expiry and disabled account fail closed', async ({
  page,
}) => {
  let state = 'enabled'
  await api(page, () => [
    {
      ...staff,
      account_state: state,
      clinic_id: null,
      super_admin: state === 'enabled',
    },
  ])
  await login(page)
  await expect(page).toHaveURL(web + '/platform/dashboard')
  state = 'disabled'
  await page.reload()
  await expect(page.getByText(/account is disabled/)).toBeVisible()
  state = 'expired'
  await page.reload()
  await expect(page).toHaveURL(web + '/session-expired')
  await page.getByRole('button', { name: 'Sign in again' }).click()
  await expect(page).toHaveURL(web + '/login')
})
test('recovery and invitation verify a link before password changes', async ({
  page,
}) => {
  const calls = await api(page, () => [])
  await page.goto(web + '/forgot-password')
  await page.getByLabel('Email address').fill(user.email)
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await expect(page.getByText(/eligible/)).toBeVisible()
  expect(calls).toContain('/auth/v1/recover')
  for (const path of ['/reset-password', '/accept-invitation']) {
    await page.goto(web + path + '#token_hash=fixture')
    await page.getByLabel('New password').fill('new-password')
    await expect(page).toHaveURL(web + path)
    await page.getByLabel('Confirm password').fill('new-password')
    await page
      .getByRole('button', { name: /Save password|Accept invitation/ })
      .click()
    await expect(page.getByText(/password is set/)).toBeVisible()
    await page.reload()
    await expect(page.getByRole('alert')).toContainText('missing or expired')
  }
  expect(
    calls.filter((p) => p.endsWith('verify') || p.endsWith('/user')),
  ).toEqual([
    '/auth/v1/verify',
    '/auth/v1/user',
    '/auth/v1/verify',
    '/auth/v1/user',
  ])
})

test('invalid credentials and rejected recovery links never open a workspace', async ({
  page,
}) => {
  const paths: string[] = []
  await page.route('http://127.0.0.1:55505/**', (route) => {
    paths.push(new URL(route.request().url()).pathname)
    return route.fulfill({
      status: 400,
      json: { error_code: 'invalid_credentials', msg: 'Invalid credentials' },
    })
  })
  await login(page)
  await expect(page.getByRole('alert')).toContainText('Unable to sign in')
  await page.goto(web + '/reset-password#token_hash=wrong')
  await page.getByLabel('New password').fill('new-password')
  await page.getByLabel('Confirm password').fill('new-password')
  await page.getByRole('button', { name: 'Save password' }).click()
  await expect(page.getByRole('alert')).toContainText('Request a new link')
  expect(paths).not.toContain('/auth/v1/user')
  expect(paths).not.toContain('/rest/v1/rpc/my_access')
})

test('owner-only users cannot open staff or platform routes', async ({
  page,
}) => {
  await api(page, () => [
    { ...staff, owner_reserved: true, staff_role: null, clinic_id: null },
  ])
  await login(page)
  await expect(page).toHaveURL(web + '/403')
  await expect(page.getByText(/reserved for Phase 2/)).toBeVisible()
  await page.goto(web + '/clinic/appointments')
  await expect(page).toHaveURL(web + '/403')
})
