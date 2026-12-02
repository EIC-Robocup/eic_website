/**
 * Who may give, change or take away sign in access, shared by the People page and Settings.
 *
 * - Owners may do anything, except change their own sign in email or their own access, so
 *   nobody locks themselves out by mistake. Ask another owner.
 * - Editors maintain the People page, so they may give and take away Member access (add or
 *   change a member's email). They can't touch an editor's or owner's sign in, give more than
 *   Member, or move an email that already has Editor or Owner access (ADMIN_EMAILS, or the
 *   old editors list) onto a person.
 */
import { asc, eq, or } from 'drizzle-orm';
import { ACCESS_LABELS } from '#lib/content/labels.ts';
import { isBootstrapEmail, type SessionEditor } from './auth.ts';
import { db } from './db/index.ts';
import { editors, people, type AccessLevel, type EditorRole } from './db/schema.ts';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Higher is more: for "would this move lower someone's access". */
export const ACCESS_RANK: Record<AccessLevel | 'none', number> = { none: 0, member: 1, editor: 2, owner: 3 };

export type AccessChange = {
	fromEmail: string | null;
	toEmail: string | null;
	fromAccess: AccessLevel | null;
	toAccess: AccessLevel | null;
	/** The role `toEmail` has on the old editors list, when it is still there. */
	legacyRole: EditorRole | null;
};

const memberOrLess = (access: AccessLevel | null) => access === null || access === 'member';

/** Why `actor` may not make this change, or null when they may (or nothing changes). */
export function accessChangeError(actor: SessionEditor, change: AccessChange): string | null {
	const { fromEmail, toEmail, fromAccess, toAccess, legacyRole } = change;
	if (fromEmail === toEmail && fromAccess === toAccess) return null;

	if (fromEmail === actor.email && toEmail !== actor.email) {
		return 'You can’t change your own sign in email. Ask an owner.';
	}
	if (toEmail === actor.email && toAccess !== actor.access) {
		return `You can’t change your own access. Keep it as ${ACCESS_LABELS[actor.access]}, or ask an owner.`;
	}
	// Adding your own email to your own entry (one with no email yet) keeps the access you have.
	// Putting it on someone else's entry is an ordinary change, checked below: it takes that
	// person's sign in away, so for editors it is refused like any other Editor grant.
	if (toEmail === actor.email && (fromEmail === null || fromEmail === actor.email)) return null;

	if (actor.access === 'owner') return null;
	if (!memberOrLess(fromAccess) || (fromEmail !== null && isBootstrapEmail(fromEmail))) {
		return 'Only owners can change an editor’s or owner’s sign in.';
	}
	if (!memberOrLess(toAccess)) return 'Only owners can give Editor or Owner access.';
	if (toEmail !== null && (legacyRole !== null || isBootstrapEmail(toEmail))) {
		return 'This email already has Editor or Owner access. Only owners can add it to a person.';
	}
	return null;
}

/** Why `actor` may not remove this person, or null when they may. */
export function removeError(actor: SessionEditor, person: { email: string | null; access: AccessLevel | null }): string | null {
	if (person.email !== null && person.email === actor.email) return 'You can’t remove yourself. Ask an owner.';
	if (actor.access === 'owner') return null;
	if (!memberOrLess(person.access) || (person.email !== null && isBootstrapEmail(person.email))) {
		return 'Only owners can remove an editor or owner.';
	}
	return null;
}

/**
 * Lock everyone with Owner access (People rows, and old editors rows with role owner) plus the
 * People row being changed, always in the same order (People by id, then editors by id). Call
 * it first in every transaction that changes sign in access: two owners changing each other at
 * the same moment then wait for one another instead of deadlocking, and can't both succeed.
 */
export async function lockOwners(tx: Tx, personId?: string | null): Promise<void> {
	await tx
		.select({ id: people.id })
		.from(people)
		.where(personId ? or(eq(people.access, 'owner'), eq(people.id, personId)) : eq(people.access, 'owner'))
		.orderBy(asc(people.id))
		.for('update');
	await tx.select({ id: editors.id }).from(editors).where(eq(editors.role, 'owner')).orderBy(asc(editors.id)).for('update');
}

/** After lockOwners: whether `actor` still has the access their session was given. */
export async function actorStillAllowed(tx: Tx, actor: SessionEditor): Promise<boolean> {
	if (isBootstrapEmail(actor.email)) return true;
	if (actor.personId) {
		const [me] = await tx
			.select({ access: people.access, email: people.email })
			.from(people)
			.where(eq(people.id, actor.personId));
		return me?.email === actor.email && me.access === actor.access;
	}
	// On the old editors list: still there, with the same role, and not on the People page since.
	const [me] = await tx.select({ role: editors.role }).from(editors).where(eq(editors.email, actor.email));
	const [onPeople] = await tx.select({ id: people.id }).from(people).where(eq(people.email, actor.email)).limit(1);
	return !onPeople && me?.role === actor.access;
}
