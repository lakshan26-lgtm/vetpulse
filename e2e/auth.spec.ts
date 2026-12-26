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
    if (
      [
        '/rest/v1/messages',
        '/rest/v1/message_read_receipts',
        '/rest/v1/conversations',
      ].includes(path)
    )
      return route.fulfill({ json: [] })
    if (path === '/rest/v1/rpc/my_staff_invites')
      return route.fulfill({ json: [] })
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

const platformAdmin = {
  ...staff,
  clinic_id: null,
  staff_role: null,
  super_admin: true,
}
const hospital = {
  id: '10000000-0000-4000-8000-000000000001',
  name: 'Willow Test Hospital',
  created_at: '2026-01-01',
  trial_start: '2026-01-01',
  trial_end: '2026-02-01',
  trial: 'active',
  access: 'trial',
  plan: null,
  subscription_end: null,
}
const metrics = {
  as_of: '2026-01-10',
  total: 12,
  active: 10,
  trials: 3,
  expired: 9,
  subscribed: 7,
  paid: 5,
  pending: 2,
  unpriced: 0,
  recent: [hospital],
  expiring: [],
  revenue: [{ currency: 'EUR', total: '47.90' }],
  activity: [
    {
      id: hospital.id,
      action: 'INSERT',
      resource: 'clinics',
      hospital: hospital.name,
      at: hospital.created_at,
    },
  ],
}
test('platform metrics, directory query controls and hospital detail', async ({
  page,
}) => {
  await api(page, () => [platformAdmin])
  await page.route('**/rpc/platform_dashboard', (r) =>
    r.fulfill({ json: metrics }),
  )
  await page.route('**/rpc/platform_hospitals', (r) => {
    const args = r.request().postDataJSON()
    return r.fulfill({
      json:
        args.search_text === 'none'
          ? { total: 0, items: [] }
          : { total: 12, items: [hospital] },
    })
  })
  await page.route('**/rpc/platform_hospital', (r) =>
    r.fulfill({
      json: { ...hospital, admins: ['Alex Example'], subscriptions: [] },
    }),
  )
  await login(page)
  await expect(page.getByText('EUR 47.90')).toBeVisible()
  await expect(page.getByText('Created · clinics')).toBeVisible()
  await expect(page.getByText('No subscriptions expiring')).toBeVisible()
  await expect(page.getByText('Total hospitals').locator('..')).toContainText(
    '12',
  )
  const scan = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(scan.violations.map((v) => v.id)).toEqual([])
  await page.getByRole('link', { name: 'Hospitals', exact: true }).click()
  await page.getByLabel('Next page').click()
  await expect(page.getByText('Page 2 of 2')).toBeVisible()
  await page.getByLabel('Search hospitals').fill('none')
  await expect(page.getByText('No hospitals found')).toBeVisible()
  await page.getByText('Clear filters').click()
  await expect(page.getByLabel('Search hospitals')).toHaveValue('')
  await page.getByRole('combobox', { name: 'Status' }).selectOption('trial')
  await expect(page).toHaveURL(/status=trial/)
  await page.getByRole('combobox', { name: 'Sort by' }).selectOption('name')
  await expect(page).toHaveURL(/sort=name/)
  await expect(page.getByRole('combobox', { name: 'Sort by' })).toHaveValue(
    'name',
  )
  const req = page.waitForRequest(
    (r) =>
      r.url().endsWith('/rpc/platform_hospitals') &&
      r.postDataJSON().search_text === 'Willow',
  )
  await page.getByLabel('Search hospitals').fill('Willow')
  expect((await req).postDataJSON()).toMatchObject({
    search_text: 'Willow',
    state_filter: 'trial',
    sort_by: 'name',
    page_number: 1,
  })
  await page.getByRole('link', { name: hospital.name }).click()
  await expect(page.getByText('Alex Example')).toBeVisible()
  await expect(page.getByText('No subscriptions')).toBeVisible()
})
test('mobile portal states, theme and placeholder navigation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 })
  await api(page, () => [platformAdmin])
  let fail = true
  await page.route('**/rpc/platform_dashboard', (r) =>
    fail
      ? r.fulfill({ status: 400, json: { message: 'Failure' } })
      : r.fulfill({ json: metrics }),
  )
  await login(page)
  await expect(page.getByText('Could not load this report')).toBeVisible()
  fail = false
  await page.getByText('Try again').click()
  await expect(page.getByText('EUR 47.90')).toBeVisible()
  await page.getByLabel('Switch to dark mode').click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  )
  for (const name of [
    'Users',
    'Subscription plans',
    'Subscriptions',
    'Payments',
    'Audit logs',
    'Settings',
  ]) {
    await page.getByLabel('Open navigation').click()
    await page.getByRole('link', { name, exact: true }).click()
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    if (['Users', 'Settings', 'Audit logs'].includes(name))
      await expect(
        page.getByText(/planned for a future milestone/),
      ).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320)
  }
})
test('clinic staff cannot access any platform page or start a report', async ({
  page,
}) => {
  const calls = await api(page, () => [staff])
  await login(page)
  await expect(page).toHaveURL(web + '/clinic/dashboard')
  for (const path of [
    'dashboard',
    'reports',
    'hospitals',
    'hospitals/' + hospital.id,
    'users',
    'plans',
    'subscriptions',
    'payments',
    'audit-logs',
    'settings',
  ]) {
    await page.goto(web + '/platform/' + path)
    await expect(page).toHaveURL(web + '/403')
  }
  expect(calls.some((path) => path.includes('/rpc/platform_'))).toBe(false)
})
test('expired hospital admin can submit yearly evidence in the selected clinic', async ({
  page,
}) => {
  await api(page, () => [
    { ...staff, staff_role: 'CLINIC_ADMIN', entitlement: 'read_only' },
  ])
  await page.route('**/rest/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.split('/').pop()
    if (path === 'my_access') return route.fallback()
    if (path === 'start_payment') {
      expect(route.request().postDataJSON()).toEqual({
        tenant: 'a',
        option_id: 'year',
        request_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        quoted_at: 'version',
      })
      return route.fulfill({ json: 'proof' })
    }
    return route.fulfill({
      json:
        path === 'clinics'
          ? [{ ...hospital, id: 'a' }]
          : path === 'subscription_plans'
            ? [
                {
                  id: 'year',
                  updated_at: 'version',
                  name: 'Annual',
                  term: 'yearly',
                  available: true,
                  price: 42,
                  currency: 'EUR',
                  instructions: 'Test transfer',
                },
              ]
            : [],
    })
  })
  await page.route('**/storage/v1/object/payment-evidence/a/proof', (route) =>
    route.fulfill({ json: { Key: 'payment-evidence/a/proof' } }),
  )
  await login(page)
  await page.getByRole('link', { name: 'Subscription', exact: true }).click()
  await page.getByLabel('Billing interval').selectOption('yearly')
  await expect(page.getByText('Test transfer')).toBeVisible()
  await page.getByLabel(/Evidence ·/).setInputFiles({
    name: 'test.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('test'),
  })
  await page.getByRole('button', { name: 'Submit evidence' }).click()
  await expect(page.getByText('Evidence submitted for review.')).toBeVisible()
})

