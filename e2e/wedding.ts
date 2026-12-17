// The wedding every e2e run starts from: the couple, the day and the menu.
// e2e/run.ts seeds it before the server starts; specs only read it.
// Addresses use the reserved example.test domain, so nothing is deliverable.
import type postgres from 'postgres'

const DAY = 86_400_000

export const wedding = {
  espoused: {
    id: 'e2e00000-0000-4000-8000-000000000001',
    bride: 'Ada',
    groom: 'Ben',
    brideEmail: 'bride@example.test',
    groomEmail: 'groom@example.test'
  },
  details: {
    id: 'e2e00000-0000-4000-8000-000000000002',
    address1: 'The Old Barn',
    town: 'Testbury',
    county: 'Testshire',
    postcode: 'TE5 7ED'
  },
  starters: [
    { id: 'e2e00000-0000-4000-8000-0000000000a1', text: 'Tomato soup' },
    { id: 'e2e00000-0000-4000-8000-0000000000a2', text: 'Smoked salmon' }
  ],
  mains: [
    { id: 'e2e00000-0000-4000-8000-0000000000b1', text: 'Roast beef' },
    { id: 'e2e00000-0000-4000-8000-0000000000b2', text: 'Mushroom risotto' }
  ],
  puddings: [
    { id: 'e2e00000-0000-4000-8000-0000000000c1', text: 'Sticky toffee' },
    { id: 'e2e00000-0000-4000-8000-0000000000c2', text: 'Lemon tart' }
  ]
} as const

/** Idempotent, so a reused disposable database keeps working. */
export async function seedWedding(sql: postgres.Sql) {
  const { espoused, details } = wedding
  const start = new Date(Date.now() + 200 * DAY)
  start.setUTCHours(13, 0, 0, 0)
  const end = new Date(start.getTime() + 10 * 3_600_000)
  await sql`INSERT INTO espoused (id, bride, groom, bride_email, groom_email)
    VALUES (${espoused.id}, ${espoused.bride}, ${espoused.groom},
            ${espoused.brideEmail}, ${espoused.groomEmail})
    ON CONFLICT (id) DO NOTHING`
  // The date moves with the run, so "days to go" never reaches the past.
  await sql`INSERT INTO detail (id, address1, town, county, postcode,
      start_date_time, end_date_time, song_request,
      rsvp_deadline_date_time, menu_deadline_date_time)
    VALUES (${details.id}, ${details.address1}, ${details.town},
            ${details.county}, ${details.postcode}, ${start}, ${end}, true,
            ${new Date(start.getTime() - 60 * DAY)},
            ${new Date(start.getTime() - 30 * DAY)})
    ON CONFLICT (id) DO UPDATE SET start_date_time = EXCLUDED.start_date_time,
      end_date_time = EXCLUDED.end_date_time, song_request = true`
  for (const [table, rows] of [
    ['starter', wedding.starters],
    ['main', wedding.mains],
    ['pudding', wedding.puddings]
  ] as const)
    for (const row of rows)
      await sql`INSERT INTO ${sql(table)} (id, text)
        VALUES (${row.id}, ${row.text}) ON CONFLICT (id) DO NOTHING`
}
