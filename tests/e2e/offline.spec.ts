import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, expect, test } from '@playwright/test'
import { createRequest, fillRequest, openReady, PHONE, readStored, RM001, serve, setUpExercise, watch } from './support.ts'

test('checks 1 and 2: saves offline, then a closed browser reopens with data and every route', async () => {
  test.slow() // Starts Chrome three times.
  const server = await serve()
  const profile = mkdtempSync(join(tmpdir(), 'reliefmesh-profile-'))
  const launch = () => chromium.launchPersistentContext(profile, { channel: 'chrome', ...PHONE })

  // Online once, visiting only the first screen.
  let context = await launch()
  await openReady(context, server.url)
  await context.close()
  await server.stop()

  // From here nothing is listening on that origin.
  context = await launch()
  let page = context.pages()[0]!
  await context.setOffline(true)
  const problems = watch(page)
  await page.goto(server.url)
  await expect(page.getByText('No network', { exact: true })).toBeVisible()
  await setUpExercise(page, 'A')
  const id = await createRequest(page)
  const { requests, records } = await readStored(page)
  expect(requests).toHaveLength(1)
  expect(requests[0]).toMatchObject({
    id,
    schemaVersion: 1,
    shelterId: 'FENI-A',
    locationName: 'Feni Shelter A',
    affectedPeople: 500,
    resources: { foodPackets: 500, waterBottles: 1000, shelterKits: 50 },
    urgency: 'critical',
    status: 'pending',
  })
  expect(records[0]).toMatchObject({ requestId: id, label: 'RM-001' })
  await context.close()

  context = await launch()
  page = context.pages()[0]!
  await context.setOffline(true)
  problems.push(...watch(page))
  await page.goto(server.url)
  await expect(page.getByRole('link', { name: /RM-001.*Feni Shelter A/ })).toBeVisible()
  // A full load of each route, so nothing relies on what was already in memory.
  for (const [route, heading] of [
    ['/new', 'New request'],
    [`/request/${id}`, 'Feni Shelter A'],
    [`/request/${id}/edit`, 'Edit RM-001'],
    [`/request/${id}/share`, 'Feni Shelter A'],
    ['/scan', 'Scan a request'],
    ['/plan', 'Supply plan'],
    ['/setup', 'Exercise setup'],
  ]) {
    await page.goto(`${server.url}/#${route}`)
    await page.reload()
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible()
  }
  const font = await page.evaluate(() => document.fonts.check('16px "IBM Plex Sans"'))
  expect(font).toBe(true)
  expect(problems).toEqual([])
  await context.close()
})

test('a new build waits for a deliberate refresh and never reloads a form', async ({ browser }) => {
  const root = mkdtempSync(join(tmpdir(), 'reliefmesh-build-'))
  cpSync('dist', root, { recursive: true })
  const server = await serve(root)
  const context = await browser.newContext(PHONE)
  const page = await openReady(context, server.url)
  const other = await context.newPage()
  await other.goto(`${server.url}/#/new`)
  await fillRequest(other, RM001)

  const sw = join(root, 'sw.js')
  writeFileSync(sw, `${readFileSync(sw, 'utf8')}\n// next build`)
  await page.evaluate(async () => (await navigator.serviceWorker.ready).update())
  await expect(page.getByText('A new version is ready.')).toBeVisible()
  await expect(other.getByText('Save or leave this form first')).toBeVisible()
  await expect(other.getByRole('button', { name: 'Refresh now' })).toHaveCount(0)

  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Refresh now' }).click()])
  await expect(page.getByText('A new version is ready.')).toHaveCount(0)
  await expect(other.getByLabel('People needing help')).toHaveValue('500')
  await other.getByRole('button', { name: 'Save on this phone' }).click()
  await expect(other.getByText('Saved locally on this phone')).toBeVisible()
  await context.close()
  await server.stop()
})
