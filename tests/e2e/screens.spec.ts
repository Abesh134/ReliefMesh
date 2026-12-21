import { expect, test } from '@playwright/test'
import { createRequest, importImage, newPhone, noSidewaysScroll, serve, setUpExercise, shot } from './support.ts'

const WIDTHS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
]

for (const viewport of WIDTHS) {
  test(`screens at ${viewport.width}px`, async ({ browser }) => {
    const server = await serve()
    const touch = viewport.width < 1024
    const { context, page } = await newPhone(browser, server.url, { viewport, hasTouch: touch, isMobile: touch })
    const prefix = `${touch ? 'mobile' : 'desktop'}-${viewport.width}`.replace('mobile-768', 'tablet-768')

    const capture = async (name: string) => {
      await page.waitForTimeout(450)
      await noSidewaysScroll(page)
      const small = await page.evaluate(() =>
        [...document.querySelectorAll('a, button, summary, input:not(.sr-only), label:has(input.sr-only)')]
          .filter((el) => (el as HTMLElement).checkVisibility() && !el.closest('.sr-only') && !el.classList.contains('sr-only'))
          .filter((el) => {
            // A control inside a label, or an input in a framed field, is as large as its container.
            const box = (el.closest('label') ?? el).getBoundingClientRect()
            return box.height < 43.5 || box.width < 43.5
          })
          .map((el) => `${el.tagName} "${el.textContent}"`),
      )
      expect(small, `small touch areas on ${name}`).toEqual([])
      await shot(page, `${prefix}-${name}`)
    }

    await capture('home-empty')
    await setUpExercise(page, 'A')
    await page.getByRole('link', { name: 'New request' }).click()
    await capture('form')
    await page.getByRole('link', { name: 'ReliefMesh' }).click()
    await createRequest(page)
    await capture('request')
    await page.getByRole('link', { name: 'Share request' }).click()
    await capture('qr')
    await page.getByRole('button', { name: 'Show full screen' }).click()
    await shot(page, `${prefix}-qr-full`, false)
    const code = await page.screenshot()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Show full screen' })).toBeFocused()

    await setUpExercise(page, 'B')
    await page.goto(`${server.url}/#/scan`)
    await capture('scan')
    await importImage(page, code)
    await expect(page.getByRole('button', { name: 'Import request' })).toBeVisible()
    await capture('import-preview')
    await page.getByRole('button', { name: 'Import request' }).click()
    await page.goto(`${server.url}/#/plan`)
    await capture('plan-before-sync')
    await page.getByRole('button', { name: 'Simulate sync' }).click()
    await expect(page.getByText('1 pair, 2 requests')).toBeVisible()
    await capture('plan-review')
    await page.getByRole('radio', { name: 'RM-001' }).check()
    await page.getByRole('button', { name: 'Confirm overlap' }).click()
    await capture('plan-600')
    await page.getByLabel('Food packets').fill('800')
    await page.getByRole('button', { name: 'Update stock' }).click()
    await capture('plan-800')
    await page.goto(`${server.url}/#/`)
    await capture('home')
    await page.goto(`${server.url}/#/setup`)
    await capture('setup')
    await context.close()
    await server.stop()
  })
}
