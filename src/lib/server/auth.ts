import { error } from '@sveltejs/kit';
import { eq, getTableName, sql, type Column, type SQL } from 'drizzle-orm';
import { ADMIN_EMAILS } from '$app/env/private';
import { db } from './db';
import { editors, people, type AccessLevel } from './db/schema';

/**
 * Someone who may sign in, available as `locals.account` on admin routes. Access comes from
 * their entry on the People page (`people.email` + `people.access`), from ADMIN_EMAILS, or
 * from the old editors list for an editor whose email is not on the People page yet.
 */
export type SessionAccount = {
	/** Their People entry, or null (an ADMIN_EMAILS owner or an old editor not on the People page). */
	personId: string | null;
	email: string;
	name: string | null;
	access: AccessLevel;
};

/** An account that may change the site (owners and editors): `locals.editor`. */
export type SessionEditor = SessionAccount & { access: 'owner' | 'editor' };

export function isEditorAccount(account: SessionAccount | null | undefined): account is SessionEditor {
	return account?.access === 'owner' || account?.access === 'editor';
}

export function normalizeEmail(email: string): string {
	return email.trim().toLowerCase();
}

const bootstrapEmails = new Set(
	(ADMIN_EMAILS ?? '')
		.split(',')
		.map((e) => normalizeEmail(e))
		.filter(Boolean)
);

/** Emails from ADMIN_EMAILS may always sign in, as owners, whatever the People page says. */
export function isBootstrapEmail(email: string): boolean {
	return bootstrapEmails.has(normalizeEmail(email));
}

/** Every ADMIN_EMAILS address, lower case. */
export function listBootstrapEmails(): string[] {
	return [...bootstrapEmails];
}

/**
 * The account for a verified email, or null when it may not sign in. Once an email is on the
 * People page, that entry decides; the old editors list only counts for emails that are not.
 */
export async function findAccount(email: string): Promise<SessionAccount | null> {
	const normalized = normalizeEmail(email);
	if (!normalized) return null;
	const bootstrap = isBootstrapEmail(normalized);

	const [person] = await db
		.select({ id: people.id, name: people.name, access: people.access })
		.from(people)
		.where(eq(people.email, normalized))
		.limit(1);
	if (person) {
		const access = bootstrap ? 'owner' : person.access;
		return access ? { personId: person.id, email: normalized, name: person.name, access } : null;
	}

	const [legacy] = await db
		.select({ name: editors.name, role: editors.role })
		.from(editors)
		.where(eq(editors.email, normalized))
		.limit(1);
	if (!legacy && !bootstrap) return null;
	return { personId: null, email: normalized, name: legacy?.name ?? null, access: bootstrap || !legacy ? 'owner' : legacy.role };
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

/** For admin pages anyone who can sign in may use (the dashboard, Bambuddy): the account, or a 401. */
export function requireAccount(locals: App.Locals): SessionAccount {
	if (!locals.account) error(401, 'Sign in to continue.');
	return locals.account;
}

/**
 * For admin actions and loads that read or change site content: the signed-in editor. A 401
 * when nobody is signed in, a 403 for a signed-in member (a 401 would tell them to sign in
 * again, which changes nothing).
 */
export function requireEditor(locals: App.Locals): SessionEditor {
	requireAccount(locals);
	if (!locals.editor) error(403, 'Only editors can do this.');
	return locals.editor;
}

/** For owner-only actions such as giving Editor or Owner access. */
export function requireOwner(locals: App.Locals): SessionEditor {
	const editor = requireEditor(locals);
	if (editor.access !== 'owner') error(403, 'Only owners can do this.');
	return editor;
}

/** Only allow redirects back into the admin panel after sign in. */
export function safeNext(next: string | null | undefined): string {
	if (!next || !next.startsWith('/admin') || next.startsWith('//')) return '/admin';
	if (next.startsWith('/admin/login')) return '/admin';
	return next;
}
