import { index, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt } from './columns.ts';

/** Feed for "Recent edits" on the admin dashboard. */
export const activity = pgTable(
	'activity',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		entityType: text('entity_type').notNull(),
		entityId: text('entity_id'),
		label: text('label').notNull(),
		action: text('action').notNull(),
		actorEmail: text('actor_email'),
		actorName: text('actor_name'),
		createdAt
	},
	(t) => [index('activity_created_idx').on(t.createdAt)]
).enableRLS();

export type Activity = typeof activity.$inferSelect;
