import { sql } from 'drizzle-orm';
import { boolean, check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { createdAt } from './columns.ts';

export const MESSAGE_TOPICS = ['joining', 'sponsorship', 'research', 'open-source', 'other'] as const;
export type MessageTopic = (typeof MESSAGE_TOPICS)[number];

/** Submissions from the contact form on the About page. Read in the admin Inbox. */
export const messages = pgTable(
	'messages',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		name: text('name').notNull(),
		email: text('email').notNull(),
		topic: text('topic', { enum: MESSAGE_TOPICS }).notNull().default('other'),
		body: text('body').notNull(),
		readAt: timestamp('read_at', { withTimezone: true }),
		archived: boolean('archived').notNull().default(false),
		/**
		 * Keyed hash of the sender's IP address (clientHash in #lib/server/rate-limit.ts), for the
		 * form's per-address limit. Never the address itself; cleared after a day by /api/health.
		 */
		ipHash: text('ip_hash'),
		createdAt
	},
	(t) => [
		check(
			'messages_topic_check',
			sql`${t.topic} in ('joining', 'sponsorship', 'research', 'open-source', 'other')`
		),
		index('messages_created_idx').on(t.createdAt),
		index('messages_ip_created_idx').on(t.ipHash, t.createdAt)
	]
).enableRLS();

export type Message = typeof messages.$inferSelect;