test('review requires evidence download and sends a single approval', async ({
  page,
}) => {
  await api(page, () => [platformAdmin])
  let reviewed = false
  await page.route('**/rest/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.split('/').pop()
    if (path === 'my_access') return route.fallback()
    if (path === 'platform_dashboard') return route.abort()
    return route.fulfill({
      json:
        path === 'payments'
          ? [
              {
                id: 'payment',
                clinic_id: hospital.id,
                created_at: '2026-01-10',
                amount: 42,
                currency: 'EUR',
                status: reviewed ? 'verified' : 'pending',
              },
            ]
          : path === 'clinics'
            ? [hospital]
            : [],
    })
  })
  await page.route('**/storage/v1/object/**', (route) =>
    route.fulfill({ body: 'sample' }),
  )
  await page.route('**/functions/v1/review-payment', (route) => {
    expect(route.request().postDataJSON()).toEqual({
      payment_id: 'payment',
      approve: true,
      reason: '',
    })
    expect(reviewed).toBe(false)
    reviewed = true
    return route.fulfill({ json: { ok: true } })
  })
  await login(page)
  await page.getByRole('link', { name: 'Payments', exact: true }).click()
  const approve = page.getByRole('button', { name: 'Approve payment' })
  await expect(approve).toBeDisabled()
  await page.getByText('Download evidence').click()
  page.once('dialog', (dialog) => dialog.accept())
  await approve.click()
  await expect(page.getByText(/Willow Test Hospital · verified/)).toBeVisible()
  await expect(approve).toHaveCount(0)
})

test('hospital dashboard uses scoped data and remains accessible on mobile', async ({
  page,
}) => {
  await api(page, () => [
    { ...staff, staff_role: 'CLINIC_ADMIN', entitlement: 'read_only' },
  ])
  await page.route('**/rpc/clinic_dashboard', (route) => {
    expect(route.request().postDataJSON()).toEqual({ tenant: 'a' })
    return route.fulfill({
      json: {
        has_logo: true,
        patients: 8,
        owners: 6,
        vets: 3,
        trial_days: 0,
        activity: [
          {
            topic: 'clinic_settings',
            action: 'UPDATE',
            at: '2026-05-01T12:00:00Z',
          },
        ],
      },
    })
  })
  await page.route('**/hospital-logos/a/logo.png', (route) =>
    route.fulfill({
      contentType: 'image/png',
      body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64',
      ),
    }),
  )
  await login(page)
  await expect(
    page.getByRole('heading', { name: 'Welcome, Casey' }),
  ).toBeVisible()
  await expect(page.getByRole('img', { name: 'Willow logo' })).toBeVisible()
  await expect(
    page.getByText('Active veterinarians').locator('..'),
  ).toContainText('3')
  await expect(page.getByText('Registered pets').locator('..')).toContainText(
    '8',
  )
  await expect(page.getByText('Hospital settings updated')).toBeVisible()
  await expect(page.getByText('0 trial days remaining')).toBeVisible()
  await expect(page.getByText('Read-only', { exact: true })).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Register pet', exact: true }),
  ).toBeDisabled()
  await expect(
    page.getByRole('link', { name: /Staff Management/ }),
  ).toBeVisible()
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 800 })
    if (width === 320) await page.getByLabel('Switch to dark mode').click()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width)
    const scan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(
      scan.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    ).toEqual([])
  }
  await page.getByRole('link', { name: 'Manage subscription' }).click()
  await expect(page).toHaveURL(web + '/clinic/subscription')
})
test('vet dashboard retries failed summary and hides administration', async ({
  page,
}) => {
  await api(page, () => [staff])
  let fail = true
  await page.route('**/rpc/clinic_dashboard', (route) =>
    fail
      ? route.fulfill({ status: 500, json: {} })
      : route.fulfill({
          json: { has_logo: false, vets: 0, trial_days: 2, activity: null },
        }),
  )
  await login(page)
  await expect(page.getByText(/Hospital overview unavailable/)).toBeVisible()
  fail = false
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByText('2 trial days remaining')).toBeVisible()
  await expect(
    page.getByText('Active veterinarians').locator('..'),
  ).toContainText('0')
  await expect(
    page.getByText(
      /Staff Management|Manage subscription|Recent hospital activities/,
    ),
  ).toHaveCount(0)
  await page.goto(web + '/clinic/subscription')
  await expect(page).toHaveURL(web + '/403')
})

