// Shared e2e fixtures: a connection to the run's throwaway database, guest
// invitations created for one test and removed after it, the landing image
// the invitation-code screen needs, and the recorded guest emails.
//
// Fixtures only arrange preconditions and read results. Every journey under
// test goes through the browser and the app's own API.
import { randomBytes, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, test as base, type APIRequestContext } from '@playwright/test'
import postgres from 'postgres'
import sharp from 'sharp'
import type { SentEmail } from './mail-fixture'

export type Invitee = {
  id: string
  forename: string
  surname: string
  email: string
  guestKey: string
}

type GuestRow = {
  rsvp: boolean | null
  rsvpAnswer: boolean | null
  starterId: string | null
  mainId: string | null
  puddingId: string | null
  dietaryRequirements: string | null
  song: string
  artist: string
  email: string
}

type Fixtures = {
  /** Creates a party: the first forename is the lead guest, the rest are
   * linked to them. Removed after the test. */
  invitation: (...forenames: string[]) => Promise<Invitee[]>
  guestRow: (id: string) => Promise<GuestRow | undefined>
  /** Emails the app has sent since this test started. */
  sentEmails: () => SentEmail[]
}

type WorkerFixtures = { db: postgres.Sql }

const databaseUrl = () => {
  const url = process.env.E2E_DATABASE_URL
  if (!url) throw new Error('E2E_DATABASE_URL is provided by bun run test:e2e')
  return url
}

const outboxLines = () => {
  const outbox = process.env.E2E_OUTBOX
  if (!outbox) throw new Error('E2E_OUTBOX is provided by bun run test:e2e')
  return readFileSync(outbox, 'utf8').split('\n').filter(Boolean)
}

export const test = base.extend<Fixtures, WorkerFixtures>({
  db: [
    async ({}, use) => {
      const sql = postgres(databaseUrl(), {
        max: 1,
        connect_timeout: 2,
        onnotice: () => {}
      })
      await use(sql)
      await sql.end()
    },
    { scope: 'worker' }
  ],

  invitation: async ({ db }, use, info) => {
    const created: string[] = []
    await use(async (...forenames) => {
      const run = randomBytes(4).toString('hex')
      const party: Invitee[] = forenames.map((forename) => ({
        id: randomUUID(),
        forename,
        surname: `${info.project.name}-${run}`,
        email: `${forename.toLowerCase()}-${run}@example.test`,
        // Mixed case, so the lookup's normalisation is exercised.
        guestKey: `Key${randomBytes(6).toString('hex')}`
      }))
      const lead = party[0]
      if (!lead) throw new Error('An invitation needs at least one guest')
      for (const guest of party) {
        created.push(guest.id)
        await db`INSERT INTO guest (id, forename, surname, email, phone,
            address1, song, artist, "guestKey", "parentId")
          VALUES (${guest.id}, ${guest.forename}, ${guest.surname},
            ${guest.email}, '07700900000', '1 Test Road', '', '',
            ${guest.guestKey.toLowerCase()},
            ${guest === lead ? null : lead.id})`
      }
      return party
    })
    if (created.length) await db`DELETE FROM guest WHERE id IN ${db(created)}`
  },

  guestRow: async ({ db }, use) => {
    await use(async (id) => {
      const [row] = await db<GuestRow[]>`SELECT rsvp,
          rsvp_answer AS "rsvpAnswer", "starterId", "mainId", "puddingId",
          "dietaryRequirements", song, artist, email
        FROM guest WHERE id = ${id}`
      return row
    })
  },

  sentEmails: async ({}, use) => {
    const before = outboxLines().length
    await use(() =>
      outboxLines()
        .slice(before)
        .map((line) => JSON.parse(line) as SentEmail)
    )
  }
})

export { expect }

/**
 * The home page shows the invitation-code form only over a landing image.
 * When a run has none yet, the signed-in planner uploads one through the
 * app's own upload route and image procedure.
 */
export async function ensureLandingImage(
  db: postgres.Sql,
  planner: APIRequestContext,
  origin: string
) {
  const [existing] = await db`SELECT 1 FROM image WHERE type = 'landing'`
  if (existing) return
  const png = await sharp({
    create: { width: 64, height: 48, channels: 3, background: '#d9a5b3' }
  })
    .png()
    .toBuffer()
  const upload = await planner.post('/api/images', {
    headers: { Origin: origin, 'Content-Type': 'image/png' },
    data: png
  })
  expect(upload.status()).toBe(201)
  const { key } = (await upload.json()) as { key: string }
  const saved = await planner.post('/api/trpc/image.update', {
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    data: { json: { id: randomUUID(), type: 'landing', key } }
  })
  expect(saved.ok()).toBe(true)
}
