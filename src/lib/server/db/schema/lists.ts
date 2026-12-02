/** The admin Lists page: publications, achievements, archive photos and sponsors. */
import { integer, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt, updatedAt } from './columns.ts';

export const publications = pgTable('publications', {
	id: uuid('id').primaryKey().defaultRandom(),
	year: integer('year').notNull(),
	title: text('title').notNull(),
	venue: text('venue'),
	authors: text('authors'),
	url: text('url'),
	sortOrder: integer('sort_order').notNull().default(0),
	createdAt,
	updatedAt
}).enableRLS();

export const achievements = pgTable('achievements', {
	id: uuid('id').primaryKey().defaultRandom(),
	year: integer('year').notNull(),
	/** e.g. "6th", "1st", "Finalist". */
	placement: text('placement').notNull(),
	/** How many teams took part, e.g. 24 for "6th of 24". */
	entrants: integer('entrants'),
	/** Full name, e.g. "RoboCup@Home Open League". */
	competition: text('competition').notNull(),
	/** Short label on the timeline, e.g. "@Home". */
	shortName: text('short_name'),
	location: text('location'),
	sortOrder: integer('sort_order').notNull().default(0),
	createdAt,
	updatedAt
}).enableRLS();

/** Polaroid photos in the About page's "From the archive" section. */
export const archivePhotos = pgTable('archive_photos', {
	id: uuid('id').primaryKey().defaultRandom(),
	imageUrl: text('image_url').notNull(),
	alt: text('alt').notNull().default(''),
	caption: text('caption'),
	sortOrder: integer('sort_order').notNull().default(0),
	createdAt,
	updatedAt
}).enableRLS();

export const sponsors = pgTable('sponsors', {
	id: uuid('id').primaryKey().defaultRandom(),
	name: text('name').notNull(),
	logoUrl: text('logo_url'),
	url: text('url'),
	sortOrder: integer('sort_order').notNull().default(0),
	createdAt,
	updatedAt
}).enableRLS();

export type Publication = typeof publications.$inferSelect;
export type Achievement = typeof achievements.$inferSelect;
export type ArchivePhoto = typeof archivePhotos.$inferSelect;
export type Sponsor = typeof sponsors.$inferSelect;
