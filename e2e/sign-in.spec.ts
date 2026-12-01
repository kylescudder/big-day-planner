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
})