test('staff directory filters, invites, resends and confirms role changes', async ({
  page,
}) => {
  await api(page, () => [{ ...staff, staff_role: 'CLINIC_ADMIN' }])
  const rows = Array.from({ length: 11 }, (_, i) => ({
    id: String(i),
    first: 'Test',
    last: 'User' + i,
    email: 'user' + i + '@example.invalid',
    role: 'VET',
    status: 'Active',
    invitation: 'Direct',
    joined: '2026-01-01',
  }))
  const commands: string[] = []
  await page.route('**/rpc/staff_directory', (route) =>
    route.fulfill({ json: rows }),
  )
  await page.route('**/rpc/staff_photo', (route) => route.fulfill({ json: '' }))
  await page.route('**/functions/v1/staff', (route) => {
    const { tenant, operation, fields } = route.request().postDataJSON()
    expect(tenant).toBe('a')
    commands.push(operation)
    if (operation === 'invite')
      rows.push({
        ...fields,
        id: 'inv',
        status: 'Pending',
        invitation: 'Pending',
        joined: null,
      })
    if (operation === 'edit') Object.assign(rows[0]!, fields)
    return route.fulfill({ json: { code: 'ok' } })
  })
  await login(page)
  await page.getByRole('link', { name: 'Staff Management' }).click()
  await page.getByLabel('Next page').click()
  await expect(page.getByText('Page 2 of 2')).toBeVisible()
  await page.getByRole('button', { name: 'Invite staff member' }).click()
  await page.getByLabel('First name').fill('Ava')
  await page.getByLabel('Last name').fill('Test')
  await page.getByLabel('Email address').fill('ava@example.invalid')
  await page
    .getByRole('combobox', { name: 'Hospital role' })
    .selectOption('RECEPTIONIST')
  await page.getByRole('button', { name: 'Send invitation' }).click()
  await expect(page.getByText('Invitation sent.')).toBeVisible()
  await page
    .getByRole('combobox', { name: 'Membership status' })
    .selectOption('Pending')
  await page.getByText('Resend invitation', { exact: true }).click()
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await page
    .getByRole('combobox', { name: 'Membership status' })
    .selectOption('Active')
  await page.getByLabel('Search staff').fill('user0@')
  await page.getByRole('button', { name: 'View details' }).click()
  await expect(page.getByRole('dialog')).toContainText('user0@example.invalid')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Edit staff' }).click()
  await page
    .getByRole('combobox', { name: 'Hospital role' })
    .selectOption('CLINIC_ADMIN')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await expect(page.getByText('Staff details saved.')).toBeVisible()
  expect(commands).toEqual(['invite', 'resend', 'edit'])
  await page.setViewportSize({ width: 320, height: 800 })
  await page.getByLabel('Switch to dark mode').click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  )
})
test('verified account joins an invited workspace only after acceptance', async ({
  page,
}) => {
  let joined = false
  await api(page, () => [
    joined ? staff : { ...staff, clinic_id: null, staff_role: null },
  ])
  await page.route('**/rpc/my_staff_invites', (route) =>
    route.fulfill({
      json: joined
        ? []
        : [{ id: 'offer', tenant: 'a', hospital: 'Willow', role: 'VET' }],
    }),
  )
  await page.route('**/functions/v1/staff', (route) => {
    expect(route.request().postDataJSON()).toEqual({
      tenant: 'a',
      operation: 'accept',
      fields: { id: 'offer' },
    })
    joined = true
    return route.fulfill({ json: { code: 'ok' } })
  })
  await login(page)
  await page.getByRole('button', { name: 'Join Willow' }).click()
  await expect(page).toHaveURL(web + '/clinic/dashboard')
  await page.goto(web + '/clinic/staff')
  await expect(page).toHaveURL(web + '/403')
})
test('expired administrators retain read-only directory access', async ({
  page,
}) => {
  await api(page, () => [
    { ...staff, staff_role: 'CLINIC_ADMIN', entitlement: 'read_only' },
  ])
  await page.route('**/rpc/staff_directory', (route) =>
    route.fulfill({ json: [] }),
  )
  await login(page)
  await page.getByRole('link', { name: 'Staff Management' }).click()
  await expect(
    page.getByText('No matching staff or invitations.'),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Invite staff member' }),
  ).toBeDisabled()
  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(axe.violations.map((v) => v.id)).toEqual([])
})

