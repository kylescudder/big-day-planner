import { randomUUID } from 'node:crypto'
import sharp from 'sharp'

import { isVerifiedAllowedUser } from './auth-policy'
import type { ImageStore } from './image-store'

type Identity = { id: string; email: string; emailVerified: boolean }
type Settings = {
  origin: string
  allowedEmails: readonly string[]
  getSession: (headers: Headers) => Promise<{ user: Identity } | null>
  /**
   * Where images uploaded before the move to Garage were served from. Used
   * only for keys not yet copied into the bucket; remove once they all are.
   */
  legacyUrl?: (key: string) => string
}

import { imagesPath } from './image-paths'
export { imagesPath }
export const maxImageBytes = 10 * 1024 * 1024
// Large enough for a full-width background, small enough for phones.
const maxDimension = 2560

const formats = {
  jpeg: { type: 'image/jpeg', extension: 'jpg' },
  png: { type: 'image/png', extension: 'png' },
  webp: { type: 'image/webp', extension: 'webp' }
} as const
type Format = keyof typeof formats

// Keys from this app are `<uuid>.<extension>`. Keys copied from UploadThing
// keep their original (letters, digits, `-`, `_` and `.`) names.
const keyPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/
const newKeyPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpg|png|webp)$/
export const isImageKey = (key: unknown): key is string =>
  typeof key === 'string' && keyPattern.test(key)

class ImageError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message)
  }
}

async function readBody(request: Request, limit: number) {
  if (Number(request.headers.get('content-length')) > limit)
    throw new ImageError(413, 'Images must be 10 MB or smaller.')
  const reader = request.body?.getReader()
  if (!reader) throw new ImageError(400, 'Choose an image to upload.')
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > limit) {
        await reader.cancel()
        throw new ImageError(413, 'Images must be 10 MB or smaller.')
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  return Buffer.concat(chunks)
}

// Identify the format from its signature before any image decoder sees it.
function sniffFormat(body: Buffer): Format | null {
  if (body.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpeg'
  if (body.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')))
    return 'png'
  if (
    body.subarray(0, 4).toString('ascii') === 'RIFF' &&
    body.subarray(8, 12).toString('ascii') === 'WEBP'
  )
    return 'webp'
  return null
}

async function processImage(body: Buffer) {
  const format = sniffFormat(body)
  if (!format) throw new ImageError(415, 'Choose a JPEG, PNG or WebP image.')
  try {
    const image = sharp(body, {
      failOn: 'error',
      limitInputPixels: 50_000_000,
      animated: false
    })
    const metadata = await image.metadata()
    if (metadata.format !== format || (metadata.pages ?? 1) > 1)
      throw new Error('Unsupported image')
    // Re-encoding strips EXIF (including GPS) and other metadata, applies the
    // camera's rotation and keeps transparency for PNG and WebP logos.
    const resized = image.rotate().resize(maxDimension, maxDimension, {
      fit: 'inside',
      withoutEnlargement: true
    })
    const output =
      format === 'jpeg'
        ? resized.jpeg({ quality: 85, mozjpeg: true })
        : format === 'png'
          ? resized.png({ compressionLevel: 9 })
          : resized.webp({ quality: 85 })
    return { body: await output.toBuffer(), ...formats[format] }
  } catch {
    throw new ImageError(
      400,
      'This image could not be read. Choose a different JPEG, PNG or WebP image.'
    )
  }
}

const jsonHeaders = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff'
}

/**
 * POST /api/images stores a planner's upload and returns its key.
 * GET /api/images/<key> serves an image to anyone: guest pages show them.
 */
export function createImageHandler(store: ImageStore, settings: Settings) {
  const json = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: jsonHeaders })

  async function upload(request: Request) {
    if (
      request.headers.get('origin') !== settings.origin ||
      request.headers.get('sec-fetch-site') === 'cross-site'
    )
      return json({ error: 'Cross-site request refused' }, 403)
    const session = await settings.getSession(request.headers)
    if (!session)
      return json({ error: 'Please sign in to upload images.' }, 401)
    if (!isVerifiedAllowedUser(session.user, settings.allowedEmails))
      return json({ error: 'Sign in with a verified planner email.' }, 403)
    if (
      !Object.values(formats).some(
        ({ type }) =>
          type === request.headers.get('content-type')?.split(';')[0]?.trim()
      )
    )
      throw new ImageError(415, 'Choose a JPEG, PNG or WebP image.')
    const image = await processImage(await readBody(request, maxImageBytes))
    const key = `${randomUUID()}.${image.extension}`
    await store.put(key, image.body, image.type)
    return json({ key }, 201)
  }

  async function serve(request: Request, key: string) {
    if (!isImageKey(key)) return json({ error: 'Not found' }, 404)
    const image = await store.get(key)
    if (!image) {
      if (settings.legacyUrl && !newKeyPattern.test(key))
        return new Response(null, {
          status: 302,
          headers: { Location: settings.legacyUrl(key), ...jsonHeaders }
        })
      return json({ error: 'Not found' }, 404)
    }
    const headers = {
      'Content-Type': image.type || 'application/octet-stream',
      // A key is never reused for different content.
      'Cache-Control': 'public, max-age=31536000, immutable',
      ETag: image.etag,
      'X-Content-Type-Options': 'nosniff',
      // Older uploads were not re-encoded; never let one run as a document.
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin'
    }
    if (request.headers.get('if-none-match') === image.etag) {
      await image.body.cancel()
      return new Response(null, { status: 304, headers })
    }
    return new Response(image.body, {
      headers: { ...headers, 'Content-Length': String(image.size) }
    })
  }

  return async (request: Request) => {
    try {
      const { pathname } = new URL(request.url)
      if (pathname === imagesPath) {
        if (request.method !== 'POST')
          return json({ error: 'Method not allowed' }, 405)
        return await upload(request)
      }
      if (pathname.startsWith(imagesPath + '/')) {
        if (request.method !== 'GET' && request.method !== 'HEAD')
          return json({ error: 'Method not allowed' }, 405)
        let key: string
        try {
          key = decodeURIComponent(pathname.slice(imagesPath.length + 1))
        } catch {
          return json({ error: 'Not found' }, 404)
        }
        return await serve(request, key)
      }
      return json({ error: 'Not found' }, 404)
    } catch (error) {
      if (error instanceof ImageError)
        return json({ error: error.message }, error.status)
      // Never expose storage or authentication details in errors.
      return json(
        { error: 'Unable to handle this image. Please try again.' },
        500
      )
    }
  }
}
