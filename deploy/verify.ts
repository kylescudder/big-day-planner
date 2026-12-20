// Post-deploy acceptance checks, run inside the candidate container with the
// restricted runtime credential. Fixtures use a unique key and are removed.
import { createDeploymentDatabase } from './database'

import { databaseUrl } from '../src/server/db/connection'
import { s3ImageStore } from '../src/server/image-store'

const origin = process.env.VERIFY_ORIGIN || 'http://127.0.0.1:3000'
const sql = createDeploymentDatabase(databaseUrl())
const guestId = crypto.randomUUID()
const forename = `deployment-check-${guestId.slice(0, 8)}`

async function request(path: string, status = 200, init?: RequestInit) {
  const response = await fetch(origin + path, {
    redirect: 'manual',
    ...init,
    signal: AbortSignal.timeout(5000)
  })
  if (response.status !== status)
    throw new Error(`${path}: expected ${status}, received ${response.status}`)
  return response
}

try {
  const [permissions] = await sql`
    SELECT current_user AS role,
      has_schema_privilege(current_user, 'public', 'CREATE') AS can_create,
      rolsuper, rolcreatedb, rolcreaterole
    FROM pg_roles WHERE rolname = current_user
  `
  const expectedRole = new URL(process.env.DATABASE_URL!).username
  if (
    permissions?.role !== expectedRole ||
    !expectedRole.endsWith('_runtime') ||
    permissions.can_create ||
    permissions.rolsuper ||
    permissions.rolcreatedb ||
    permissions.rolcreaterole
  )
    throw new Error('Runtime database role is not restricted')

  const page = await (await request('/')).text()
  if (!page.includes('<title>Big Day Planner</title>'))
    throw new Error('Home page is missing')
  const assets = [
    ...page.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)
  ]
  if (
    !assets.some(([, a]) => a!.endsWith('.css')) ||
    !assets.some(([, a]) => a!.endsWith('.js'))
  )
    throw new Error('Built assets are missing')
  for (const [, asset] of assets) {
    const response = await request(asset!)
    if (
      !response.headers
        .get('Content-Type')
        ?.includes(asset!.endsWith('.css') ? 'text/css' : 'javascript')
    )
      throw new Error('Built asset has an unexpected content type')
  }

  const health = await request('/healthz')
  if (
    health.headers.get('X-Big-Day-Planner-Revision') !==
      process.env.BIG_DAY_PLANNER_REVISION ||
    health.headers.get('Cache-Control') !== 'no-store'
  )
    throw new Error('Health revision/cache headers are incorrect')

  // Admin pages and uploads require sign-in.
  const guests = await request('/guests', 307)
  if (!guests.headers.get('Location')?.endsWith('/sign-in'))
    throw new Error('Signed-out admin request was not sent to sign-in')
  await request('/api/images', 401, {
    method: 'POST',
    headers: {
      Origin: new URL(process.env.BETTER_AUTH_URL!).origin,
      'Content-Type': 'image/png'
    },
    body: new Uint8Array([0x89, 0x50, 0x4e, 0x47])
  })

  // The app reaches its bucket and serves stored images from it.
  const store = s3ImageStore()
  const probeKey = `${crypto.randomUUID()}.png`
  const probe = crypto.getRandomValues(new Uint8Array(32))
  await store.put(probeKey, probe, 'image/png')
  try {
    const served = await request(`/api/images/${probeKey}`)
    if (
      served.headers.get('Content-Type') !== 'image/png' ||
      served.headers.get('X-Content-Type-Options') !== 'nosniff' ||
      !Buffer.from(await served.arrayBuffer()).equals(Buffer.from(probe))
    )
      throw new Error('Stored image was not served correctly')
  } finally {
    await store.delete(probeKey)
  }
  await request(`/api/images/${crypto.randomUUID()}.png`, 404)
  // The old unauthenticated email relays must stay gone.
  await request('/api/rsvp-choice', 404, { method: 'POST', body: '{}' })

  // A guest page renders stored data through the runtime role.
  await sql`
    INSERT INTO guest (id, forename, surname, email, phone, address1, song, artist, "guestKey")
    VALUES (${guestId}, ${forename}, 'check', 'check@example.invalid', '0', 'check', '', '', ${guestId.slice(0, 20)})
  `
  const espoused = await sql`SELECT 1 FROM espoused LIMIT 1`
  const details = await sql`SELECT 1 FROM detail LIMIT 1`
  if (espoused.length && details.length) {
    const guestPage = await (await request(`/guest/${guestId}`)).text()
    if (!guestPage.includes(forename))
      throw new Error('Guest page did not render the stored guest')
  }
  await request('/guest/not-a-guest', 307)

  console.log(
    'Pages/assets, revision, admin and upload boundaries, guest rendering and runtime permissions passed'
  )
} finally {
  try {
    await sql`DELETE FROM guest WHERE id = ${guestId}`
  } finally {
    await sql.end()
  }
}