async function patientApi(page: Page, role: string, entitlement = 'trial') {
  await api(page, () => [{ ...staff, staff_role: role, entitlement }])
  const owner = {
    id: 'o1',
    clinic_id: 'a',
    first_name: 'Jo',
    last_name: 'Lee',
    telephone: '123',
    archived: false,
    consent: false,
    created_at: '2026-01-01',
  }
  const pet = {
    id: 'p1',
    clinic_id: 'a',
    name: 'Milo',
    species: 'Cat',
    primary_owner_id: 'o1',
    archived: false,
    created_at: '2026-01-01',
  }
  const saved: Record<string, unknown>[] = []
  await page.route('**/rest/v1/**', (route) => {
    const u = new URL(route.request().url())
    const key = u.pathname.split('/').pop()
    if (key === 'save_directory') {
      const body = route.request().postDataJSON()
      saved.push(body)
      return route.fulfill({ json: body.kind === 'pet' ? 'p1' : 'o1' })
    }
    if (key === 'patient_history')
      return route.fulfill({
        json: [{ event: 'INSERT', occurred: pet.created_at }],
      })
    if (key === 'pet_owner_links')
      return route.fulfill({
        json: [{ id: 'l1', pet_id: 'p1', owner_id: 'o1' }],
      })
    if (key === 'pets' || key === 'pet_owners') {
      const item = key === 'pets' ? pet : owner
      return route.fulfill({ json: u.searchParams.has('id') ? item : [item] })
    }
    return route.fallback()
  })
  await login(page)
  return saved
}
test('register a pet and owner together and open the linked profiles', async ({
  page,
}) => {
  const saved = await patientApi(page, 'CLINIC_ADMIN')
  await page.getByRole('link', { name: 'Pets', exact: true }).click()
  await page.getByRole('link', { name: 'Register pet', exact: true }).click()
  await page.getByLabel('Pet name').fill('Milo')
  await page.getByLabel('Species').fill('Cat')
  await page.getByLabel('Register a new owner with this pet').check()
  await page.getByLabel('First name').fill('Jo')
  await page.getByLabel('Last name').fill('Lee')
  await page.getByLabel('Primary telephone').fill('123')
  await page.getByRole('button', { name: 'Save pet' }).click()
  await expect(page.getByText('Record saved.')).toBeVisible()
  expect(saved[0]).toMatchObject({
    tenant: 'a',
    kind: 'pet',
    details: { name: 'Milo', species: 'Cat' },
    new_owner: { first_name: 'Jo', last_name: 'Lee', consent: false },
  })
  await page.getByRole('tab', { name: 'Activity History' }).click()
  await expect(page.getByText(/Patient registered/)).toBeVisible()
  await page.getByRole('tab', { name: 'Owners' }).click()
  await page.getByRole('link', { name: 'Jo Lee' }).click()
  await expect(
    page.getByRole('heading', { name: 'Associated pets' }),
  ).toBeVisible()
  await page.getByRole('link', { name: 'Register another pet' }).click()
  await page.getByLabel('Pet name').fill('Bobo')
  await page.getByLabel('Species').fill('Dog')
  await page.getByRole('button', { name: 'Save pet' }).click()
  await expect(page.getByText('Record saved.')).toBeVisible()
  expect(saved[1]).toMatchObject({
    owners: ['o1'],
    details: { primary_owner_id: 'o1' },
  })
})
test('reception can search and view patient cards without write controls', async ({
  page,
}) => {
  await patientApi(page, 'RECEPTIONIST')
  await page.getByRole('link', { name: 'Pets', exact: true }).click()
  await page.getByRole('button', { name: 'Card view' }).click()
  await page.getByLabel('Search pets').fill('other')
  await expect(page.getByText(/No matching records/)).toBeVisible()
  await page.getByLabel('Search pets').fill('mil')
  await page.getByRole('combobox', { name: 'Species' }).selectOption('Cat')
  await page.getByRole('link', { name: 'Milo' }).click()
  await expect(page.getByRole('heading', { name: 'Milo' })).toBeVisible()
  await expect(page.getByText('Edit pet')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Archive' })).toHaveCount(0)
  await page.setViewportSize({ width: 320, height: 800 })
  await page.getByLabel('Switch to dark mode').click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  )
  const scan = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(scan.violations.map((v) => v.id)).toEqual([])
})
test('expired admin cannot open an owner form by query string', async ({
  page,
}) => {
  await patientApi(page, 'CLINIC_ADMIN', 'read_only')
  await page.getByRole('link', { name: 'Pet Owners', exact: true }).click()
  await page.goto(web + '/clinic/owners?register=1')
  await expect(page.getByRole('link', { name: 'Jo Lee' })).toBeVisible()
  await expect(page.getByLabel('First name')).toHaveCount(0)
})
test('owner photo preview and duplicate confirmation preserve one private upload', async ({
  page,
}) => {
  await patientApi(page, 'CLINIC_ADMIN')
  let uploads = 0
  await page.route('**/storage/v1/object/directory-photos/a/*', (r) => {
    uploads++
    return r.fulfill({ json: { Key: 'test' } })
  })
  await page.route('**/rpc/save_directory', (r) => {
    const data = r.request().postDataJSON()
    expect(data.details.photo).toMatch(/^a\/.*\.png$/)
    return data.allow_match
      ? r.fulfill({ json: 'o1' })
      : r.fulfill({ status: 400, json: { message: 'possible_duplicate' } })
  })
  await page.getByRole('link', { name: 'Pet Owners', exact: true }).click()
  await page.getByRole('link', { name: 'Register pet owner' }).click()
  await page.getByLabel('First name').fill('Jo')
  await page.getByLabel('Last name').fill('Lee')
  await page.getByLabel('Primary telephone').fill('123')
  await page.getByLabel(/Owner photo/).setInputFiles({
    name: 'photo.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64',
    ),
  })
  await expect(page.getByAltText('owner preview')).toBeVisible()
  await page.getByRole('button', { name: 'Save owner' }).click()
  await expect(page.getByRole('alert')).toContainText('Another owner')
  await page.getByRole('button', { name: 'Save as a separate owner' }).click()
  await expect(page.getByText('Record saved.')).toBeVisible()
  expect(uploads).toBe(1)
})
async function calendarApi(page: Page, role: string) {
  await api(page, () => [{ ...staff, staff_role: role }])
  const calls: Record<string, unknown>[] = []
  const fixed = {
    clinic_settings: { time_zone: 'Asia/Colombo' },
    calendar_vets: [
      { id: 'vet', name: 'Dr A', available: true },
      { id: 'other', name: 'Dr B', available: true },
    ],
    appointment_types: [
      { id: 't', name: 'Health checkup', minutes: 30, colour: '#11768F' },
    ],
    appointments: [],
    veterinarian_unavailability: [],
    veterinarian_schedules: [],
    appointment_status_history: [],
    appointment_slots: [{ slot: '10:00' }],
    pet_owners: [{ id: 'o', first_name: 'Jo', last_name: 'Test' }],
    pets: [{ id: 'p', name: 'Milo', species: 'Cat', primary_owner_id: 'o' }],
    pet_owner_links: [{ pet_id: 'p', owner_id: 'o' }],
  }
  await page.route('**/rest/v1/**', (route) => {
    const key = new URL(route.request().url()).pathname.split('/').pop()!
    if (key === 'calendar_entries') {
      const date = route.request().postDataJSON().first_day
      return route.fulfill({
        json: [
          {
            id: 'visit',
            pet_id: 'p',
            owner_id: 'o',
            vet_id: 'vet',
            type_id: 't',
            starts_at: date + 'T03:30:00Z',
            ends_at: date + 'T04:00:00Z',
            status: 'SCHEDULED',
            reason: 'Exam',
            priority: 'Routine',
            updated_at: 'version',
            created_by: 'actor',
          },
        ],
      })
    }
    if (key === 'book_appointment' || key === 'change_appointment_status') {
      calls.push(route.request().postDataJSON())
      return route.fulfill({ json: 'visit' })
    }
    if (key in fixed)
      return route.fulfill({ json: fixed[key as keyof typeof fixed] })
    return route.fallback()
  })
  await login(page)
  if (role !== 'RECEPTIONIST')
    await page.getByRole('link', { name: 'Appointments', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Appointments', exact: true }),
  ).toBeVisible()
  return calls
}
test('reception books a slot and navigates calendar views', async ({
  page,
}) => {
  const calls = await calendarApi(page, 'RECEPTIONIST')
  await expect(page.getByText('Calendar settings')).toHaveCount(0)
  await page.getByRole('button', { name: 'New appointment' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox', { name: 'Patient' }).selectOption('p')
  await dialog
    .getByRole('combobox', { name: 'Assigned veterinarian' })
    .selectOption('other')
  await dialog.getByRole('combobox', { name: 'Pet owner' }).selectOption('o')
  await dialog
    .getByRole('combobox', { name: 'Available starts' })
    .selectOption('10:00')
  await dialog.getByLabel('Reason for visit').fill('Checkup')
  await dialog.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByText('Appointment saved.')).toBeVisible()
  expect(calls[0]).toMatchObject({
    tenant: 'a',
    details: { pet_id: 'p', vet_id: 'other', start: '10:00', duration: 30 },
  })
  for (const mode of ['Week', 'Month', 'List', 'Day']) {
    await page.getByRole('button', { name: mode, exact: true }).click()
    await expect(page.getByText(/09:00–09:30 · Milo/)).toBeVisible()
  }
  await page
    .getByRole('combobox', { name: 'Status filter' })
    .selectOption('COMPLETED')
  await expect(page.getByText(/09:00–09:30 · Milo/)).toHaveCount(0)
  await page.setViewportSize({ width: 320, height: 800 })
  await page.getByLabel('Switch to dark mode').click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  )
  const scan = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(
    scan.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
  ).toEqual([])
})
test('dragging between vets requires explicit confirmation', async ({
  page,
}) => {
  const calls = await calendarApi(page, 'CLINIC_ADMIN')
  await page
    .getByRole('button', { name: /Milo/ })
    .dragTo(page.getByRole('heading', { name: 'Dr B' }))
  await expect(page.getByText('Confirm reschedule')).toBeVisible()
  expect(calls).toHaveLength(0)
  await page.getByText('Confirm reschedule').click()
  await expect(page.getByText('Appointment saved.')).toBeVisible()
  expect(calls[0]).toMatchObject({
    details: { vet_id: 'other', id: 'visit', updated_at: 'version' },
  })
})
test('vet can check in an assigned patient without scheduling permissions', async ({
  page,
}) => {
  const calls = await calendarApi(page, 'VET')
  await expect(
    page.getByRole('button', { name: 'New appointment' }),
  ).toHaveCount(0)
  await page.getByRole('button', { name: /Milo/ }).click()
  await expect(page.getByText('Edit or reschedule')).toHaveCount(0)
  await page
    .getByRole('combobox', { name: 'New status' })
    .selectOption('CHECKED_IN')
  await page.getByText('Update status').click()
  await expect(page.getByText('Appointment saved.')).toBeVisible()
  expect(calls[0]).toMatchObject({
    next_status: 'CHECKED_IN',
    booking: 'visit',
    tenant: 'a',
  })
})

test('veterinarian enters SOAP fields and saves a draft', async ({ page }) => {
  await api(page, () => [staff])
  let saved: Record<string, unknown> | undefined
  await page.route('**/rest/v1/**', (route) => {
    const url = new URL(route.request().url())
    const target = url.pathname.split('/').pop()
    if (target === 'save_medical_record') {
      saved = route.request().postDataJSON()
      return route.fulfill({ json: 'r1' })
    }
    if (target === 'pets') {
      const pet = {
        id: 'p1',
        name: 'Milo',
        species: 'Cat',
        allergies: 'Synthetic allergy',
        archived: false,
      }
      return route.fulfill({ json: url.searchParams.has('id') ? pet : [pet] })
    }
    if (
      ['medical_records', 'pet_owners', 'pet_owner_links'].includes(
        target ?? '',
      )
    )
      return route.fulfill({ json: [] })
    return route.fallback()
  })
  await login(page)
  await page.getByRole('link', { name: 'Medical Records' }).click()
  await page.getByRole('link', { name: 'New consultation' }).click()
  await page.getByRole('combobox', { name: 'Patient' }).selectOption('p1')
  await expect(
    page.getByText(/Known allergies · Synthetic allergy/),
  ).toBeVisible()
  await page.getByLabel('Chief complaint').fill('Synthetic visit')
  await page.getByLabel('Body weight (kg)').fill('12')
  await expect(page.getByText('Unsaved changes')).toBeVisible()
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page).toHaveURL(web + '/clinic/medical-records/r1')
  expect(saved).toMatchObject({
    tenant: 'a',
    patient: 'p1',
    operation: 'draft',
    content: {
      soap: { chief_complaint: 'Synthetic visit' },
      vitals: { weight_kg: 12 },
    },
  })
})
test('reception cannot open the clinical workspace by URL', async ({
  page,
}) => {
  await api(page, () => [{ ...staff, staff_role: 'RECEPTIONIST' }])
  await login(page)
  await page.goto(web + '/clinic/medical-records/new')
  await expect(page).toHaveURL(web + '/403')
})

