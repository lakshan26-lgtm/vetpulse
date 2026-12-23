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
  await page.goto(origin + '/login')
  await expect(page.getByText(/Synthetic data only/)).toBeVisible()
  await page.getByLabel('Email address').fill('demo@example.invalid')
  await page.getByLabel('Password', { exact: true }).fill('DemoOnly123!')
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
  expect(failures).toEqual([])
  for (const path of ['pets', 'rpc/save_directory']) {
    const response = await page.request.post(origin + '/rest/v1/' + path, {
      maxRedirects: 0,
      headers: { authorization: 'Bearer demo-session' },
      data: {},
    })
    expect(response.status()).toBe(403)
  }
} finally {
  await browser.close()
}
