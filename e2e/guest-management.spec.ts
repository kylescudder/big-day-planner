import type { Page } from '@playwright/test'
import { ensureLandingImage, expect, test, type Invitee } from './fixtures'

async function openGuest(page: Page, guest: Invitee) {
  await page.goto('/guests')
  await page.getByPlaceholder('Filter guests...').fill(guest.surname)
  await expect(page.getByRole('row')).toHaveCount(2)
  await page.getByRole('button', { name: 'Open menu', exact: true }).click()
}

test('a planner renames a guest and the change survives a reload', async ({
  page,
  invitation,
  db
}) => {
  const [guest] = await invitation('Jade')
  await openGuest(page, guest!)
  await page.getByRole('menuitem', { name: 'Edit guest' }).click()
  const dialog = page.getByRole('dialog')
  const forename = dialog.getByLabel('Forename', { exact: true })
  await forename.fill('Jasmine')
  const updated = page.waitForResponse(
    (response) =>
      response.url().includes('/api/trpc/guest.update') &&
      response.request().method() === 'POST'
  )
  // Saved from the keyboard, as a planner would after typing.
  await forename.press('Enter')
  expect((await updated).ok()).toBe(true)
  await expect(dialog).toBeHidden()
  await expect(
    page.getByText(`Jasmine ${guest!.surname}`, { exact: true })
  ).toBeVisible()

  await page.reload()
  await page.getByPlaceholder('Filter guests...').fill(guest!.surname)
  await expect(
    page.getByText(`Jasmine ${guest!.surname}`, { exact: true })
  ).toBeVisible()
  const [row] = await db`SELECT forename, "guestKey" FROM guest
    WHERE id = ${guest!.id}`
  expect(row).toEqual({
    forename: 'Jasmine',
    guestKey: guest!.guestKey.toLowerCase()
  })
})

test('a deleted guest leaves the list and their code stops working', async ({
  page,
  browser,
  invitation,
  db
}, info) => {
  const baseURL = info.project.use.baseURL!
  await ensureLandingImage(db, page.request, baseURL)
  const [guest] = await invitation('Kit')
  await openGuest(page, guest!)
  const deleted = page.waitForResponse(
    (response) =>
      response.url().includes('/api/trpc/guest.delete') &&
      response.request().method() === 'POST'
  )
  await page.getByRole('menuitem', { name: 'Delete guest' }).click()
  expect((await deleted).ok()).toBe(true)
  await expect(page.getByText('Guest deleted!')).toBeVisible()
  await expect(
    page.getByText(`Kit ${guest!.surname}`, { exact: true })
  ).toHaveCount(0)

  await page.reload()
  await page.getByPlaceholder('Filter guests...').fill(guest!.surname)
  await expect(
    page.getByRole('status').filter({ hasText: 'No results.' })
  ).toBeVisible()
  expect(await db`SELECT id FROM guest WHERE id = ${guest!.id}`).toHaveLength(0)

  // The guest's own view: the code is refused and the link goes home.
  const visitor = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] }
  })
  try {
    const guestPage = await visitor.newPage()
    await guestPage.goto(`/guest/${guest!.id}`)
    await expect(guestPage).toHaveURL('/')
    const code = guestPage.getByPlaceholder('enter your unique code')
    await code.fill(guest!.guestKey)
    await code.press('Enter')
    await expect(
      guestPage.getByText('invalid key. please try again.')
    ).toBeVisible()
  } finally {
    await visitor.close()
  }
})

test('the edit form is titled for editing and its save button can be reached', async ({
  page,
  invitation
}) => {
  const [guest] = await invitation('Rory')
  await openGuest(page, guest!)
  await page.getByRole('menuitem', { name: 'Edit guest' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit Guest' })
  await expect(dialog).toBeVisible()
  await dialog
    .getByLabel('Surname', { exact: true })
    .fill(`${guest!.surname}-x`)
  const save = dialog.getByRole('button', { name: /save changes/i })
  await save.scrollIntoViewIfNeeded()
  await expect(save).toBeInViewport()
  const updated = page.waitForResponse(
    (response) =>
      response.url().includes('/api/trpc/guest.update') &&
      response.request().method() === 'POST'
  )
  await save.click()
  expect((await updated).ok()).toBe(true)
  await expect(dialog).toBeHidden()
  await expect(
    page.getByText(`Rory ${guest!.surname}-x`, { exact: true })
  ).toBeVisible()
})