async function vaccinationApi(page: Page, role: string) {
  await api(page, () => [{ ...staff, staff_role: role }])
  const calls: Record<string, unknown>[] = []
  await page.route('**/rest/v1/**', (route) => {
    const target = new URL(route.request().url()).pathname.split('/').pop()
    if (target === 'vaccine_record_save') {
      calls.push(route.request().postDataJSON())
      return route.fulfill({ json: 'dose1' })
    }
    if (target === 'vaccine_due_preview')
      return route.fulfill({ json: '2026-02-01' })
    if (target === 'vaccine_catalog')
      return route.fulfill({
        json: [
          {
            id: 'v1',
            name: 'Fixture vaccine',
            code: 'VX',
            species: 'Cat',
            active: true,
            approved_by: 'user',
          },
        ],
      })
    if (target === 'vaccine_due_feed')
      return route.fulfill({
        json: [
          {
            id: 's1',
            pet_id: 'p1',
            vaccine_id: 'v1',
            due_on: '2026-01-01',
            status: 'OVERDUE',
            days_until: -1,
          },
        ],
      })
    if (target === 'pets')
      return route.fulfill({
        json: [{ id: 'p1', name: 'Milo', species: 'Cat', archived: false }],
      })
    if (
      [
        'pet_owners',
        'pet_owner_links',
        'pet_vaccinations',
        'vaccination_record_versions',
      ].includes(target ?? '')
    )
      return route.fulfill({ json: [] })
    return route.fallback()
  })
  await login(page)
  await page.getByRole('link', { name: 'Vaccinations', exact: true }).click()
  return calls
}
test('veterinarian reviews due date and records an audited override', async ({
  page,
}) => {
  const calls = await vaccinationApi(page, 'VET')
  await page.getByRole('link', { name: 'Record scheduled dose' }).click()
  await page.getByLabel('Administered date').fill('2026-01-01')
  await page.getByLabel('Administered dose').fill('Fixture dose')
  await page.getByLabel('Batch or lot number').fill('Fixture lot')
  await expect(
    page.getByText(/Calculated next due date · 2026-02-01/),
  ).toBeVisible()
  await page.getByLabel('Override calculated due date').check()
  await page.getByLabel('Reviewed next due date').fill('2026-02-10')
  await page.getByLabel('Due date override reason').fill('Fixture reason')
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Finalize vaccination' }).click()
  await expect(page).toHaveURL(web + '/clinic/vaccinations/dose1')
  expect(calls[0]).toMatchObject({
    tenant: 'a',
    details: {
      schedule_id: 's1',
      pet_id: 'p1',
      vaccine_id: 'v1',
      next_due: '2026-02-10',
      override_reason: 'Fixture reason',
    },
  })
})

