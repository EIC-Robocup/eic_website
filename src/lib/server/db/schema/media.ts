import { integer, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt } from './columns.ts';

/** Files uploaded through the admin panel into the Supabase Storage "media" bucket. */
export const media = pgTable('media', {
	id: uuid('id').primaryKey().defaultRandom(),
	/** Object path inside the bucket. */
	path: text('path').notNull().unique(),
	url: text('url').notNull(),
	filename: text('filename').notNull(),
	mimeType: text('mime_type').notNull(),
	size: integer('size').notNull(),
	alt: text('alt').notNull().default(''),
	uploadedBy: text('uploaded_by'),
	createdAt
}).enableRLS();

export type Media = typeof media.$inferSelect;
