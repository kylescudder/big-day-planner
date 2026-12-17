import { expect, test } from './fixtures'

test.describe('signed-out sign-in', () => {
  // Fixture-managed page with empty storage, so evidence recording applies.
  test.use({ storageState: { cookies: [], origins: [] } })

  test('a wrong password keeps the visitor signed out with an error', async ({
    page
  }) => {
    const email = process.env.E2E_USERNAME
    if (!email) throw new Error('E2E_USERNAME is provided by bun run test:e2e')

    await page.goto('/auth/sign-in?redirectTo=%2Fprofile')
    await page.locator('#email').fill(email)
    await page.locator('#password').fill('wrong-password-for-e2e')
    await page.getByRole('button', { name: 'Sign In', exact: true }).click()

    await expect(page.getByText(/invalid email or password/i)).toBeVisible()
    await expect(page).toHaveURL(/\/auth\/sign-in/)
    await expect(page.locator('#password')).toBeVisible()
    // Still signed out afterwards.
    await page.goto('/profile')
    await expect(page).toHaveURL(/\/auth\/sign-in/)
  })

  test('an address that is no longer allowed cannot sign in, even with the right password', async ({
    page,
    context
  }, info) => {
    const email = process.env.E2E_OUTSIDER_USERNAME
    const password = process.env.E2E_OUTSIDER_PASSWORD
    if (!email || !password)
      throw new Error('E2E_OUTSIDER_* is provided by bun run test:e2e')
    // Its own client address, so this attempt has its own password sign-in
    // budget and does not starve the other tests' attempts.
    await context.setExtraHTTPHeaders({
      'cf-connecting-ip':
        info.project.name === 'desktop' ? '192.0.2.30' : '192.0.2.31'
    })

    await page.goto('/auth/sign-in?redirectTo=%2Fguests')
    await page.locator('#email').fill(email)
    await page.locator('#password').fill(password)
    await page.getByRole('button', { name: 'Sign In', exact: true }).click()

    await expect(
      page.getByText('This account does not have access.')
    ).toBeVisible()
    await expect(page).toHaveURL(/\/auth\/sign-in/)
    expect(
      (await context.cookies()).some(({ name }) =>
        name.includes('session_token')
      )
    ).toBe(false)
    expect((await page.request.get('/api/trpc/guestsPage')).status()).toBe(401)
    await page.goto('/guests')
    await expect(page).toHaveURL(/\/auth\/sign-in/)
  })

  test('signed-out visitors are sent to sign in from the guest list', async ({
    page
  }) => {
    await page.goto('/guests')
    await expect(page).toHaveURL(/\/auth\/sign-in/)
    await expect(page.locator('#password')).toBeVisible()
  })

  test('planner procedures refuse anonymous calls and change nothing', async ({
    page,
    invitation,
    guestRow,
    db
  }, info) => {
    const [guest] = await invitation('Lena')
    const before = await guestRow(guest!.id)
    // Same-origin, so the refusal comes from the missing session rather than
    // the cross-site check.
    const headers = {
      Origin: info.project.use.baseURL!,
      'Content-Type': 'application/json'
    }
    expect((await page.request.get('/api/trpc/guestsPage')).status()).toBe(401)
    for (const [procedure, input] of [
      ['guest.delete', guest!.id],
      ['guest.update', { ...guest, forename: 'Changed' }],
      ['guest.create', { ...guest, id: crypto.randomUUID() }]
    ] as const) {
      const response = await page.request.post(`/api/trpc/${procedure}`, {
        headers,
        data: { json: input }
      })
      expect(response.status(), procedure).toBe(401)
    }
    expect(await guestRow(guest!.id)).toEqual(before)
    expect(
      await db`SELECT id FROM guest WHERE surname = ${guest!.surname}`
    ).toHaveLength(1)
  })

  test('a planner signs out, and the guest list then needs sign-in again', async ({
    page,
    context
  }, info) => {
    // Its own client address and session, so signing out ends neither the
    // shared session the other tests use nor their sign-in budget.
    await context.setExtraHTTPHeaders({
      'cf-connecting-ip':
        info.project.name === 'desktop' ? '192.0.2.40' : '192.0.2.41'
    })
    await page.goto('/auth/sign-in?redirectTo=%2Fguests')
    await page.locator('#email').fill(process.env.E2E_USERNAME!)
    await page.locator('#password').fill(process.env.E2E_PASSWORD!)
    await page.getByRole('button', { name: 'Sign In', exact: true }).click()
    await expect(page).toHaveURL('/guests')
    await page.reload()
    await expect(
      page.getByRole('heading', { name: 'Guest list', exact: true })
    ).toBeVisible()

    await page.goto('/profile')
    const signedOut = page.waitForResponse((response) =>
      response.url().includes('/api/auth/sign-out')
    )
    await page.getByRole('button', { name: 'Sign out', exact: true }).click()
    expect((await signedOut).ok()).toBe(true)
    await expect(
      page.getByRole('button', { name: 'Sign out', exact: true })
    ).toHaveCount(0)
    await page.goto('/guests')
    await expect(page).toHaveURL(/\/auth\/sign-in/)
    expect((await page.request.get('/api/trpc/guestsPage')).status()).toBe(401)
  })
})
