import { mkdtempSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { QRCodeSVG } from 'qrcode.react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
}

/** Serves a production build. `stop` really closes the port, which is a stricter test than a flag. */
export async function serve(root = 'dist') {
  const server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname
    const file = join(root, normalize(path === '/' ? 'index.html' : path))
    readFile(file).then(
      (body) => {
        res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' })
        res.end(body)
      },
      () => res.writeHead(404).end(),
    )
  })
  await new Promise<void>((resolve) => server.listen(0, resolve))
  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}`,
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve())
        server.closeAllConnections()
      }),
  }
}

/** Collects anything that would show up red in the console or network panel. */
export function watch(page: Page) {
  const problems: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`)
  })
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`))
  page.on('requestfailed', (r) => problems.push(`request failed: ${r.url()}`))
  return problems
}

export async function openReady(context: BrowserContext, url: string): Promise<Page> {
  const page = context.pages()[0] ?? (await context.newPage())
  await page.goto(url)
  await expect(page.getByText('Offline ready', { exact: true })).toBeVisible()
  return page
}

export const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } as const

export async function newPhone(browser: Browser, url: string, options: object = PHONE) {
  const context = await browser.newContext({ ...options, acceptDownloads: true })
  return { context, page: await openReady(context, url) }
}

export async function setUpExercise(page: Page, phone: 'A' | 'B') {
  await page.goto('/#/setup'.replace(/^/, new URL(page.url()).origin))
  await page.getByRole('button', { name: new RegExp(`Phone ${phone} ·`) }).click()
  await page.getByRole('button', { name: 'Clear and set up' }).click()
  await expect(page.getByRole('heading', { name: 'Field requests' })).toBeVisible()
  await expect(page.getByText('Fictional demo register')).toBeVisible()
}

export interface Entered {
  place?: string
  people: string
  food?: string
  water?: string
  kits?: string
  urgency?: string
}

export async function fillRequest(page: Page, r: Entered) {
  if (r.place) {
    await page.getByText('Another place').click()
    await page.getByLabel('Place name').fill(r.place)
  } else await page.getByText('Feni Shelter A', { exact: true }).click()
  await page.getByLabel('People needing help').fill(r.people)
  await page.getByLabel('Food packets').fill(r.food ?? '')
  await page.getByLabel('Water bottles').fill(r.water ?? '')
  await page.getByLabel('Shelter kits').fill(r.kits ?? '')
  await page.getByText(r.urgency ?? 'Critical', { exact: true }).click()
}

export const RM001: Entered = { people: '500', food: '500', water: '1000', kits: '50' }

export async function createRequest(page: Page, r: Entered = RM001): Promise<string> {
  await page.getByRole('link', { name: 'New request' }).click()
  await fillRequest(page, r)
  await page.getByRole('button', { name: 'Save on this phone' }).click()
  await expect(page.getByText('Saved locally on this phone')).toBeVisible()
  return page.url().split('/request/')[1]!
}

export interface Stored {
  requests: Record<string, unknown>[]
  records: Record<string, unknown>[]
  decisions: Record<string, unknown>[]
  conflicts: Record<string, unknown>[]
}

/** Reads IndexedDB directly, without going through the app. */
export function readStored(page: Page, name = 'reliefmesh-exercise'): Promise<Stored> {
  return page.evaluate(async (dbName) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open(dbName)
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    const all = (store: string) =>
      new Promise<Record<string, unknown>[]>((resolve, reject) => {
        const get = db.transaction(store).objectStore(store).getAll()
        get.onsuccess = () => resolve(get.result as Record<string, unknown>[])
        get.onerror = () => reject(get.error)
      })
    const out = {
      requests: await all('requests'),
      records: await all('records'),
      decisions: await all('decisions'),
      conflicts: await all('conflicts'),
    }
    db.close()
    return out
  }, name)
}

/** A PNG of a code holding arbitrary text, made the same way the app makes its own. */
export async function qrImage(page: Page, text: string): Promise<Buffer> {
  const svg = renderToStaticMarkup(createElement(QRCodeSVG, { value: text, level: 'M', marginSize: 4, size: 640 }))
  const tab = await page.context().browser()!.newPage({ viewport: { width: 640, height: 640 } })
  await tab.setContent(`<style>body{margin:0}</style>${svg}`)
  const png = await tab.screenshot()
  await tab.close()
  return png
}

export async function importImage(page: Page, buffer: Buffer, name = 'code.png') {
  await page.getByLabel('Choose QR image').setInputFiles({ name, mimeType: 'image/png', buffer })
}

/** Turns a screenshot into a still 640×480 video that Chrome can present as a camera. */
export async function cameraVideo(page: Page, png: Buffer): Promise<string> {
  const luma = await page.evaluate(async (b64) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob())
    const canvas = new OffscreenCanvas(640, 480)
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#777'
    ctx.fillRect(0, 0, 640, 480)
    const scale = Math.min(400 / image.width, 400 / image.height)
    const [w, h] = [image.width * scale, image.height * scale]
    ctx.drawImage(image, (640 - w) / 2, (480 - h) / 2, w, h)
    const { data } = ctx.getImageData(0, 0, 640, 480)
    let out = ''
    for (let i = 0; i < data.length; i += 4) out += String.fromCharCode(16 + Math.round((data[i]! * 219) / 255))
    return btoa(out)
  }, png.toString('base64'))
  const frame = Buffer.concat([Buffer.from('FRAME\n'), Buffer.from(luma, 'base64'), Buffer.alloc((640 * 480) / 2, 128)])
  const file = join(mkdtempSync(join(tmpdir(), 'reliefmesh-')), 'camera.y4m')
  writeFileSync(file, Buffer.concat([Buffer.from('YUV4MPEG2 W640 H480 F10:1 Ip A1:1 C420jpeg\n'), frame, frame]))
  return file
}

export async function noSidewaysScroll(page: Page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(extra, 'page scrolls sideways').toBeLessThanOrEqual(0)
}

/** Grows the window to the page first, so fixed bars sit at the edges as they do on a phone. */
export async function shot(page: Page, name: string, fullPage = true) {
  const size = page.viewportSize()!
  if (fullPage) {
    const height = await page.evaluate(() => document.documentElement.scrollHeight)
    await page.setViewportSize({ width: size.width, height: Math.max(size.height, height) })
    await page.waitForTimeout(150)
  }
  // Short confirmations are hidden so they do not cover the screen being recorded.
  await page.screenshot({ path: `docs/screenshots/${name}.png`, style: '[data-flash]{display:none}' })
  if (fullPage) await page.setViewportSize(size)
}
