import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { wedding } from './wedding'

// Guests are never signed in.
test.use({ storageState: { cookies: [], origins: [] } })

const couple = [wedding.espoused.brideEmail, wedding.espoused.groomEmail]

const saved = (page: Page, procedure: string) =>
  page.waitForResponse(
    (response) =>
      response.url().includes(`/api/trpc/${procedure}`) &&
      response.request().method() === 'POST'
  )

test('a guest accepts, chooses a menu and requests a song, and it all survives a reload', async ({
  page,
  invitation,
  guestRow,
  sentEmails
}, info) => {
  const [guest] = await invitation('Fiona')
  await page.goto(`/guest/${guest!.id}`)

  const rsvp = page.locator('#rsvp')
  await rsvp
    .getByRole('radio', { name: "wouldn't miss it for the world" })
    .click()
  const answered = saved(page, 'rsvp')
  await rsvp.getByRole('button', { name: 'submit' }).click()
  expect((await answered).ok()).toBe(true)
  await expect(rsvp.getByText(/\d+ days to go/)).toBeVisible()
  await expect(page.getByText('hello fiona')).toBeVisible()

  const menu = page.locator('#menu')
  await menu.getByRole('radio', { name: 'Smoked salmon' }).click()
  await menu.getByRole('radio', { name: 'Mushroom risotto' }).click()
  await menu.getByRole('radio', { name: 'Lemon tart' }).click()
  await menu.getByLabel('dietary requirements').fill('No nuts, please')
  const chosen = saved(page, 'menuChoice')
  await menu.getByRole('button', { name: 'submit' }).click()
  expect((await chosen).ok()).toBe(true)
  await expect(
    menu.getByText('thanks for submitting your menu choice')
  ).toBeVisible()

  const song = page.locator('#song-request')
  await song.getByPlaceholder('artist').fill('The Test Band')
  await song.getByPlaceholder('song title').fill('First Dance')
  const requested = saved(page, 'songChoice')
  await song.getByRole('button', { name: 'submit' }).click()
  expect((await requested).ok()).toBe(true)
  await expect(
    song.getByText('Thanks for submitting your song request Fiona')
  ).toBeVisible()

  expect(await guestRow(guest!.id)).toEqual({
    rsvp: true,
    rsvpAnswer: true,
    starterId: wedding.starters[1].id,
    mainId: wedding.mains[1].id,
    puddingId: wedding.puddings[1].id,
    dietaryRequirements: 'No nuts, please',
    song: 'First Dance',
    artist: 'The Test Band',
    email: guest!.email
  })

  await page.reload()
  await expect(rsvp.getByText(/\d+ days to go/)).toBeVisible()
  await expect(
    rsvp.getByRole('radio', { name: "wouldn't miss it for the world" })
  ).toHaveCount(0)
  await expect(
    menu.getByText('thanks for submitting your menu choice')
  ).toBeVisible()
  await expect(
    song.getByText('Thanks for submitting your song request Fiona')
  ).toBeVisible()
  await page.screenshot({
    path: info.outputPath('responses-saved.png'),
    fullPage: true
  })

  // The couple hear about each response, and the guest is thanked, at the
  // addresses stored for them. The app spaces emails 500ms apart (Resend's
  // rate limit), so earlier tests' messages can still be queued ahead.
  await expect
    .poll(
      () =>
        sentEmails()
          // The email queue is shared, so keep only this guest's messages.
          .filter(
            ({ to, subject }) =>
              subject.startsWith('Fiona ') || to.includes(guest!.email)
          )
          .map(({ to, subject }) => `${subject} → ${[...to].sort().join(',')}`)
          .sort(),
      { timeout: 20_000 }
    )
    .toEqual(
      [
        `Fiona has submitted their RSVP! → ${[...couple].sort().join(',')}`,
        `Thank you for submitting your RSVP! → ${guest!.email}`,
        `Fiona has submitted their menu choice! → ${[...couple].sort().join(',')}`,
        'Fiona has submitted their song choice! → e2e@example.test'
      ].sort()
    )
})

test('a guest who declines is told they will be missed and is not asked for a menu', async ({
  page,
  invitation,
  guestRow
}) => {
  const [guest] = await invitation('Gina')
  await page.goto(`/guest/${guest!.id}`)
  const rsvp = page.locator('#rsvp')
  await rsvp.getByRole('radio', { name: 'will be there in spirit' }).click()
  const answered = saved(page, 'rsvp')
  await rsvp.getByRole('button', { name: 'submit' }).click()
  expect((await answered).ok()).toBe(true)

  await expect(page.getByText('you will be missed!')).toBeVisible()
  await expect(page.locator('#menu')).toHaveCount(0)
  expect(await guestRow(guest!.id)).toMatchObject({
    rsvp: true,
    rsvpAnswer: false,
    starterId: null
  })

  await page.reload()
  await expect(page.getByText('you will be missed!')).toBeVisible()
  await expect(page.locator('#menu')).toHaveCount(0)
  await expect(
    page.getByRole('radio', { name: 'will be there in spirit' })
  ).toHaveCount(0)
})