test('reception sees overdue schedules and can open booking without authoring access', async ({
  page,
}) => {
  await vaccinationApi(page, 'RECEPTIONIST')
  await expect(
    page.getByText('OVERDUE', { exact: true }).filter({ visible: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'Arrange appointment' }),
  ).toHaveAttribute('href', '/clinic/appointments?book=1&patient=p1')
  await expect(
    page.getByRole('link', { name: 'Record scheduled dose' }),
  ).toHaveCount(0)
  await page.goto(web + '/clinic/vaccinations/new')
  await expect(page.getByRole('alert')).toContainText('authorized veterinarian')
})

test('vaccination certificate renders a printable PDF with history and batch', async ({
  page,
}) => {
  await vaccinationApi(page, 'VET')
  await page.route('**/rest/v1/rpc/issue_vaccination_certificate', (r) =>
    r.fulfill({ json: 'certificate1' }),
  )
  await page.route('**/rest/v1/vaccination_certificates?*', (r) =>
    r.fulfill({
      json: {
        id: 'certificate1',
        issued_at: '2026-01-01T12:00:00Z',
        content: {
          hospital: 'Willow Hospital',
          patient: 'Milo',
          species: 'Cat',
          breed: null,
          patient_id: 'p1',
          owner: 'Jo Lee',
          history: [
            {
              name: 'Fixture vaccine',
              date: '2026-01-01',
              batch: 'Lot 123',
              vet: 'Dr Casey',
              external: false,
            },
          ],
        },
      },
    }),
  )
  await page.route('**/storage/v1/object/**', (r) =>
    r.fulfill({ status: 404, json: { message: 'No logo' } }),
  )
  await page.route('**/rest/v1/pets?*', (r) => {
    const single = new URL(r.request().url()).searchParams.has('id')
    const pet = {
      id: 'p1',
      clinic_id: 'a',
      name: 'Milo',
      species: 'Cat',
      archived: false,
    }
    return r.fulfill({ json: single ? pet : [pet] })
  })
  await page.goto(web + '/clinic/pets/p1')
  await page.getByRole('tab', { name: 'Vaccinations' }).click()
  const opened = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Issue certificate / PDF' }).click()
  const popup = await opened
  await expect(popup.getByText('Lot 123')).toBeVisible()
  await expect(popup.getByText('Jo Lee', { exact: false })).toBeVisible()
  await expect(
    popup.getByText(/Regulatory certification has not been verified/),
  ).toBeVisible()
  if (page.context().browser()?.browserType().name() === 'chromium') {
    const pdf = await popup.pdf()
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
  }
})

test('hospital notification centre shows delivery history and queues a mock test', async ({
  page,
}) => {
  await api(page, () => [{ ...staff, staff_role: 'CLINIC_ADMIN' }])
  let testRequest: unknown
  await page.route('**/rest/v1/**', (route) => {
    const key = new URL(route.request().url()).pathname.split('/').pop()
    if (key === 'clinic_settings')
      return route.fulfill({
        json: {
          time_zone: 'Asia/Colombo',
          notification_retention_days: 90,
          notification_phone: null,
        },
      })
    if (key === 'notification_queue')
      return route.fulfill({
        json: [
          {
            id: 'j1',
            status: 'SENT',
            channel: 'EMAIL',
            rule: 'MOCK_TEST',
            mock_test: true,
            scheduled_at: '2026-01-01T12:00:00Z',
            attempts: 1,
            max_attempts: 4,
            provider: 'mock',
          },
        ],
      })
    if (key === 'manage_notification') {
      testRequest = route.request().postDataJSON()
      return route.fulfill({ json: 'j2' })
    }
    if (
      [
        'notification_templates',
        'notification_rules',
        'notification_preferences',
        'notification_delivery_attempts',
        'notification_logs',
        'pets',
        'pet_owners',
        'pet_owner_links',
      ].includes(key ?? '')
    )
      return route.fulfill({ json: [] })
    return route.fallback()
  })
  await login(page)
  await page.getByRole('link', { name: 'Notifications', exact: true }).click()
  await expect(page.getByText('Accepted by provider')).toBeVisible()
  await page.getByRole('button', { name: 'View details' }).click()
  await expect(page.getByText('Provider · mock')).toBeVisible()
  await page
    .getByRole('combobox', { name: 'Mock test channel' })
    .selectOption('WHATSAPP')
  await page.getByRole('button', { name: 'Queue mock test' }).click()
  await expect(page.getByText('Notification queued.')).toBeVisible()
  expect(testRequest).toMatchObject({
    tenant: 'a',
    operation: 'test',
    channel: 'WHATSAPP',
  })
  await page.getByRole('link', { name: 'Templates and rules' }).click()
  await page.getByLabel('Subject').fill('Reminder from {{hospital_name}}')
  await page.getByLabel('Message body').fill('Hello {{owner_name}}')
  await page.getByRole('button', { name: 'Preview template' }).click()
  await expect(page.getByText('Hello Alex')).toBeVisible()
})
test('staff cannot open the hospital notification centre', async ({ page }) => {
  await api(page, () => [staff])
  await login(page)
  await page.goto(web + '/clinic/notifications')
  await expect(page).toHaveURL(web + '/403')
})

