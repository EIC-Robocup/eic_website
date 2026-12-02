import { error } from '@sveltejs/kit';
import { eq, getTableName, sql, type Column, type SQL } from 'drizzle-orm';
import { ADMIN_EMAILS } from '$app/env/private';
import { PERMISSIONS, can, canAny, isPermission, type Permission } from '#lib/permissions.ts';
import { db } from './db';
import { editors, people } from './db/schema.ts';

/** A role with the permissions it gives (every permission for an all_permissions role). */
export type RoleInfo = {
	id: string;
	name: string;
	description: string;
	allPermissions: boolean;
	isDefault: boolean;
	sortOrder: number;
	permissions: Permission[];
};

/**
 * Someone who may sign in, available as `locals.account` on admin routes. Their role comes
 * from their entry on the People page (`people.email` + `people.role_id`), from ADMIN_EMAILS,
 * or from the old editors list for an editor whose email is not on the People page yet.
 */
export type SessionAccount = {
	/** Their People entry, or null (an ADMIN_EMAILS owner or an old editor not on the People page). */
	personId: string | null;
	email: string;
	name: string | null;
	role: { id: string; name: string };
	permissions: Permission[];
};

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export function normalizeEmail(email: string): string {
	return email.trim().toLowerCase();
}

const bootstrapEmails = new Set(
	(ADMIN_EMAILS ?? '')
		.split(',')
		.map((e) => normalizeEmail(e))
		.filter(Boolean)
);

/** Emails from ADMIN_EMAILS may always sign in, with the owner role, whatever the People page says. */
export function isBootstrapEmail(email: string): boolean {
	return bootstrapEmails.has(normalizeEmail(email));
}

/** Every ADMIN_EMAILS address, lower case. */
export function listBootstrapEmails(): string[] {
	return [...bootstrapEmails];
}

type RoleRow = {
	id: string;
	name: string;
	description: string;
	all_permissions: boolean;
	is_default: boolean;
	sort_order: number;
	permissions: string[] | null;
};

/** Every role with its permissions, in display order. */
export async function listRoles(run: typeof db | Tx = db): Promise<RoleInfo[]> {
	const rows = await run.execute<RoleRow>(sql`
		select r.id, r.name, r.description, r.all_permissions, r.is_default, r.sort_order,
			coalesce(array_agg(rp.permission) filter (where rp.permission is not null), '{}') as permissions
		from roles r
		left join role_permissions rp on rp.role_id = r.id
		group by r.id
		order by r.sort_order, r.name
	`);
	return rows.map((row) => ({
		id: row.id,
		name: row.name,
		description: row.description,
		allPermissions: row.all_permissions,
		isDefault: row.is_default,
		sortOrder: row.sort_order,
		permissions: row.all_permissions ? [...PERMISSIONS] : (row.permissions ?? []).filter(isPermission)
	}));
}

/**
 * The role ADMIN_EMAILS get: the first role with every permission. If the roles table has none
 * (it was emptied by hand), a stand-in owner, so ADMIN_EMAILS still work as the way back in.
 */
export function ownerRole(roles: readonly RoleInfo[]): RoleInfo {
	return (
		roles.find((r) => r.allPermissions) ?? {
			id: 'owner',
			name: 'Owner',
			description: '',
			allPermissions: true,
			isDefault: false,
			sortOrder: 0,
			permissions: [...PERMISSIONS]
		}
	);
}

/**
 * The account for a verified email, or null when it may not sign in. Once an email is on the
 * People page, that entry decides; the old editors list only counts for emails that are not.
 */
