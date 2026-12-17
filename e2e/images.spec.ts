import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'

async function openImages(page: Page) {
  await page.goto('/guests')
  await page.getByRole('button', { name: 'Edit Images' }).click()
  return page.getByRole('dialog')
}

async function choose(
  page: Page,
  button: ReturnType<Page['getByRole']>,
  file: { name: string; mimeType: string; buffer: Buffer }
) {
  const chooser = page.waitForEvent('filechooser')
  await button.click()
  await (await chooser).setFiles(file)
}

test('a planner uploads a landing image that guests then see', async ({
  page
}, info) => {
  let images = await openImages(page)
  // Each project starts from no landing image. Deleting is fire-and-forget in
  // the form, so wait for the delete request to finish before reloading;
  // otherwise the reload can still see the old image and the upload stays
  // disabled.
  const existing = images.getByRole('button', { name: 'Delete landing image' })
  await existing.waitFor({ state: 'visible', timeout: 2000 }).catch(() => {})
  if (await existing.isVisible()) {
    const deleted = page.waitForResponse((response) =>
      response.url().includes('image.delete')
    )
    await existing.click()
    await deleted
    await page.reload()
    images = await openImages(page)
  }
  const upload = images.getByRole('button', { name: 'Upload landing image' })
  await expect(upload).toBeEnabled()

  // Files that are not images are refused before upload.
  await choose(page, upload, {
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('not an image')
  })
  await expect(
    page.getByText('Choose a JPEG, PNG or WebP image.')
  ).toBeVisible()

  const png = await sharp({
    create: { width: 96, height: 64, channels: 3, background: '#b0306a' }
  })
    .png()
    .toBuffer()
  await choose(page, upload, {
    name: 'landing.png',
    mimeType: 'image/png',
    buffer: png
  })
  const preview = images.getByRole('img', { name: 'landing' })
  await expect(preview).toHaveAttribute(
    'src',
    /^\/api\/images\/[0-9a-f-]{36}\.png$/
  )
  await expect
    .poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(96)
  const src = (await preview.getAttribute('src'))!
  await page.screenshot({ path: info.outputPath('uploaded.png') })

  await images.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Images saved!')).toBeVisible()

  // Served from storage with long-lived caching.
  const served = await page.request.get(src)
  expect(served.status()).toBe(200)
  expect(served.headers()['content-type']).toBe('image/png')
  expect(served.headers()['cache-control']).toContain('immutable')

  // Still there after a reload.
  images = await openImages(page)
  await expect(images.getByRole('img', { name: 'landing' })).toHaveAttribute(
    'src',
    src
  )

  // Guests see it as the home page background.
  await page.goto('/')
  await expect(page.locator(`[style*="${src}"]`).first()).toBeAttached()
  await page.screenshot({ path: info.outputPath('home.png') })
})