test('super admin notification monitoring displays aggregate delivery metrics', async ({
  page,
}) => {
  await api(page, () => [platformAdmin])
  await page.route('**/rpc/notification_monitor', (route) =>
    route.fulfill({
      json: {
        total: 8,
        pending: 2,
        sent: 3,
        delivered: 2,
        failed: 1,
        channels: [{ name: 'EMAIL', count: 8 }],
        hospitals: [{ name: 'Willow Hospital', count: 8 }],
        errors: [{ name: 'transient_error', count: 1 }],
        last_attempt: null,
        provider_mode: 'mock',
      },
    }),
  )
  await login(page)
  await page.getByRole('link', { name: 'Notifications', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Notification monitoring' }),
  ).toBeVisible()
  await expect(page.getByText(/^2\s*Delivered$/)).toBeVisible()
  await expect(
    page.getByRole('progressbar', { name: 'Willow Hospital' }),
  ).toBeVisible()
})

test('hospital inbox supports keyboard search, private notes and mobile layout', async ({
  page,
}) => {
  await api(page, () => [staff])
  const date = '2026-01-01T12:00:00Z'
  const responses: Record<string, unknown> = {
    conversations: [
      {
        id: 'c',
        owner_id: 'o',
        channel: 'EMAIL',
        status: 'OPEN',
        updated_at: date,
      },
    ],
    messages: [
      {
        id: 'm',
        conversation_id: 'c',
        kind: 'INBOUND',
        body: 'Hello hospital',
        created_at: date,
      },
    ],
    message_read_receipts: [],
    message_attachments: [],
    inbox_staff: [],
    pet_owner_links: [],
    pets: [],
    pet_owners: [{ id: 'o', first_name: 'Morgan', last_name: 'Example' }],
  }
  let saved: unknown
  await page.route('**/rest/v1/**', (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop()!
    if (name === 'inbox_action') {
      saved = route.request().postDataJSON()
      return route.fulfill({ json: 'c' })
    }
    if (name in responses) return route.fulfill({ json: responses[name] })
    return route.fallback()
  })
  await login(page)
  await page.getByRole('link', { name: /Messages/ }).click()
  const search = page.getByLabel('Search owner')
  await search.fill('absent')
  await expect(page.getByText('No conversations found.')).toBeVisible()
  await search.fill('hello')
  await page.getByRole('link', { name: /Morgan Example/ }).press('Enter')
  await page.getByLabel('Compose').selectOption('note')
  await page.getByLabel(/Staff note/).fill('Private text')
  await page.getByRole('button', { name: 'Save note' }).click()
  await expect(page.getByText('Conversation updated.')).toBeVisible()
  expect(saved).toMatchObject({
    operation: 'note',
    payload: { thread: 'c', body: 'Private text' },
  })
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  await page.setViewportSize({ width: 375, height: 750 })
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375)
})

test('Realtime conversation change refreshes unread count without polling', async ({
  page,
}) => {
  await api(page, () => [staff])
  let push: (() => void) | undefined
  let incoming = false
  await page.route('**/rest/v1/**', (route) => {
    const key = new URL(route.request().url()).pathname.split('/').pop()
    if (key === 'message_read_receipts') return route.fulfill({ json: [] })
    if (key === 'messages')
      return route.fulfill({
        json: incoming ? [{ id: 'one', conversation_id: 'thread' }] : [],
      })
    return route.fallback()
  })
  await page.routeWebSocket(/realtime\/v1\/websocket/, (socket) => {
    socket.onMessage((raw) => {
      const frame = JSON.parse(String(raw))
      const v2 = Array.isArray(frame)
      const [join, ref, topic, event, payload] = v2
        ? frame
        : [frame.join_ref, frame.ref, frame.topic, frame.event, frame.payload]
      if (event !== 'phx_join') return
      const binding = payload.config.postgres_changes[0]
      const send = (event: string, payload: unknown) =>
        socket.send(
          JSON.stringify(
            v2
              ? [join, ref, topic, event, payload]
              : { join_ref: join, ref, topic, event, payload },
          ),
        )
      send('phx_reply', {
        status: 'ok',
        response: { postgres_changes: [{ ...binding, id: 1 }] },
      })
      if (
        binding.filter === 'clinic_id=eq.a' &&
        binding.table === 'conversations'
      )
        push = () =>
          send('postgres_changes', {
            ids: [1],
            data: {
              schema: 'public',
              table: 'conversations',
              type: 'UPDATE',
              columns: [],
              record: { clinic_id: 'a' },
              old_record: {},
            },
          })
    })
  })
  await login(page)
  await expect.poll(() => !!push).toBe(true)
  await expect(
    page.getByRole('link', { name: 'Messages', exact: true }),
  ).toBeVisible()
  incoming = true
  push!()
  await expect(page.getByRole('link', { name: 'Messages (1)' })).toBeVisible()
})

