import { chromium, expect, test } from '@playwright/test'
import { createServer } from 'vite'
import { cameraVideo, PHONE, qrImage, watch } from './support.ts'

// Strict Mode only mounts twice in development builds, so this one uses the dev server.
test('Strict Mode opens the camera twice and still ends every track', async ({ page: helper }) => {
  const server = await createServer({ server: { port: 0, host: 'localhost' }, logLevel: 'error' })
  await server.listen()
  const url = server.resolvedUrls!.local[0]!
  const wire = {
    v: 1, i: 'b7f3d5c8-2e90-4a61-8d4f-1e6c9b0a7d04', s: 'FENI-B', l: 'Feni Shelter B', p: 300, f: 300, w: 600, k: 30,
    u: 'high', t: '2026-12-21T03:40:00.000Z', d: 'e3c9a1d2-5b76-4f4a-8a83-b2d4f6b8ca04',
  }
  const video = await cameraVideo(helper, await qrImage(helper, JSON.stringify(wire)))
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${video}`],
  })
  const context = await browser.newContext(PHONE)
  await context.addInitScript(() => {
    const tracks: MediaStreamTrack[] = []
    Object.assign(window, { openedTracks: tracks })
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async (c) => {
      const stream = await original(c)
      tracks.push(...stream.getTracks())
      return stream
    }
  })
  const page = await context.newPage()
  const problems = watch(page)
  await page.goto(`${url}#/scan`)
  await page.getByRole('button', { name: 'Open camera' }).click()
  await expect(page.getByRole('heading', { name: 'Feni Shelter B' })).toBeVisible({ timeout: 20_000 })
  const states = () =>
    page.evaluate(() => (window as unknown as { openedTracks: MediaStreamTrack[] }).openedTracks.map((t) => t.readyState))
  await expect.poll(states).toEqual(['ended', 'ended'])
  expect(problems).toEqual([])
  await browser.close()
  await server.close()
})
