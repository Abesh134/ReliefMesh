// Renders the app icons from public/favicon.svg. Needs an installed Chrome.
import { readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const paths = readFileSync('public/favicon.svg', 'utf8').replace(/<rect[^>]*>/, '')
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
for (const [file, size, scale] of [
  ['icon-192.png', 192, 0.74],
  ['icon-512.png', 512, 0.74],
  ['icon-maskable-512.png', 512, 0.58],
  ['apple-touch-icon.png', 180, 0.7],
]) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(
    `<style>body{margin:0;height:100vh;display:grid;place-items:center;background:#F7F8F5}svg{width:${scale * 100}%}</style>${paths}`,
  )
  await page.screenshot({ path: `public/${file}` })
}
await browser.close()
