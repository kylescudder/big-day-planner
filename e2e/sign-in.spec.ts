import { expect, test } from '@playwright/test'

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
})
