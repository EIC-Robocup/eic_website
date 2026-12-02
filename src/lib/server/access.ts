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
import { ACCESS_LABELS } from '#lib/content/labels.ts';
import { isBootstrapEmail, type SessionEditor } from './auth.ts';
import type { AccessLevel, EditorRole } from './db/schema.ts';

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
	if (toEmail === actor.email) {
		// Adding your own email to your entry is fine, at the access you already have.
		return toAccess === actor.access
			? null
			: `You can’t change your own access. Keep it as ${ACCESS_LABELS[actor.access]}, or ask an owner.`;
	}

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
