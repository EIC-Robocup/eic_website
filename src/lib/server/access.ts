/**
 * Who may give, change or take away a role, shared by the People page and Settings. There are
 * no ranks: it all follows from permissions (canGrant in #lib/permissions.ts).
 *
 * - You need `roles.assign` (smaller roles) or `roles.manage` (any role) to change anyone's
 *   sign in, and you may only give a role you could, or touch someone whose role you could
 *   give. So an editor gives Member but can't touch an editor or owner.
 * - Nobody changes their own sign in email or role, so nobody locks themselves out by
 *   mistake. ADMIN_EMAILS count as holding the owner role.
 */
import { sql } from 'drizzle-orm';
import { can, canGrant } from '#lib/permissions.ts';
import { isBootstrapEmail, type RoleInfo, type SessionAccount } from './auth.ts';
import { db } from './db/index.ts';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type AccessChange = {
	fromEmail: string | null;
	toEmail: string | null;
	fromRole: RoleInfo | null;
	toRole: RoleInfo | null;
	/** The role `toEmail` has on the old editors list, when it is still there. */
	legacyRole: RoleInfo | null;
	/** The role ADMIN_EMAILS hold (ownerRole in auth.ts). */
	ownerRole: RoleInfo;
};

const mayGive = (actor: SessionAccount, role: RoleInfo) => canGrant(actor.permissions, role.permissions);

/** Why `actor` may not make this change, or null when they may (or nothing changes). */
export function accessChangeError(actor: SessionAccount, change: AccessChange): string | null {
	const { fromEmail, toEmail, fromRole, toRole, legacyRole, ownerRole } = change;
	if (fromEmail === toEmail && fromRole?.id === toRole?.id) return null;

	if (fromEmail === actor.email && toEmail !== actor.email) {
		return 'You can’t change your own sign in email. Ask someone who can give your role.';
	}
	if (toEmail === actor.email && toRole?.id !== actor.role.id) {
		return `You can’t change your own role. Keep it as ${actor.role.name}, or ask someone who can give it.`;
	}
	// Adding your own email to your own entry (one with no email yet) keeps the role you have.
	// Putting it on someone else's entry takes their sign in away, so it is checked below.
	if (toEmail === actor.email && (fromEmail === null || fromEmail === actor.email)) return null;

	if (!can(actor.permissions, 'roles.assign') && !can(actor.permissions, 'roles.manage')) {
		return 'Your role can’t change who signs in.';
	}
	const fromHeld = fromEmail !== null && isBootstrapEmail(fromEmail) ? ownerRole : fromRole;
	if (fromHeld && !mayGive(actor, fromHeld)) {
		return `You can’t change the sign in of someone with the ${fromHeld.name} role.`;
	}
	if (toRole && !mayGive(actor, toRole)) return `You can’t give the ${toRole.name} role.`;
	const toHeld = toEmail !== null && isBootstrapEmail(toEmail) ? ownerRole : legacyRole;
	if (toHeld && !mayGive(actor, toHeld)) {
		return `This email already has the ${toHeld.name} role. Ask someone who can give it.`;
	}
	return null;
}

/** Why `actor` may not remove this person, or null when they may. */
export function removeError(
	actor: SessionAccount,
	person: { email: string | null; role: RoleInfo | null },
	ownerRole: RoleInfo
): string | null {
	if (person.email !== null && person.email === actor.email) return 'You can’t remove yourself. Ask someone who can give your role.';
	const held = person.email !== null && isBootstrapEmail(person.email) ? ownerRole : person.role;
	if (held && !mayGive(actor, held)) return `You can’t remove someone with the ${held.name} role.`;
	return null;
}

/**
 * Lock everyone who can give roles (People rows whose role has every permission, roles.assign
 * or roles.manage, and every old editors row) plus the People row being changed, always in the
 * same order (People by id, then editors by id). Call it first in every transaction that
 * changes sign in: two people changing each other at the same moment then wait for one another
 * instead of deadlocking, and can't both succeed.
 */
export async function lockAccounts(tx: Tx, personId?: string | null): Promise<void> {
	await tx.execute(sql`
		select p.id from people p
		left join roles r on r.id = p.role_id
		where p.id = ${personId ?? null}::uuid
			or r.all_permissions
			or exists (
				select 1 from role_permissions rp
				where rp.role_id = p.role_id and rp.permission in ('roles.assign', 'roles.manage')
			)
		order by p.id
		for update of p
	`);
	await tx.execute(sql`select id from editors order by id for update`);
}

/** After lockAccounts: whether `actor` still has the email and role their session was given. */
export async function actorStillAllowed(tx: Tx, actor: SessionAccount): Promise<boolean> {
	if (isBootstrapEmail(actor.email)) return true;
	if (actor.personId) {
		const rows = await tx.execute<{ email: string | null; role_id: string | null }>(
			sql`select email, role_id from people where id = ${actor.personId}::uuid`
		);
		return rows[0]?.email === actor.email && rows[0]?.role_id === actor.role.id;
	}
	// On the old editors list: still there, with the same role, and not on the People page since.
	const legacy = await tx.execute<{ role: string }>(sql`select role from editors where email = ${actor.email}`);
	const onPeople = await tx.execute<{ id: string }>(sql`select id from people where email = ${actor.email} limit 1`);
	return !onPeople.length && legacy[0]?.role === actor.role.id;
}
