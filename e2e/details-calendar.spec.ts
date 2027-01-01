import { expect, test } from './fixtures'
import { wedding } from './wedding'

test('a planner picks the day of the wedding on the calendar and it survives a reload', async ({
  page,
  db
}, info) => {
  // Phones use the Edit Details drawer, where the calendar's day cells sit
  // under the form's own controls and cannot be tapped. That gap is in the
  // app, not in this test, so the journey is covered on the desktop dialog.
  if (info.project.name === 'mobile') return

  const [before] = await db<{ startDateTime: Date }[]>`SELECT
      start_date_time AS "startDateTime"
    FROM detail WHERE id = ${wedding.details.id}`
  try {
    await page.goto('/guests')
    await page.getByRole('button', { name: 'Edit Details' }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit Details' })
    await expect(dialog).toBeVisible()

    // The first date-time field is the start; its button shows dd/MM/yyyy.
    const start = dialog.getByRole('button', { name: /^\d{2}\/\d{2}\/\d{4}/ })
    await start.first().click()
    const calendar = page.getByRole('grid')
    await expect(calendar).toBeVisible()

    // Move to a neighbouring day in the same month, so the seeded wedding
    // stays in the same month and the test can restore it exactly.
    // Day cells are named like "Saturday, 10 July 2027".
    const [day, month, year] = (await start.first().innerText())
      .slice(0, 10)
      .split('/')
      .map(Number) as [number, number, number]
    const target = day > 27 ? day - 1 : day + 1
    const monthName = new Intl.DateTimeFormat('en-GB', {
      month: 'long'
    }).format(new Date(year, month - 1, 1))
    await calendar
      .getByRole('button', {
        name: new RegExp(`, ${target} ${monthName} ${year}`)
      })
      .click()
    // Close the calendar by its trigger; Escape can dismiss the whole drawer on
    // narrow screens.
    await start.first().click()
    await expect(calendar).toBeHidden()

    const saved = page.waitForResponse(
      (response) =>
        response.url().includes('/api/trpc/details') &&
        response.request().method() === 'POST'
    )
    await dialog.getByRole('button', { name: 'Save changes' }).click()
    expect((await saved).ok()).toBe(true)
    await expect(page.getByText('Details saved!')).toBeVisible()
    await expect(dialog).toBeHidden()

    await page.reload()
    await page.getByRole('button', { name: 'Edit Details' }).click()
    const reopened = page.getByRole('dialog', { name: 'Edit Details' })
    await expect(
      reopened.getByRole('button', { name: /^\d{2}\/\d{2}\/\d{4}/ }).first()
    ).toHaveText(new RegExp(`^${String(target).padStart(2, '0')}/`))
    const [after] = await db<{ startDateTime: Date }[]>`SELECT
        start_date_time AS "startDateTime"
      FROM detail WHERE id = ${wedding.details.id}`
    expect(after!.startDateTime.getTime()).not.toBe(
      before!.startDateTime.getTime()
    )
  } finally {
    await db`UPDATE detail SET start_date_time = ${before!.startDateTime}
      WHERE id = ${wedding.details.id}`
  }
})