export async function findAccount(email: string): Promise<SessionAccount | null> {
	const normalized = normalizeEmail(email);
	if (!normalized) return null;
	const bootstrap = isBootstrapEmail(normalized);

	const [[person], roles] = await Promise.all([
		db
			.select({ id: people.id, name: people.name, roleId: people.roleId })
			.from(people)
			.where(eq(people.email, normalized))
			.limit(1),
		listRoles()
	]);
	const account = (personId: string | null, name: string | null, role: RoleInfo | undefined) =>
		role ? { personId, email: normalized, name, role: { id: role.id, name: role.name }, permissions: role.permissions } : null;

	if (person) {
		const role = bootstrap ? ownerRole(roles) : roles.find((r) => r.id === person.roleId);
		return account(person.id, person.name, role);
	}

	const [legacy] = await db
		.select({ name: editors.name, role: editors.role })
		.from(editors)
		.where(eq(editors.email, normalized))
		.limit(1);
	if (bootstrap) return account(null, legacy?.name ?? null, ownerRole(roles));
	if (!legacy) return null;
	return account(null, legacy.name, roles.find((r) => r.id === legacy.role));
}

/**
 * The name to show for whoever an edit's email belongs to (`updated_by`, `uploaded_by`), for a
 * select list: their People entry's name, or the old editors list's. Null when neither has one.
 *
 * Every name in the subqueries is written out with its table (Drizzle leaves columns
 * unqualified in single table selects), so the outer column can never bind to people or
 * editors by mistake, whatever it is called.
 */
export function accountNameFor(email: Column | SQL) {
	const outer = 'table' in email ? sql`${sql.identifier(getTableName(email.table))}.${sql.identifier(email.name)}` : email;
	return sql<string | null>`coalesce(
		(select account_people.name from people as account_people where account_people.email = ${outer}),
		(select account_editors.name from editors as account_editors where account_editors.email = ${outer})
	)`;
}

/** The same name for one email. */
export async function findAccountName(email: string): Promise<string | null> {
	const rows = await db.execute<{ name: string | null }>(sql`select ${accountNameFor(sql`${email}`)} as name`);
	return rows[0]?.name ?? null;
}

/** Record a successful sign in, and the Supabase user id it was made with. */
export async function markSignedIn(account: SessionAccount, userId: string | null): Promise<void> {
	const lastSignInAt = new Date();
	if (account.personId) {
		await db
			.update(people)
			// Signing in is not a change to the People page: keep updated_at (the sitemap's date).
			.set({ lastSignInAt, ...(userId ? { userId } : {}), updatedAt: sql`${people.updatedAt}` })
			.where(eq(people.id, account.personId));
	} else {
		await db
			.update(editors)
			.set({ lastSignInAt, ...(userId ? { userId } : {}) })
			.where(eq(editors.email, account.email));
	}
}

/** Whether the account's role includes `permission`. */
export function hasPermission(account: SessionAccount | null | undefined, permission: Permission): boolean {
	return can(account?.permissions, permission);
}

/** Anyone who may sign in (any role): the account, or a 401. For the dashboard. */
export function requireAccount(locals: App.Locals): SessionAccount {
	if (!locals.account) error(401, 'Sign in to continue.');
	return locals.account;
}

const FORBIDDEN = 'You don’t have access to this.';

/**
 * For admin loads and actions: the account, when its role includes `permission`. A 401 when
 * nobody is signed in, a 403 otherwise (a 401 would tell them to sign in again, which changes
 * nothing).
 */
export function requirePermission(locals: App.Locals, permission: Permission): SessionAccount {
	const account = requireAccount(locals);
	if (!can(account.permissions, permission)) error(403, FORBIDDEN);
	return account;
}

/** The same, for routes any of several permissions may use (uploads). */
export function requireAnyPermission(locals: App.Locals, permissions: readonly Permission[]): SessionAccount {
	const account = requireAccount(locals);
	if (!canAny(account.permissions, permissions)) error(403, FORBIDDEN);
	return account;
}

/** Only allow redirects back into the admin panel after sign in. */
export function safeNext(next: string | null | undefined): string {
	if (!next || !next.startsWith('/admin') || next.startsWith('//')) return '/admin';
	if (next.startsWith('/admin/login')) return '/admin';
	return next;
}
