import { boolean, jsonb, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import { updatedAt } from './columns.ts';

/**
 * Editable copy and switches for each page section. `data` is validated against the
 * section's field definitions in src/lib/content/sections.ts; missing keys fall back
 * to the defaults defined there.
 */
export const siteSections = pgTable(
	'site_sections',
	{
		page: text('page').notNull(),
		key: text('key').notNull(),
		data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
		enabled: boolean('enabled').notNull().default(true),
		updatedBy: text('updated_by'),
		updatedAt
	},
	(t) => [primaryKey({ columns: [t.page, t.key] })]
).enableRLS();

export type SiteSection = typeof siteSections.$inferSelect;
