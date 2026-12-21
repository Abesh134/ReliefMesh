import { defineConfig } from '@playwright/test'

// Uses the installed Chrome, so no browser download is needed. Every test starts its own
// server and browser profile, which lets them run side by side.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  use: { channel: 'chrome', trace: 'retain-on-failure' },
})