test('hospital reports filter, export and show accessible chart data', async ({
  page,
}) => {
  await api(page, () => [{ ...staff, staff_role: 'CLINIC_ADMIN' }])
  await page.route('**/rpc/reporting_context', (route) =>
    route.fulfill({
      json: {
        name: 'Willow',
        zone: 'Asia/Colombo',
        role: 'CLINIC_ADMIN',
        species: ['Cat'],
      },
    }),
  )
  await page.route('**/rpc/report_metrics*', (route) => {
    const args = route.request().postDataJSON()
    const json =
      args.report === 'patients' && args.species_filter === 'Cat'
        ? [
            { series: 'Summary', label: 'Registered pets', value: 2 },
            { series: 'Species', label: 'Cat', value: 2 },
          ]
        : []
    return route.fulfill({ json })
  })
  await login(page)
  await page.getByRole('link', { name: 'Reports', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Hospital reports' }),
  ).toBeVisible()
  await page.getByLabel('Report', { exact: true }).selectOption('patients')
  await page.getByLabel('Species', { exact: true }).selectOption('Cat')
  await expect(
    page.getByRole('table', { name: 'Species chart data' }),
  ).toBeVisible()
  await page.getByLabel('Reporting period').selectOption('Custom date range')
  await page.getByLabel('From', { exact: true }).fill('2024-02-01')
  await page.getByLabel('Through', { exact: true }).fill('2024-02-29')
  await expect(
    page.getByText('2024-02-01 through 2024-02-29', { exact: true }),
  ).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export CSV' }).click()
  expect((await download).suggestedFilename()).toBe('vetpulse-report.csv')
  const popup = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Print or save PDF' }).click()
  const print = await popup
  await expect(
    print.getByRole('heading', { name: 'Patient analytics' }),
  ).toBeVisible()
  await expect(print.getByRole('row', { name: /Species Cat 2/ })).toBeVisible()
  if (page.context().browser()?.browserType().name() === 'chromium')
    expect((await print.pdf()).subarray(0, 5).toString()).toBe('%PDF-')
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(violations.map((v) => v.id)).toEqual([])
})

test('unassigned staff can reach two-step verification without receiving platform access', async ({
  page,
}) => {
  await api(page, () => [{ ...staff, clinic_id: null, staff_role: null }])
  await page.route('**/auth/v1/user', (r) =>
    r.fulfill({
      json: {
        ...user,
        factors: [{ id: 'factor', factor_type: 'totp', status: 'verified' }],
      },
    }),
  )
  await login(page)
  await page.getByRole('button', { name: 'Two-step verification' }).click()
  await page
    .getByRole('button', { name: 'Continue with authenticator' })
    .click()
  await expect(page.getByLabel('Six-digit authenticator code')).toBeVisible()
  await page.goto(web + '/platform/dashboard')
  await expect(page).toHaveURL(web + '/403')
})

test('MFA recovery requires a verified code before changing the password', async ({
  page,
}) => {
  await api(page, () => [])
  let writes = 0,
    attempts = 0
  await page.route('**/auth/v1/user', (r) => {
    if (r.request().method() === 'PUT') {
      writes++
      return r.fulfill({ json: user })
    }
    return r.fulfill({
      json: {
        ...user,
        factors: [{ id: 'factor', factor_type: 'totp', status: 'verified' }],
      },
    })
  })
  await page.route('**/auth/v1/factors/factor/challenge', (r) =>
    r.fulfill({ json: { id: 'challenge', type: 'totp' } }),
  )
  await page.route('**/auth/v1/factors/factor/verify', (r) =>
    ++attempts === 1
      ? r.fulfill({
          status: 422,
          json: {
            code: 'mfa_verification_failed',
            error_code: 'mfa_verification_failed',
            msg: 'Invalid code',
          },
        })
      : r.fulfill({ json: session }),
  )
  await page.goto(web + '/reset-password#token_hash=fixture')
  await page.getByLabel('New password').fill('new-password')
  await page.getByLabel('Confirm password').fill('new-password')
  await page.getByRole('button', { name: 'Save password' }).click()
  const input = page.getByLabel('Six-digit authenticator code')
  await input.fill('000000')
  await page.getByRole('button', { name: 'Verify and save password' }).click()
  await expect(page.getByRole('alert')).toContainText('Code not accepted')
  expect(writes).toBe(0)
  await input.fill('123456')
  await page.getByRole('button', { name: 'Verify and save password' }).click()
  await expect(page.getByText(/password is set/)).toBeVisible()
  expect(writes).toBe(1)
})

test('invite first administrator then review and create a hospital', async ({
  page,
}) => {
  await api(page, () => [platformAdmin])
  await page.route('**/rpc/platform_dashboard', (r) =>
    r.fulfill({ json: metrics }),
  )
  await page.route('**/rpc/platform_hospitals', (r) =>
    r.fulfill({ json: { total: 0, items: [] } }),
  )
  await page.route('**/functions/v1/staff', (r) =>
    r.fulfill({ json: { code: 'ok' } }),
  )
  await page.route('**/rpc/platform_onboard', (r) =>
    r.fulfill({ json: hospital.id }),
  )
  await page.route('**/rpc/platform_hospital', (r) =>
    r.fulfill({
      json: { ...hospital, admins: ['Alex Example'], subscriptions: [] },
    }),
  )
  await login(page)
  await page.getByRole('link', { name: 'Hospitals', exact: true }).click()
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })
  await button('Invite administrator').click()
  await page.getByLabel('Administrator email').fill(user.email)
  const invite = page.waitForRequest('**/functions/v1/staff')
  await button('Send invitation').click()
  expect((await invite).postDataJSON()).toEqual({
    operation: 'invite_administrator',
    fields: { email: user.email },
  })
  await expect(page.getByText(/Invitation sent/)).toBeVisible()
  await page.keyboard.press('Escape')
  await button('Add hospital').click()
  await page.getByLabel('Hospital name').fill(hospital.name)
  await page.getByLabel('First administrator email').fill(user.email)
  await page.getByLabel('Trial length in days').fill('30')
  await button('Review hospital').click()
  const created = page.waitForRequest('**/rpc/platform_onboard')
  await button('Create hospital').click()
  expect((await created).postDataJSON()).toMatchObject({
    hospital_name: hospital.name,
    admin_email: user.email,
    trial_days: 30,
  })
  await expect(page.getByText('Alex Example')).toBeVisible()
})