test('both guests in a party accept and choose their own meals', async ({
  page,
  invitation,
  guestRow
}) => {
  const [lead, plusOne] = await invitation('Hana', 'Ivan')
  await page.goto(`/guest/${lead!.id}`)

  const rsvp = page.locator('#rsvp')
  const accept = rsvp.getByRole('radio', {
    name: "wouldn't miss it for the world"
  })
  await expect(accept).toHaveCount(2)
  await accept.nth(0).click()
  await accept.nth(1).click()
  const answered = saved(page, 'rsvp')
  await rsvp.getByRole('button', { name: 'submit' }).click()
  expect((await answered).ok()).toBe(true)
  await expect(page.getByText('hello hana')).toBeVisible()

  const menu = page.locator('#menu')
  const mains = (name: string) => menu.getByRole('radio', { name })
  await menu.getByRole('radio', { name: 'Tomato soup' }).nth(0).click()
  await mains('Roast beef').nth(0).click()
  await menu.getByRole('radio', { name: 'Sticky toffee' }).nth(0).click()
  await menu.getByRole('radio', { name: 'Smoked salmon' }).nth(1).click()
  await mains('Mushroom risotto').nth(1).click()
  await menu.getByRole('radio', { name: 'Lemon tart' }).nth(1).click()
  const chosen = saved(page, 'menuChoice')
  await menu.getByRole('button', { name: 'submit' }).click()
  expect((await chosen).ok()).toBe(true)
  await expect(
    menu.getByText('thanks for submitting your menu choice')
  ).toBeVisible()

  await expect
    .poll(async () => (await guestRow(plusOne!.id))?.puddingId)
    .toBe(wedding.puddings[1].id)
  expect(await guestRow(lead!.id)).toMatchObject({
    rsvp: true,
    rsvpAnswer: true,
    starterId: wedding.starters[0].id,
    mainId: wedding.mains[0].id,
    puddingId: wedding.puddings[0].id
  })
  expect(await guestRow(plusOne!.id)).toMatchObject({
    rsvp: true,
    rsvpAnswer: true,
    starterId: wedding.starters[1].id,
    mainId: wedding.mains[1].id,
    puddingId: wedding.puddings[1].id
  })
})

test('a guest must choose an answer before their RSVP is sent', async ({
  page,
  invitation,
  guestRow
}) => {
  const [guest] = await invitation('Mia')
  await page.goto(`/guest/${guest!.id}`)
  const rsvp = page.locator('#rsvp')
  await rsvp.getByRole('button', { name: 'submit' }).click()
  await expect(rsvp.getByText('please choose an answer')).toBeVisible()
  await expect(page.getByText('you will be missed!')).toHaveCount(0)
  expect(await guestRow(guest!.id)).toMatchObject({
    rsvp: null,
    rsvpAnswer: null
  })

  await rsvp
    .getByRole('radio', { name: "wouldn't miss it for the world" })
    .click()
  const answered = saved(page, 'rsvp')
  await rsvp.getByRole('button', { name: 'submit' }).click()
  expect((await answered).ok()).toBe(true)
  await expect(page.getByText('hello mia')).toBeVisible()
})

test('when one guest in a party declines, the other’s meal is saved to them', async ({
  page,
  invitation,
  guestRow,
  sentEmails
}) => {
  const [lead, plusOne] = await invitation('Nina', 'Omar')
  await page.goto(`/guest/${lead!.id}`)
  const rsvp = page.locator('#rsvp')
  await rsvp
    .getByRole('radio', { name: 'will be there in spirit' })
    .nth(0)
    .click()
  await rsvp
    .getByRole('radio', { name: "wouldn't miss it for the world" })
    .nth(1)
    .click()
  const answered = saved(page, 'rsvp')
  await rsvp.getByRole('button', { name: 'submit' }).click()
  expect((await answered).ok()).toBe(true)
  await expect(page.getByText('hello omar')).toBeVisible()

  const menu = page.locator('#menu')
  await expect(menu.getByText('omar', { exact: true })).toBeVisible()
  await expect(menu.getByText('nina', { exact: true })).toHaveCount(0)
  await menu.getByRole('radio', { name: 'Tomato soup' }).click()
  await menu.getByRole('radio', { name: 'Roast beef' }).click()
  await menu.getByRole('radio', { name: 'Lemon tart' }).click()
  const chosen = saved(page, 'menuChoice')
  await menu.getByRole('button', { name: 'submit' }).click()
  expect((await chosen).ok()).toBe(true)
  await expect(
    menu.getByText('thanks for submitting your menu choice')
  ).toBeVisible()

  await expect
    .poll(async () => (await guestRow(plusOne!.id))?.mainId)
    .toBe(wedding.mains[0].id)
  expect(await guestRow(plusOne!.id)).toMatchObject({
    starterId: wedding.starters[0].id,
    puddingId: wedding.puddings[1].id
  })
  expect(await guestRow(lead!.id)).toMatchObject({
    rsvp: true,
    rsvpAnswer: false,
    starterId: null,
    mainId: null,
    puddingId: null
  })
  // Only the guest who is coming is reported as choosing a meal.
  // The app spaces emails 500ms apart (Resend's rate limit), so earlier
  // tests' messages can still be queued ahead of these.
  await expect
    .poll(
      () =>
        sentEmails()
          .map(({ subject }) => subject)
          // The email queue is shared, so keep only this party's messages.
          .filter((subject) => /^(Nina|Omar) .*menu choice!$/.test(subject)),
      { timeout: 20_000 }
    )
    .toEqual(['Omar has submitted their menu choice!'])
})

