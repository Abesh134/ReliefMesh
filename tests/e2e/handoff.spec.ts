import { readFileSync } from 'node:fs'
import { chromium, expect, test, type Page } from '@playwright/test'
import {
  cameraVideo,
  createRequest,
  importImage,
  newPhone,
  openReady,
  PHONE,
  qrImage,
  readStored,
  serve,
  setUpExercise,
  shot,
  watch,
} from './support.ts'

const chartText = (page: Page) => page.locator('figure details li').allTextContents()

test('checks 3 to 9: full exercise between two installations, offline', async ({ browser }) => {
  const server = await serve()
  const a = await newPhone(browser, server.url)
  const b = await newPhone(browser, server.url)
  await a.context.setOffline(true)
  await b.context.setOffline(true)
  await server.stop()
  const problems = [watch(a.page), watch(b.page)]

  await setUpExercise(a.page, 'A')
  const id = await createRequest(a.page)
  await a.page.getByRole('link', { name: 'Share request' }).click()
  const code = a.page.getByRole('img', { name: /QR code/ })
  await expect(code).toBeVisible()
  const screen = await a.page.screenshot()
  const download = a.page.waitForEvent('download')
  await a.page.getByRole('button', { name: 'Download PNG' }).click()
  const png = readFileSync(await (await download).path())
  await a.page.getByRole('link', { name: /Back to/ }).click()
  await expect(a.page.getByRole('link', { name: 'Edit' })).toHaveCount(0)

  // 3. A full screenshot of phone A, decoded by the app's own scanner on phone B.
  const { page } = b
  await setUpExercise(page, 'B')
  await page.getByRole('link', { name: 'Scan QR' }).click()
  await importImage(page, screen)
  await expect(page.getByRole('heading', { name: 'Check this request' })).toBeVisible()
  expect((await readStored(page)).requests).toHaveLength(3)
  await page.getByRole('button', { name: 'Import request' }).click()
  await expect(page.getByText('Saved locally as RM-001')).toBeVisible()
  const sent = (await readStored(a.page)).requests[0]!
  let stored = await readStored(page)
  const received = stored.requests.find((r) => r.id === id)!
  expect({ ...received, status: null }).toEqual({ ...sent, status: null })
  expect(received.status).toBe('imported')

  // 4. The downloaded PNG of the same request changes nothing.
  await page.getByRole('button', { name: 'Scan another' }).click()
  await importImage(page, png)
  await page.getByRole('button', { name: 'Import request' }).click()
  await expect(page.getByText('Already on this phone')).toBeVisible()
  expect((await readStored(page)).requests).toHaveLength(4)

  // 6. Overlap with the independent report.
  await page.getByRole('link', { name: 'Coordinator' }).click()
  await page.getByRole('button', { name: 'Simulate sync' }).click()
  await expect(page.getByText('1 pair, 2 requests held back from totals')).toBeVisible()
  await expect(page.getByText(/2 shelters, 500 reported people counted, 2 requests awaiting review/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Confirm overlap' })).toBeDisabled()
  await page.getByRole('button', { name: 'Keep both' }).click()
  await expect(page.getByText(/3 shelters, 1,500 reported people counted/)).toBeVisible()
  await page.reload()
  await expect(page.getByText(/3 shelters, 1,500 reported people counted/)).toBeVisible()
  await page.getByRole('button', { name: /^Undo/ }).click()
  await page.getByRole('radio', { name: 'RM-001' }).check()
  await page.getByRole('button', { name: 'Confirm overlap' }).click()
  await expect(page.getByText(/3 shelters, 1,000 reported people counted/)).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Simulate sync' }).click()
  await expect(page.getByText('Nothing new to consolidate')).toBeVisible()
  await expect(page.getByText(/3 shelters, 1,000 reported people counted$/)).toBeVisible()
  await expect(page.getByText('Nothing to review')).toBeVisible()
  stored = await readStored(page)
  expect([stored.requests.length, stored.decisions.length]).toEqual([4, 1])

  // 600/1200/60 against 1,000/2,000/100.
  for (const text of ['Demand 1,000 · 400 short', 'Demand 2,000 · 800 short', 'Demand 100 · 40 short']) {
    await expect(page.getByText(text)).toBeVisible()
  }
  expect(await chartText(page)).toEqual([
    'Feni Shelter A: 300 of 500 packets, 200 unmet.',
    'Feni Shelter B: 180 of 300 packets, 120 unmet.',
    'Feni Shelter C: 120 of 200 packets, 80 unmet.',
  ])
  await page.getByRole('button', { name: 'Save plan draft' }).click()
  await expect(page.getByText('It matches these figures.')).toBeVisible()

  const setStock = async (values: Record<string, string>) => {
    for (const [label, value] of Object.entries(values)) await page.getByLabel(label).fill(value)
    await page.getByRole('button', { name: 'Update stock' }).click()
    await expect(page.getByRole('button', { name: 'Update stock' })).toBeDisabled()
  }

  // 9. 600 becomes 800, and the saved draft is marked out of date.
  await setStock({ 'Food packets': '800' })
  await expect(page.getByText('Demand 1,000 · 200 short')).toBeVisible()
  expect(await chartText(page)).toEqual([
    'Feni Shelter A: 400 of 500 packets, 100 unmet.',
    'Feni Shelter B: 240 of 300 packets, 60 unmet.',
    'Feni Shelter C: 160 of 200 packets, 40 unmet.',
  ])
  await expect(page.getByText(/is out of date/)).toBeVisible()

  // 7. No stock at all.
  await setStock({ 'Food packets': '0', 'Water bottles': '0', 'Shelter kits': '0' })
  for (const item of ['Food packets', 'Water bottles', 'Shelter kits']) {
    await page.getByRole('button', { name: item }).click()
    const lines = await chartText(page)
    expect(lines).toHaveLength(3)
    for (const line of lines) expect(line).toContain(': 0 of')
  }

  // 8. More stock than demand.
  await setStock({ 'Food packets': '1500', 'Water bottles': '2500', 'Shelter kits': '101' })
  for (const text of ['500 unused', '500 unused', '1 unused']) await expect(page.getByText(text).first()).toBeVisible()
  expect(await chartText(page)).toContain('Feni Shelter A: 50 of 50 kits, 0 unmet.')

  // An invalid edit is refused and the last saved stock stays in use.
  await page.getByLabel('Food packets').fill('-5')
  await page.getByRole('button', { name: 'Update stock' }).click()
  await expect(page.getByText('Use digits only')).toBeVisible()
  await expect(page.getByText('Demand 1,000 · 500 unused')).toBeVisible()

  // Reset returns to the start.
  await setUpExercise(page, 'B')
  stored = await readStored(page)
  expect([stored.requests.length, stored.decisions.length]).toEqual([3, 0])

  expect(problems.flat()).toEqual([])
  await a.context.close()
  await b.context.close()
})

test('camera path with a simulated video feed: scan, import, tracks released', async ({ browser }) => {
  const server = await serve()
  const a = await newPhone(browser, server.url)
  await setUpExercise(a.page, 'A')
  const place = 'ছাগলনাইয়া উচ্চ বিদ্যালয় (২য় তলা)'
  await createRequest(a.page, { place, people: '৩২০', food: '320', water: '640' })
  await a.page.getByRole('link', { name: 'Share request' }).click()
  const video = await cameraVideo(a.page, await a.page.getByRole('img', { name: /QR code/ }).screenshot())

  const camera = await chromium.launch({
    channel: 'chrome',
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-video-capture=${video}`,
    ],
  })
  const context = await camera.newContext(PHONE)
  // Keeps every stream the page opens, to see whether its tracks were ended.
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
  const states = () =>
    page.evaluate(() => (window as unknown as { openedTracks: MediaStreamTrack[] }).openedTracks.map((t) => t.readyState))
  const page = await openReady(context, server.url)
  const problems = watch(page)

  await page.getByRole('link', { name: 'Scan QR' }).click()
  await page.getByRole('button', { name: 'Open camera' }).click()
  await expect(page.getByRole('heading', { name: 'Check this request' })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('heading', { name: place })).toBeVisible()
  await expect.poll(states).toEqual(['ended'])
  await page.getByRole('button', { name: 'Import request' }).click()
  await expect(page.getByText('Saved locally as RM-001')).toBeVisible()
  const { requests } = await readStored(page, 'reliefmesh')
  expect(requests).toHaveLength(1)
  expect(requests[0]).toMatchObject({ locationName: place, affectedPeople: 320, status: 'imported' })

  // Leaving at different moments, including before the camera has finished starting.
  for (const wait of [0, 30, 400]) {
    // Tapping the tab again also clears the last result.
    await page.getByRole('link', { name: 'Scan', exact: true }).click()
    await page.getByRole('button', { name: 'Open camera' }).click()
    await page.waitForTimeout(wait)
    await page.goto(`${server.url}/#/plan`)
    await expect(page.getByRole('heading', { name: 'Supply plan' })).toBeVisible()
    await expect.poll(async () => (await states()).every((s) => s === 'ended')).toBe(true)
  }
  expect(problems).toEqual([])
  await camera.close()
  await a.context.close()
  await server.stop()
})

test('check 5: bad codes, bad images, blocked camera and a changed copy leave data alone', async ({ browser }) => {
  const server = await serve()
  const { context, page } = await newPhone(browser, server.url)
  await setUpExercise(page, 'B')
  const before = await readStored(page)
  const seed = before.requests.find((r) => r.id === 'b7f3d5c8-2e90-4a61-8d4f-1e6c9b0a7d04')!
  const wire = {
    v: 1, i: seed.id, s: 'FENI-A', l: 'Feni Shelter A', p: 500, f: 500, w: 1000, k: 50,
    u: 'critical', t: seed.createdAt, d: seed.sourceDeviceId,
  }
  await page.goto(`${server.url}/#/scan`)

  for (const [text, message] of [
    ['https://example.com/pay', 'This is not a ReliefMesh request code.'],
    ['<img src=x onerror=alert(1)>', 'This is not a ReliefMesh request code.'],
    [JSON.stringify({ ...wire, v: 2 }), 'cannot read'],
    [JSON.stringify({ ...wire, p: -4 }), 'invalid people count'],
    [JSON.stringify({ ...wire, status: 'confirmed' }), 'missing, extra or impossible'],
  ] as const) {
    await importImage(page, await qrImage(page, text))
    await expect(page.getByText(message)).toBeVisible()
    expect(new URL(page.url()).origin).toBe(server.url)
  }
  await importImage(page, Buffer.from('not an image'))
  await expect(page.getByText('That file could not be opened')).toBeVisible()
  await importImage(page, await page.screenshot())
  await expect(page.getByText('No QR code found in that image')).toBeVisible()

  // Permission is not granted in this browser, which is what a refusal looks like.
  await page.getByRole('button', { name: 'Open camera again' }).click()
  await expect(page.getByText(/Camera access is blocked|No camera found/)).toBeVisible()
  await shot(page, 'mobile-390-camera-unavailable')
  expect(await readStored(page)).toEqual(before)

  await importImage(page, await qrImage(page, JSON.stringify({ ...wire, p: 900 })))
  await page.getByRole('button', { name: 'Import request' }).click()
  await expect(page.getByText('Conflict with RM-004')).toBeVisible()
  const after = await readStored(page)
  expect(after.requests).toEqual(before.requests)
  expect(after.conflicts).toHaveLength(1)
  await page.getByRole('link', { name: 'Open RM-004' }).click()
  await expect(page.getByText('Conflict: a different copy')).toBeVisible()
  await shot(page, 'mobile-390-conflict')
  await context.close()
  await server.stop()
})
