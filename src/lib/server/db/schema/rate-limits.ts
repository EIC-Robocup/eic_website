import { index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/**
 * Fixed window counters for limits that must hold across server instances, such as sign in
 * emails and codes (see #lib/server/rate-limit.ts). Keys carry hashes, never raw addresses.
 * Rows older than a day are deleted by the daily /api/health cron.
 */
export const rateLimits = pgTable(
	'rate_limits',
	{
		key: text('key').primaryKey(),
		windowStart: timestamp('window_start', { withTimezone: true }).notNull().defaultNow(),
		hits: integer('hits').notNull().default(1)
	},
	(t) => [index('rate_limits_window_idx').on(t.windowStart)]
).enableRLS();

export type RateLimit = typeof rateLimits.$inferSelect;
