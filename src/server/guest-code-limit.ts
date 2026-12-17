import '@tanstack/react-start/server-only'
import { createHash } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import type { db } from './db'
import { guestCodeLimit } from './db/schema'

/** Wrong invitation codes one client address may try in each window. */
export const guestCodeAttempts = { max: 10, seconds: 3600 }

// Requests without a client address (local runs, a misrouted proxy) share one
// allowance rather than going unlimited.
const keyFor = (address: string | null) =>
  'address:' +
  (address
    ? createHash('sha256').update(address.trim().toLowerCase()).digest('hex')
    : 'unknown')

/**
 * Reserves one code attempt for this address before the lookup, atomically, so
 * parallel guesses can't overrun the limit. Returns false once the address has
 * used up its attempts for the window. Call refundGuestCodeAttempt when the
 * code turns out to be right, so only wrong codes count.
 */
export async function reserveGuestCodeAttempt(
  database: typeof db,
  address: string | null,
  now = new Date()
) {
  const expired = sql`${guestCodeLimit.windowStartedAt} <= ${new Date(now.getTime() - guestCodeAttempts.seconds * 1000).toISOString()}`
  const [reserved] = await database
    .insert(guestCodeLimit)
    .values({ key: keyFor(address), count: 1, windowStartedAt: now })
    .onConflictDoUpdate({
      target: guestCodeLimit.key,
      set: {
        count: sql`CASE WHEN ${expired} THEN 1 ELSE ${guestCodeLimit.count} + 1 END`,
        windowStartedAt: sql`CASE WHEN ${expired} THEN ${now.toISOString()}::timestamptz ELSE ${guestCodeLimit.windowStartedAt} END`
      },
      setWhere: sql`${expired} OR ${guestCodeLimit.count} < ${guestCodeAttempts.max}`
    })
    .returning({ count: guestCodeLimit.count })
  return reserved !== undefined
}

export async function refundGuestCodeAttempt(
  database: typeof db,
  address: string | null
) {
  await database
    .update(guestCodeLimit)
    .set({ count: sql`GREATEST(${guestCodeLimit.count} - 1, 0)` })
    .where(eq(guestCodeLimit.key, keyFor(address)))
}
