import { expect, test } from '@playwright/test'

test('the empty guest message stays centred in the visible table when scrolled', async ({
  page
}, info) => {
  await page.goto('/guests')
  await page.getByPlaceholder('Filter guests...').fill('No matching guest')
  const message = page.getByText('No results.', { exact: true })
  const table = page.getByRole('table')
  await expect(message).toBeVisible()

  const centreOffset = async () => {
    const viewportCentre = await table.evaluate((element) => {
      const viewport = element.parentElement!
      const bounds = viewport.getBoundingClientRect()
      return bounds.x + viewport.clientWidth / 2
    })
    const textCentre = await message.evaluate((element) => {
      const range = document.createRange()
      range.selectNodeContents(element)
      const text = range.getBoundingClientRect()
      return text.x + text.width / 2
    })
    return Math.abs(textCentre - viewportCentre)
  }

  await expect.poll(centreOffset).toBeLessThan(2)
  await page.screenshot({ path: info.outputPath('empty-guests.png') })
  await table.evaluate((element) => {
    const viewport = element.parentElement!
    viewport.scrollLeft = viewport.scrollWidth - viewport.clientWidth
  })
  await expect.poll(centreOffset).toBeLessThan(2)
  await page.screenshot({ path: info.outputPath('empty-guests-scrolled.png') })
})
