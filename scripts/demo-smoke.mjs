import { chromium, expect } from '@playwright/test'
import { URL } from 'node:url'
import process from 'node:process'

const origin = 'http://127.0.0.1:5188'
const browser = await chromium.launch({
  channel: process.env.DEMO_BROWSER || 'chrome',
})
try {
  const page = await browser.newPage({ serviceWorkers: 'block' })
  const failures = []
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === origin) return route.continue()
    failures.push(url.hostname)
    return route.abort()
  })
  page.on('response', (r) => {
    if (r.status() >= 400) failures.push(new URL(r.url()).pathname)
  })
  page.on('pageerror', (e) => failures.push(e.message))
  await page.goto(origin + '/forgot-password')
  await expect(page.getByText(/does not send reset emails/)).toBeVisible()
  await page.getByRole('link', { name: 'Back to sign in' }).click()
  await expect(page.getByText(/Synthetic data only/)).toBeVisible()
  await expect(page.getByLabel('Email address')).toHaveValue(
    'demo@example.invalid',
  )
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue(
    'DemoOnly123!',
  )
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByText('Welcome, Casey')).toBeVisible()
  for (const [link, records] of [
    ['Pets', ['Milo', 'Luna', 'Teddy', 'Poppy']],
    ['Pet Owners', ['Amara Silva', 'Leila Perera', 'Noah Fern']],
  ]) {
    await page.getByRole('link', { name: link, exact: true }).click()
    for (const name of records)
      await expect(page.getByText(name, { exact: true }).first()).toBeVisible()
  }
  await page
    .getByRole('link', { name: 'Staff Management', exact: true })
    .click()
  const button = (name) => page.getByRole('button', { name, exact: true })
  await button('Add user').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('First name').fill('Nila')
  await dialog.getByLabel('Last name').fill('Test')
  await dialog.getByLabel('Email address').fill('nila@example.invalid')
  await dialog.getByRole('button', { name: 'Add user' }).click()
  const row = page.getByRole('row').filter({ hasText: 'nila@example.invalid' })
  await expect(row).toContainText('Veterinarian')
  await row.getByRole('button', { name: 'Edit staff' }).click()
  await dialog.getByLabel('First name').fill('Nina')
  await dialog.getByLabel('Hospital role').selectOption('RECEPTIONIST')
  await button('Save changes').click()
  await button('Confirm').click()
  await expect(row).toContainText('Nina Test')
  await page.reload()
  await expect(row).toContainText('Receptionist')
  await row.getByRole('button', { name: 'Deactivate', exact: true }).click()
  await button('Confirm').click()
  await expect(row).toContainText('Inactive')
  await row.getByRole('button', { name: 'Activate', exact: true }).click()
  await button('Confirm').click()
  await expect(row.getByText('Active', { exact: true })).toBeVisible()
  expect(failures).toEqual([])
} finally {
  await browser.close()
}
