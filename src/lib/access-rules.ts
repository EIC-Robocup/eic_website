/**
 * Who may give, change or take away a role, shared by the People page and Settings. There are
 * no ranks: it all follows from permissions (canGrant in #lib/permissions.ts).
 *
 * - You need `roles.assign` (smaller roles) or `roles.manage` (any role) to change anyone's
 *   sign in, and you may only give a role you could, or touch someone whose role you could
 *   give. So an editor gives Member but can't touch an editor or owner.
 * - Nobody changes their own sign in email or role, so nobody locks themselves out by
 *   mistake. ADMIN_EMAILS count as holding the owner role.
 *
 * Pure and client safe: the caller says which emails are in ADMIN_EMAILS (isBootstrapEmail in
 * #lib/server/auth.ts). The locks these checks run under are in #lib/server/access.ts.
 */
import { can, canGrant } from '#lib/permissions.ts';

/** A role and what it gives (RoleInfo in #lib/server/auth.ts). */
export type RuleRole = { id: string; name: string; permissions: readonly string[] };

/** Who is making the change (SessionAccount in #lib/server/auth.ts). */
export type RuleActor = { email: string; role: { id: string; name: string }; permissions: readonly string[] };

export type AccessChange = {
	fromEmail: string | null;
	toEmail: string | null;
	/** Whether `fromEmail` is in ADMIN_EMAILS. */
	fromAlwaysOwner: boolean;
	/** Whether `toEmail` is in ADMIN_EMAILS. */
	toAlwaysOwner: boolean;
	fromRole: RuleRole | null;
	toRole: RuleRole | null;
	/** The role `toEmail` has on the old editors list, when it is still there. */
	legacyRole: RuleRole | null;
	/** The role ADMIN_EMAILS hold (ownerRole in #lib/server/auth.ts). */
	ownerRole: RuleRole;
};

const mayGive = (actor: RuleActor, role: RuleRole) => canGrant(actor.permissions, role.permissions);

/** Why `actor` may not make this change, or null when they may (or nothing changes). */
export function accessChangeError(actor: RuleActor, change: AccessChange): string | null {
	const { fromEmail, toEmail, fromAlwaysOwner, toAlwaysOwner, fromRole, toRole, legacyRole, ownerRole } = change;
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
	const fromHeld = fromEmail !== null && fromAlwaysOwner ? ownerRole : fromRole;
	if (fromHeld && !mayGive(actor, fromHeld)) {
		return `You can’t change the sign in of someone with the ${fromHeld.name} role.`;
	}
	if (toRole && !mayGive(actor, toRole)) return `You can’t give the ${toRole.name} role.`;
	const toHeld = toEmail !== null && toAlwaysOwner ? ownerRole : legacyRole;
	if (toHeld && !mayGive(actor, toHeld)) {
		return `This email already has the ${toHeld.name} role. Ask someone who can give it.`;
	}
	return null;
}

/** Why `actor` may not remove this person, or null when they may. */
export function removeError(
	actor: RuleActor,
	/** `alwaysOwner`: whether their email is in ADMIN_EMAILS. */
	person: { email: string | null; alwaysOwner: boolean; role: RuleRole | null },
	ownerRole: RuleRole
): string | null {
	if (person.email !== null && person.email === actor.email) return 'You can’t remove yourself. Ask someone who can give your role.';
	const held = person.email !== null && person.alwaysOwner ? ownerRole : person.role;
	if (held && !mayGive(actor, held)) return `You can’t remove someone with the ${held.name} role.`;
	return null;
}
