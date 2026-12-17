import { expect, test } from '@playwright/test'

test('a signed-in planner at an unknown page gets a 404 and a way back to the guest list', async ({
  page
}, info) => {
  const response = await page.goto('/no-such-page')
  expect(response?.status()).toBe(404)
  await expect(
    page.getByRole('heading', { name: 'This page doesn’t exist.' })
  ).toBeVisible()
  // Guests are pointed at the invitation code on the home page.
  await expect(
    page.getByRole('link', { name: 'Enter your invitation code' })
  ).toHaveAttribute('href', '/')
  await page.screenshot({ path: info.outputPath('not-found.png') })
  await page.getByRole('link', { name: 'Go to your guest list' }).click()
  await expect(page).toHaveURL('/guests')
  await expect(
    page.getByRole('heading', { name: 'Guest list', exact: true })
  ).toBeVisible()
})
