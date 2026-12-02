/** The People page: teams and people. A person with an email and a role can sign in. */
import { sql } from 'drizzle-orm';
import {
	boolean,
	check,
	index,
	integer,
	pgTable,
	text,
	timestamp,
	uuid
} from 'drizzle-orm/pg-core';
import { roles } from './accounts.ts';
import { createdAt, updatedAt } from './columns.ts';

/** Teams on the People page, in display order. */
export const teams = pgTable('teams', {
	id: uuid('id').primaryKey().defaultRandom(),
	slug: text('slug').notNull().unique(),
	name: text('name').notNull(),
	sortOrder: integer('sort_order').notNull().default(0),
	createdAt,
	updatedAt
}).enableRLS();

export const PERSON_KINDS = ['member', 'advisor', 'alumni'] as const;
export type PersonKind = (typeof PERSON_KINDS)[number];

export const people = pgTable(
	'people',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		name: text('name').notNull(),
		/** Shown under the name. Empty means "<team> team". */
		role: text('role'),
		kind: text('kind', { enum: PERSON_KINDS }).notNull().default('member'),
		teamId: uuid('team_id').references(() => teams.id, { onDelete: 'set null' }),
		/** Leads get their role in brand red. */
		isLead: boolean('is_lead').notNull().default(false),
		/** Shown in the People strip on the home page. */
		featured: boolean('featured').notNull().default(false),
		/** Year the person joined. */
		cohort: integer('cohort'),
		photoUrl: text('photo_url'),
		profileUrl: text('profile_url'),
		visible: boolean('visible').notNull().default(true),
		sortOrder: integer('sort_order').notNull().default(0),
		/**
		 * The address they sign in with, always lower case. Signing in with this email links the
		 * Supabase user to this person. Admin only: never select it in a public query.
		 */
		email: text('email').unique(),
		/** Their role when signed in; null means they can't sign in. Needs an email. */
		roleId: text('role_id').references(() => roles.id, { onUpdate: 'cascade' }),
		/** Supabase auth user id, recorded at sign in. */
		userId: uuid('user_id'),
		lastSignInAt: timestamp('last_sign_in_at', { withTimezone: true }),
		createdAt,
		updatedAt
	},
	(t) => [
		check('people_kind_check', sql`${t.kind} in ('member', 'advisor', 'alumni')`),
		check('people_email_lower_check', sql`${t.email} = lower(btrim(${t.email}))`),
		check('people_role_email_check', sql`${t.roleId} is null or ${t.email} is not null`),
		index('people_team_idx').on(t.teamId)
	]
).enableRLS();

export type Team = typeof teams.$inferSelect;
export type Person = typeof people.$inferSelect;
