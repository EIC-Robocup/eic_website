/**
 * Signing in: roles, their permissions and the old editors list. A person's role is
 * people.role_id (people.ts).
 */
import { sql } from 'drizzle-orm';
import {
	boolean,
	check,
	integer,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uniqueIndex,
	uuid
} from 'drizzle-orm/pg-core';
import { createdAt, updatedAt } from './columns.ts';

export const EDITOR_ROLES = ['owner', 'editor'] as const;
export type EditorRole = (typeof EDITOR_ROLES)[number];

/**
 * Roles for signing in: a name and a set of permissions (role_permissions). people.role_id
 * gives a person one. The permissions code checks are listed in #lib/permissions.ts; the roles
 * are seeded by a migration (owner, editor, member).
 */
export const roles = pgTable(
	'roles',
	{
		/** A short slug, e.g. 'editor'. */
		id: text('id').primaryKey(),
		name: text('name').notNull(),
		description: text('description').notNull().default(''),
		/**
		 * Has every permission, including ones added later, so someone can always fix roles.
		 * The owner role; ADMIN_EMAILS get the first such role.
		 */
		allPermissions: boolean('all_permissions').notNull().default(false),
		/** Suggested when an email is added to someone listed as a member. At most one. */
		isDefault: boolean('is_default').notNull().default(false),
		sortOrder: integer('sort_order').notNull().default(0),
		createdAt,
		updatedAt
	},
	(t) => [uniqueIndex('roles_default_idx').on(t.isDefault).where(sql`${t.isDefault}`)]
).enableRLS();

/** Which role has which permission. Names not in #lib/permissions.ts are ignored. */
export const rolePermissions = pgTable(
	'role_permissions',
	{
		roleId: text('role_id')
			.notNull()
			.references(() => roles.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
		permission: text('permission').notNull()
	},
	(t) => [primaryKey({ columns: [t.roleId, t.permission] })]
).enableRLS();

/**
 * The admin sign in list from before people and accounts were merged. It only counts for
 * editors whose email is not on the People page yet (findAccount in #lib/server/auth.ts).
 * When an owner adds that email to a person, the row moves onto them and is deleted
 * (savePerson in routes/admin/(app)/people/people.server.ts). Nothing adds rows any more;
 * drop the table once it is empty.
 */
export const editors = pgTable(
	'editors',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		/** Always stored lower case. */
		email: text('email').notNull().unique(),
		name: text('name'),
		role: text('role', { enum: EDITOR_ROLES }).notNull().default('editor'),
		/** Supabase auth user id, filled in on first sign in. */
		userId: uuid('user_id'),
		invitedBy: text('invited_by'),
		lastSignInAt: timestamp('last_sign_in_at', { withTimezone: true }),
		createdAt,
		updatedAt
	},
	(t) => [check('editors_role_check', sql`${t.role} in ('owner', 'editor')`)]
).enableRLS();

export type Role = typeof roles.$inferSelect;
export type Editor = typeof editors.$inferSelect;