// The connection drops once: the browser's request never reaches the app.
const dropOnce = (page: Page, procedure: string) =>
  page.route(
    `**/api/trpc/${procedure}**`,
    (route) => route.abort('connectionfailed'),
    { times: 1 }
  )

test('a failed RSVP says so and can be sent again', async ({
  page,
  invitation,
  guestRow
}, info) => {
  const [guest] = await invitation('Pia')
  await page.goto(`/guest/${guest!.id}`)
  const rsvp = page.locator('#rsvp')
  await rsvp
    .getByRole('radio', { name: "wouldn't miss it for the world" })
    .click()
  await dropOnce(page, 'rsvp')
  await rsvp.getByRole('button', { name: 'submit' }).click()

  await expect(rsvp.getByRole('alert')).toHaveText(
    "sorry, that didn't save. please try again."
  )
  await expect(rsvp.getByRole('button', { name: 'submit' })).toBeVisible()
  expect(await guestRow(guest!.id)).toMatchObject({ rsvp: null })
  await page.screenshot({ path: info.outputPath('rsvp-failed.png') })

  const answered = saved(page, 'rsvp')
  await rsvp.getByRole('button', { name: 'submit' }).click()
  expect((await answered).ok()).toBe(true)
  await expect(page.getByText('hello pia')).toBeVisible()
  expect(await guestRow(guest!.id)).toMatchObject({
    rsvp: true,
    rsvpAnswer: true
  })
})

test('failed menu and song choices say so and keep what the guest entered', async ({
  page,
  invitation,
  guestRow
}) => {
  const [guest] = await invitation('Quinn')
  await page.goto(`/guest/${guest!.id}`)
  const rsvp = page.locator('#rsvp')
  await rsvp
    .getByRole('radio', { name: "wouldn't miss it for the world" })
    .click()
  const answered = saved(page, 'rsvp')
  await rsvp.getByRole('button', { name: 'submit' }).click()
  expect((await answered).ok()).toBe(true)

  const menu = page.locator('#menu')
  await menu.getByRole('radio', { name: 'Smoked salmon' }).click()
  await menu.getByRole('radio', { name: 'Roast beef' }).click()
  await menu.getByRole('radio', { name: 'Sticky toffee' }).click()
  await dropOnce(page, 'menuChoice')
  await menu.getByRole('button', { name: 'submit' }).click()
  await expect(menu.getByRole('alert')).toHaveText(
    "sorry, that didn't save. please try again."
  )
  await expect(menu.getByRole('radio', { name: 'Smoked salmon' })).toBeChecked()
  const chosen = saved(page, 'menuChoice')
  await menu.getByRole('button', { name: 'submit' }).click()
  expect((await chosen).ok()).toBe(true)
  await expect(
    menu.getByText('thanks for submitting your menu choice')
  ).toBeVisible()

  const song = page.locator('#song-request')
  await song.getByPlaceholder('artist').fill('The Retry Band')
  await song.getByPlaceholder('song title').fill('Second Time Lucky')
  await dropOnce(page, 'songChoice')
  await song.getByRole('button', { name: 'submit' }).click()
  await expect(song.getByRole('alert')).toHaveText(
    "sorry, that didn't save. please try again."
  )
  await expect(song.getByPlaceholder('song title')).toHaveValue(
    'Second Time Lucky'
  )
  const requested = saved(page, 'songChoice')
  await song.getByRole('button', { name: 'submit' }).click()
  expect((await requested).ok()).toBe(true)
  await expect(
    song.getByText('Thanks for submitting your song request Quinn')
  ).toBeVisible()
  expect(await guestRow(guest!.id)).toMatchObject({
    starterId: wedding.starters[1].id,
    mainId: wedding.mains[0].id,
    puddingId: wedding.puddings[0].id,
    song: 'Second Time Lucky',
    artist: 'The Retry Band'
  })
})
