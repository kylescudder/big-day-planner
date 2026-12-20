import { integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core'

// Wrong invitation codes tried from one client address, so codes can't be
// guessed endlessly. The key is a hash of the address, never the address.
export const guestCodeLimit = pgTable('guest_code_limit', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  windowStartedAt: timestamp('window_started_at', {
    withTimezone: true
  }).notNull()
})
