/** Blog posts. */
import { sql } from 'drizzle-orm';
import { boolean, check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { createdAt, updatedAt } from './columns.ts';
import { projects } from './projects.ts';

export const POST_CATEGORIES = ['competition', 'engineering', 'research', 'club-life'] as const;
export type PostCategory = (typeof POST_CATEGORIES)[number];
export const POST_STATUSES = ['draft', 'published'] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export const posts = pgTable(
	'posts',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		slug: text('slug').notNull().unique(),
		title: text('title').notNull(),
		excerpt: text('excerpt'),
		/** Markdown. Rendered and sanitised on the server. */
		body: text('body').notNull().default(''),
		category: text('category', { enum: POST_CATEGORIES }).notNull().default('engineering'),
		/** Byline, e.g. "AI Team" or a person's name. */
		authorName: text('author_name'),
		status: text('status', { enum: POST_STATUSES }).notNull().default('draft'),
		publishedAt: timestamp('published_at', { withTimezone: true }),
		coverUrl: text('cover_url'),
		coverAlt: text('cover_alt'),
		coverCaption: text('cover_caption'),
		tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
		projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
		/** The big card at the top of the Blog page. */
		featured: boolean('featured').notNull().default(false),
		updatedBy: text('updated_by'),
		createdAt,
		updatedAt
	},
	(t) => [
		check(
			'posts_category_check',
			sql`${t.category} in ('competition', 'engineering', 'research', 'club-life')`
		),
		check('posts_status_check', sql`${t.status} in ('draft', 'published')`),
		index('posts_status_published_idx').on(t.status, t.publishedAt)
	]
).enableRLS();

export type Post = typeof posts.$inferSelect;
