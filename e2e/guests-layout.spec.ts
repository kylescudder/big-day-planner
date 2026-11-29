import { expect, test } from '@playwright/test'

test('the empty guest message stays centred in the visible table when scrolled', async ({
  page
}, info) => {
  await page.goto('/guests')
  await page.getByPlaceholder('Filter guests...').fill('No matching guest')
  const message = page.getByText('No results.', { exact: true })
  await expect(message).toBeVisible()

  const centreOffset = () =>
    message.evaluate((element) => {
      const viewport = element.closest('table')!.parentElement!
      const bounds = viewport.getBoundingClientRect()
      const range = document.createRange()
      range.selectNodeContents(element)
      const text = range.getBoundingClientRect()
      return Math.abs(
        text.x + text.width / 2 - (bounds.x + viewport.clientWidth / 2)
      )
    })

  await expect.poll(centreOffset).toBeLessThan(2)
  await page.screenshot({ path: info.outputPath('empty-guests.png') })
  await message.evaluate((element) => {
    const viewport = element.closest('table')!.parentElement!
    viewport.scrollLeft = viewport.scrollWidth - viewport.clientWidth
  })
  await expect.poll(centreOffset).toBeLessThan(2)
  await page.screenshot({ path: info.outputPath('empty-guests-scrolled.png') })
})
