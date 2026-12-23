import { test, expect } from '@playwright/test'
test('responsive keyboard dialog with reduced motion and enlarged text', async ({
  page,
  browserName,
}) => {
  test.setTimeout(90000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const width of [360, 390, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 860 })
    const start = performance.now()
    await page.goto('/')
    const trigger = page.getByRole('button', { name: 'Personalize' })
    await expect(trigger).toBeVisible()
    console.log(
      browserName,
      width,
      'welcome visible ms',
      Math.round(performance.now() - start),
    )
    await page.addStyleTag({ content: 'html { font-size: 200% !important }' })
    await trigger.focus()
    await trigger.press('Enter')
    const input = page.getByLabel('First name')
    await expect(input).toBeFocused()
    await input.press('Enter')
    await expect(page.getByRole('alert')).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
    await input.press('Escape')
    await expect(trigger).toBeFocused()
  }
})
