import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
const url = 'http://127.0.0.1:5199/design-system'
test('production excludes design system', async ({ page }) => {
  await page.goto('/design-system')
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('img', { name: 'VetPulse' })).toBeVisible()
})
for (const mode of ['light', 'dark']) {
  test(mode + ' showcase accessibility and contrast', async ({ page }) => {
    test.setTimeout(120000)
    await page.goto(url)
    await expect(
      page.getByRole('heading', { name: 'Design system' }),
    ).toBeVisible()
    if (mode === 'dark') await page.getByLabel('Switch to dark mode').click()
    await page.reload()
    await expect(
      page.getByLabel(
        mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
      ),
    ).toBeVisible()
    for (const section of [
      'Foundations',
      'Controls',
      'Data display',
      'Overlays',
      'Feedback',
      'Layouts',
    ]) {
      await page.getByRole('link', { name: section }).click()
      await expect(page.locator('h1')).toHaveText(
        section === 'Foundations' ? 'Design system' : section,
      )
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect
        .soft(
          violations.map((v) => [v.id, v.nodes.map((n) => n.failureSummary)]),
          section,
        )
        .toEqual([])
    }
  })
}
test('navigation, overlays and controls', async ({ page }) => {
  await page.goto(url)
  await page.getByLabel('Collapse sidebar').click()
  await page.getByLabel('Expand sidebar').click()
  await page.getByRole('link', { name: 'Data display' }).click()
  await page.getByLabel('Next page').click()
  await expect(page.getByRole('cell', { name: 'Drawer' })).toBeVisible()
  await page.getByRole('link', { name: 'Overlays' }).click()
  await page.getByText('Reset preview').click()
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await page.getByText('Confirm').click()
  await expect(page.getByText('Preview reset')).toBeVisible()
  await page.getByText('Open dialog').click()
  await page.keyboard.press('Escape')
  await expect(page.getByText('Open dialog')).toBeFocused()
  await page.getByRole('link', { name: 'Feedback' }).click()
  await page.getByRole('tab', { name: 'Error' }).click()
  await expect(page.getByRole('alert')).toHaveText(/Unable/)
  await page.getByLabel('User menu').click()
  await page.getByText('View layouts').click()
  for (const name of [
    'Authentication',
    'Hospital Admin',
    'Veterinary staff',
    'Super Admin',
  ]) {
    await page.getByRole('button', { name, exact: true }).click()
    await page.getByText('Back to layouts').click()
  }
})
test('mobile drawer and reflow', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 })
  await page.goto(url)
  for (const label of [
    'Controls',
    'Data display',
    'Feedback',
    'Overlays',
    'Layouts',
    'Foundations',
  ]) {
    await page.getByLabel('Open navigation').click()
    await page.getByRole('link', { name: label }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(page.locator('h1')).toHaveText(
      label === 'Foundations' ? 'Design system' : label,
    )
    expect
      .soft(
        await page.evaluate(() => document.documentElement.scrollWidth),
        label,
      )
      .toBe(320)
  }
})
test('welcome page and greeting dialog meet automated AA checks', async ({
  page,
}) => {
  await page.goto('/')
  for (const dark of [false, true]) {
    if (dark) await page.getByLabel('Switch to dark mode').click()
    for (const dialog of [false, true]) {
      if (dialog)
        await page.getByRole('button', { name: 'Personalize' }).click()
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect
        .soft(
          violations.map((v) => [v.id, v.nodes.map((n) => n.failureSummary)]),
        )
        .toEqual([])
    }
    await page.keyboard.press('Escape')
  }
})
