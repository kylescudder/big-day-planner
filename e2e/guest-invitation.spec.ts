import { createHash } from 'node:crypto'

import { ensureLandingImage, expect, test } from './fixtures'

// Guests are never signed in.
test.use({ storageState: { cookies: [], origins: [] } })

test.beforeAll(async ({ db, playwright }, info) => {
  const baseURL = info.project.use.baseURL!
  const planner = await playwright.request.newContext({
    baseURL,
    storageState: 'state/e2e/auth.json'
  })
  try {
    await ensureLandingImage(db, planner, baseURL)
  } finally {
    await planner.dispose()
  }
})

test('a guest opens their invitation with their code, typed in any case', async ({
  page,
  invitation
}, info) => {
  const [guest] = await invitation('Alice')
  await page.goto('/')
  const code = page.getByPlaceholder('enter your unique code')
  await code.fill(`  ${guest!.guestKey.toUpperCase()} `)
  await code.press('Enter')

  await expect(page).toHaveURL(`/guest/${guest!.id}`)
  await expect(page.getByText('alice', { exact: true })).toBeVisible()
  await expect(
    page.getByRole('radio', { name: "wouldn't miss it for the world" })
  ).toBeVisible()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true)
  await page.screenshot({ path: info.outputPath('invitation.png') })
})

test('an unknown code is refused, and the right code then works', async ({
  page,
  invitation
}, info) => {
  const [guest] = await invitation('Bella')
  await page.goto('/')
  const code = page.getByPlaceholder('enter your unique code')
  await code.fill('no-such-code')
  await page.getByRole('button', { name: 'submit' }).click()

  await expect(page.getByText('invalid key. please try again.')).toBeVisible()
  await expect(page).toHaveURL('/')
  await page.screenshot({ path: info.outputPath('invalid-code.png') })

  await code.fill(guest!.guestKey)
  await code.press('Enter')
  await expect(page).toHaveURL(`/guest/${guest!.id}`)
  await expect(page.getByText('bella', { exact: true })).toBeVisible()
})

test('after too many wrong codes a guest is asked to try later, even with the right code', async ({
  page,
  invitation,
  db
}, info) => {
  const [guest] = await invitation('Gwen')
  // This test's own client address, as Cloudflare would report it, so the
  // other tests' guesses don't count towards it.
  const address = `192.0.2.${info.project.name === 'mobile' ? 61 : 60}`
  const key = 'address:' + createHash('sha256').update(address).digest('hex')
  await db`DELETE FROM guest_code_limit WHERE key = ${key}`
  await page.setExtraHTTPHeaders({ 'cf-connecting-ip': address })

  const guess = (guestKey: string) =>
    page.request.post('/api/trpc/guestByKey', {
      headers: { 'cf-connecting-ip': address },
      data: { json: { guestKey } }
    })
  for (let i = 0; i < 9; i++)
    expect((await guess(`wrong-${i}`)).ok()).toBe(true)

  await page.goto('/')
  const code = page.getByPlaceholder('enter your unique code')
  await code.fill('still-wrong')
  await code.press('Enter')
  await expect(page.getByText('invalid key. please try again.')).toBeVisible()

  await code.fill(guest!.guestKey)
  await code.press('Enter')
  await expect(
    page.getByText('too many wrong codes. please try again later.')
  ).toBeVisible()
  await expect(page).toHaveURL('/')
  await page.screenshot({ path: info.outputPath('too-many-codes.png') })

  // From another address the same code still opens the invitation.
  await page.setExtraHTTPHeaders({ 'cf-connecting-ip': '192.0.2.62' })
  await code.press('Enter')
  await expect(page).toHaveURL(`/guest/${guest!.id}`)
  await db`DELETE FROM guest_code_limit WHERE key = ${key}`
})

test('a party sees its own guests and nobody else’s', async ({
  page,
  invitation
}) => {
  const [lead, plusOne] = await invitation('Carol', 'Dan')
  await invitation('Eve')

  for (const guest of [lead!, plusOne!]) {
    await page.goto(`/guest/${guest.id}`)
    await expect(page.getByText('carol', { exact: true })).toBeVisible()
    await expect(page.getByText('dan', { exact: true })).toBeVisible()
    await expect(page.getByText('eve', { exact: true })).toHaveCount(0)
  }
})

test('an invitation link that matches no guest returns to the code screen', async ({
  page
}) => {
  for (const id of ['00000000-0000-4000-8000-000000000000', 'not-a-guest']) {
    await page.goto(`/guest/${id}`)
    await expect(page).toHaveURL('/')
    await expect(page.getByPlaceholder('enter your unique code')).toBeVisible()
  }
})

test('a failed code lookup says so and can be tried again', async ({
  page,
  invitation
}) => {
  const [guest] = await invitation('Tess')
  await page.goto('/')
  // The connection drops once: the browser's request never reaches the app.
  await page.route(
    '**/api/trpc/guestByKey**',
    (route) => route.abort('connectionfailed'),
    { times: 1 }
  )
  const code = page.getByPlaceholder('enter your unique code')
  await code.fill(guest!.guestKey)
  await code.press('Enter')
  await expect(
    page.getByText('sorry, something went wrong. please try again.')
  ).toBeVisible()
  await expect(page).toHaveURL('/')

  await code.press('Enter')
  await expect(page).toHaveURL(`/guest/${guest!.id}`)
})

test('guests can enter their code before a landing image is set', async ({
  page,
  invitation,
  db
}) => {
  const [guest] = await invitation('Uma')
  // Set the landing image aside for this test and put it back afterwards.
  const removed = await db`DELETE FROM image WHERE type = 'landing'
    RETURNING id, type, key`
  try {
    await page.goto('/')
    const code = page.getByPlaceholder('enter your unique code')
    await code.fill(guest!.guestKey)
    await code.press('Enter')
    await expect(page).toHaveURL(`/guest/${guest!.id}`)
  } finally {
    for (const row of removed) await db`INSERT INTO image ${db(row)}`
  }
})
