import { expect, test } from '@playwright/test'
import { createRequest, fillRequest, newPhone, readStored, RM001, serve, setUpExercise, shot } from './support.ts'

test('validation, storage failure, double submit and unsaved work', async ({ browser }) => {
  const server = await serve()
  const { context, page } = await newPhone(browser, server.url)
  await page.getByRole('link', { name: 'New request' }).click()
  const save = page.getByRole('button', { name: 'Save on this phone' })
  await save.click()
  await expect(page.getByText('Not saved. 4 answers need attention.')).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Feni Shelter A' })).toBeFocused()
  await shot(page, 'mobile-390-form-errors')

  // Storage refuses the write once: values stay, nothing is half-written, retry works.
  await fillRequest(page, RM001)
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add = function () {
      IDBObjectStore.prototype.add = original
      throw new DOMException('full', 'QuotaExceededError')
    }
  })
  await save.click()
  await expect(page.getByText('out of storage space')).toBeVisible()
  await expect(page.getByText('Saved locally on this phone')).toHaveCount(0)
  await shot(page, 'mobile-390-storage-error')
  expect((await readStored(page, 'reliefmesh')).requests).toHaveLength(0)
  await save.dblclick()
  await expect(page.getByText('Saved locally on this phone')).toBeVisible()
  expect((await readStored(page, 'reliefmesh')).requests).toHaveLength(1)

  // Leaving by link and by the back button both ask first.
  await page.goto(`${server.url}/#/`)
  await page.getByRole('link', { name: 'New request' }).click()
  await page.getByLabel('People needing help').fill('12')
  await page.getByRole('link', { name: 'ReliefMesh' }).click()
  await expect(page.getByRole('heading', { name: 'Leave without saving?' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Discard changes' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('People needing help')).toHaveValue('12')
  await page.goBack()
  await page.getByRole('button', { name: 'Keep editing' }).click()
  await expect(page.getByLabel('People needing help')).toHaveValue('12')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Discard changes' }).click()
  await expect(page.getByRole('heading', { name: 'Field requests' })).toBeVisible()

  // The exercise and the person's own register stay apart.
  await setUpExercise(page, 'B')
  await expect(page.getByText('RM-004')).toBeVisible()
  expect((await readStored(page, 'reliefmesh')).requests).toHaveLength(1)
  await page.goto(`${server.url}/#/setup`)
  await page.getByRole('radio', { name: /My register/ }).check()
  await page.goto(`${server.url}/#/`)
  await expect(page.getByRole('list').getByRole('link')).toHaveCount(1)

  // Edit, archive, restore.
  await page.getByRole('link', { name: /RM-001/ }).click()
  await page.getByRole('link', { name: 'Edit' }).click()
  await page.getByLabel('People needing help').fill('510')
  await save.click()
  await expect(page.getByText('510', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Archive' }).click()
  await page.getByRole('button', { name: 'Restore request' }).click()
  await expect(page.getByRole('link', { name: 'Edit' })).toBeVisible()
  await context.close()
  await server.stop()
})

test('storage that cannot be opened offers a retry', async ({ browser }) => {
  const server = await serve()
  const { context, page } = await newPhone(browser, server.url)
  await createRequest(page)
  await page.addInitScript(() => {
    const original = IDBFactory.prototype.open
    Object.assign(window, { repair: () => (IDBFactory.prototype.open = original) })
    IDBFactory.prototype.open = () => {
      throw new DOMException('blocked', 'InvalidStateError')
    }
  })
  await page.goto(`${server.url}/?again#/`)
  await expect(page.getByText('could not be opened')).toBeVisible()
  await page.evaluate(() => (window as unknown as { repair: () => void }).repair())
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('link', { name: /RM-001/ })).toBeVisible()
  await context.close()
  await server.stop()
})
