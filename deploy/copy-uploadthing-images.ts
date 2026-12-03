/**
 * One-off: copies every image the database refers to from UploadThing into the
 * app's Garage bucket, under the same key, then reads each one back to check
 * it. Safe to re-run; keys already in the bucket are only checked.
 *
 *   docker compose exec web bun deploy/copy-uploadthing-images.ts
 *
 * Prints counts and keys only, never credentials.
 */
import { databaseUrl } from '../src/server/db/connection'
import { s3ImageStore } from '../src/server/image-store'
import { createDeploymentDatabase } from './database'

// Same rules as src/server/image-handler.ts and src/lib/uploads.ts; this
// script runs in the production image, which does not ship those files.
const isImageKey = (key: unknown): key is string =>
  typeof key === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/.test(key)
const legacyBase =
  process.env.LEGACY_IMAGE_BASE_URL || 'https://xgxwpeak3r.ufs.sh/f/'
const legacyUploadUrl = (key: string) => legacyBase + encodeURIComponent(key)

// The type UploadThing sent, or one recognised from the bytes when it sent none.
function imageType(header: string | null, body: Uint8Array) {
  const type = header?.split(';')[0]?.trim().toLowerCase()
  if (type?.startsWith('image/')) return type
  const bytes = Buffer.from(body.subarray(0, 512))
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])))
    return 'image/jpeg'
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')))
    return 'image/png'
  if (
    bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
    bytes.subarray(8, 12).toString('ascii') === 'WEBP'
  )
    return 'image/webp'
  if (bytes.subarray(0, 4).toString('ascii') === 'GIF8') return 'image/gif'
  if (/<svg[\s>]/i.test(bytes.toString('utf8'))) return 'image/svg+xml'
  return type || 'application/octet-stream'
}

const sql = createDeploymentDatabase(databaseUrl())
const store = s3ImageStore()
const rows = await sql<{ key: string }[]>`
  SELECT key FROM image
  UNION
  SELECT image_url AS key FROM timing WHERE image_url IS NOT NULL AND image_url <> ''
`
await sql.end()

let copied = 0
let present = 0
const failed: string[] = []
for (const { key } of rows) {
  if (!isImageKey(key)) {
    failed.push(`${JSON.stringify(key)} (not a valid key)`)
    continue
  }
  try {
    const existing = await store.get(key)
    if (existing) {
      await existing.body.cancel()
      if (existing.size > 0) {
        present++
        continue
      }
    }
    const response = await fetch(legacyUploadUrl(key), { redirect: 'follow' })
    if (!response.ok) throw new Error(`UploadThing returned ${response.status}`)
    const body = new Uint8Array(await response.arrayBuffer())
    if (!body.byteLength) throw new Error('UploadThing returned an empty file')
    const type = imageType(response.headers.get('content-type'), body)
    await store.put(key, body, type)
    const stored = await store.get(key)
    if (!stored) throw new Error('not found after upload')
    const readBack = new Uint8Array(
      await new Response(stored.body).arrayBuffer()
    )
    if (
      readBack.byteLength !== body.byteLength ||
      Bun.hash(readBack) !== Bun.hash(body)
    )
      throw new Error('read-back did not match')
    copied++
    console.log(`copied ${key} (${type}, ${body.byteLength} bytes)`)
  } catch (error) {
    failed.push(`${key} (${error instanceof Error ? error.message : 'failed'})`)
  }
}

console.log(
  `${rows.length} referenced, ${copied} copied, ${present} already in the bucket, ${failed.length} failed`
)
for (const item of failed) console.log(`failed: ${item}`)
process.exit(failed.length ? 1 : 0)
