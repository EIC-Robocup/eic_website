/** Projects: the Projects page, project pages and the home page's featured card. */
import { sql } from 'drizzle-orm';
import { boolean, check, integer, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt, updatedAt } from './columns.ts';

export const PROJECT_CATEGORIES = ['robot', 'software', 'research'] as const;
export type ProjectCategory = (typeof PROJECT_CATEGORIES)[number];
export const PROJECT_STATUSES = ['ongoing', 'active', 'archived'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export type ProjectSystem = { title: string; description: string };
export type ProjectPart = { qty: string; part: string; note: string };
export type GalleryImage = { url: string; alt: string; caption: string };

export const projects = pgTable(
	'projects',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		slug: text('slug').notNull().unique(),
		title: text('title').notNull(),
		category: text('category', { enum: PROJECT_CATEGORIES }).notNull().default('robot'),
		/** First (or only) year. */
		year: integer('year'),
		/** Last year, for projects that ran several years ("2006 to 2008"). */
		yearEnd: integer('year_end'),
		status: text('status', { enum: PROJECT_STATUSES }).notNull().default('ongoing'),
		/** Short line under the title, e.g. "Listens. Navigates. Grasps." */
		tagline: text('tagline'),
		/** One line used on cards and in meta descriptions. */
		summary: text('summary'),
		event: text('event'),
		place: text('place'),
		result: text('result'),
		teamSize: integer('team_size'),
		/** Big numeral beside the hero photo, e.g. "6th". */
		highlightValue: text('highlight_value'),
		/** Mono caption under the numeral, e.g. "RoboCup@Home 2026 · Incheon". */
		highlightLabel: text('highlight_label'),
		/** Handwritten note next to the numeral, e.g. "of 24 teams!". */
		highlightNote: text('highlight_note'),
		coverUrl: text('cover_url'),
		coverAlt: text('cover_alt'),
		coverCaption: text('cover_caption'),
		tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
		systems: jsonb('systems').$type<ProjectSystem[]>().notNull().default([]),
		parts: jsonb('parts').$type<ProjectPart[]>().notNull().default([]),
		software: text('software').array().notNull().default(sql`'{}'::text[]`),
		gallery: jsonb('gallery').$type<GalleryImage[]>().notNull().default([]),
		/** When set, cards link here instead of the project page (e.g. a GitHub repo). */
		linkUrl: text('link_url'),
		repoUrl: text('repo_url'),
		paperUrl: text('paper_url'),
		/** Listed on the Projects page. */
		published: boolean('published').notNull().default(true),
		/** Big card on the home page. */
		featured: boolean('featured').notNull().default(false),
		showGallery: boolean('show_gallery').notNull().default(true),
		sortOrder: integer('sort_order').notNull().default(0),
		createdAt,
		updatedAt
	},
	(t) => [
		check('projects_category_check', sql`${t.category} in ('robot', 'software', 'research')`),
		check('projects_status_check', sql`${t.status} in ('ongoing', 'active', 'archived')`)
	]
).enableRLS();

export type Project = typeof projects.$inferSelect;
