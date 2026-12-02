import { describe, expect, it } from 'vitest';
import { accessChangeError, removeError, type AccessChange, type RuleRole } from '#lib/access-rules.ts';
import { editor, member, owner, writer } from './roles.ts';

const actor = (email: string, role: RuleRole) => ({ email, role: { id: role.id, name: role.name }, permissions: role.permissions });

const anOwner = actor('owner@example.com', owner);
const anEditor = actor('editor@example.com', editor);
const aLegacyEditor = actor('legacy@example.com', editor);
const aWriter = actor('writer@example.com', writer);

/** A change to an entry with no email or role yet, with overrides. */
const change = (overrides: Partial<AccessChange>): AccessChange => ({
	fromEmail: null,
	toEmail: null,
	fromAlwaysOwner: false,
	toAlwaysOwner: false,
	fromRole: null,
	toRole: null,
	legacyRole: null,
	ownerRole: owner,
	...overrides
});

describe('accessChangeError', () => {
	it('allows anything when nothing changes', () => {
		expect(accessChangeError(aWriter, change({}))).toBeNull();
		const same = { fromEmail: 'a@example.com', toEmail: 'a@example.com', fromRole: owner, toRole: owner };
		expect(accessChangeError(anEditor, change(same))).toBeNull();
	});

	describe('your own sign in', () => {
		it('refuses changing or clearing your own email', () => {
			const moved = change({ fromEmail: anOwner.email, toEmail: 'new@example.com', fromRole: owner, toRole: owner });
			expect(accessChangeError(anOwner, moved)).toMatch(/your own sign in email/);
			const cleared = change({ fromEmail: anOwner.email, fromRole: owner, toRole: owner });
			expect(accessChangeError(anOwner, cleared)).toMatch(/your own sign in email/);
		});

		it('refuses changing your own role', () => {
			const lowered = change({ fromEmail: anEditor.email, toEmail: anEditor.email, fromRole: editor, toRole: member });
			expect(accessChangeError(anEditor, lowered)).toBe(
				'You can’t change your own role. Keep it as Editor, or ask someone who can give it.'
			);
			const dropped = change({ fromEmail: anOwner.email, toEmail: anOwner.email, fromRole: owner, toRole: null });
			expect(accessChangeError(anOwner, dropped)).toMatch(/your own role/);
		});

		it('refuses your own email on a new entry with another role', () => {
			const other = change({ toEmail: anOwner.email, toRole: member });
			expect(accessChangeError(anOwner, other)).toMatch(/your own role/);
		});

		it('allows your own email on an entry with no email, with the role you have', () => {
			expect(accessChangeError(anOwner, change({ toEmail: anOwner.email, toRole: owner }))).toBeNull();
			expect(accessChangeError(aLegacyEditor, change({ toEmail: aLegacyEditor.email, toRole: editor }))).toBeNull();
			// Even for a role that can't change who signs in.
			expect(accessChangeError(aWriter, change({ toEmail: aWriter.email, toRole: writer }))).toBeNull();
		});
	});

	describe('an old editors list editor moving onto the People page', () => {
		it("can't take an owner's entry", () => {
			const takeover = change({ fromEmail: 'owner2@example.com', toEmail: aLegacyEditor.email, fromRole: owner, toRole: editor });
			expect(accessChangeError(aLegacyEditor, takeover)).toBe('You can’t change the sign in of someone with the Owner role.');
		});

		it("can't take a member's entry", () => {
			const takeover = change({ fromEmail: 'member@example.com', toEmail: aLegacyEditor.email, fromRole: member, toRole: editor });
			expect(accessChangeError(aLegacyEditor, takeover)).toBe('You can’t give the Editor role.');
		});
	});

	describe('an editor (roles.assign)', () => {
		it('gives Member to a new email', () => {
			expect(accessChangeError(anEditor, change({ toEmail: 'new@example.com', toRole: member }))).toBeNull();
		});

		it('changes and takes away a member’s sign in', () => {
			const moved = { fromEmail: 'member@example.com', fromRole: member, toRole: member };
			expect(accessChangeError(anEditor, change({ ...moved, toEmail: 'other@example.com' }))).toBeNull();
			expect(accessChangeError(anEditor, change({ ...moved, toEmail: 'member@example.com', toRole: null }))).toBeNull();
		});

		it("can't give Editor or Owner", () => {
			expect(accessChangeError(anEditor, change({ toEmail: 'new@example.com', toRole: editor }))).toBe(
				'You can’t give the Editor role.'
			);
			expect(accessChangeError(anEditor, change({ toEmail: 'new@example.com', toRole: owner }))).toBe(
				'You can’t give the Owner role.'
			);
		});

		it("can't change an owner's sign in", () => {
			const email = change({ fromEmail: 'owner2@example.com', toEmail: 'mine@example.com', fromRole: owner, toRole: owner });
			expect(accessChangeError(anEditor, email)).toBe('You can’t change the sign in of someone with the Owner role.');
			const role = change({ fromEmail: 'owner2@example.com', toEmail: 'owner2@example.com', fromRole: owner, toRole: member });
			expect(accessChangeError(anEditor, role)).toMatch(/Owner role/);
		});

		it("can't touch an ADMIN_EMAILS entry, whatever role it shows", () => {
			const entry = { fromEmail: 'boss@example.com', fromAlwaysOwner: true, fromRole: member };
			expect(accessChangeError(anEditor, change({ ...entry, toEmail: 'boss@example.com', toRole: null }))).toBe(
				'You can’t change the sign in of someone with the Owner role.'
			);
			expect(accessChangeError(anEditor, change({ ...entry, fromRole: null, toEmail: null }))).toMatch(/Owner role/);
		});

		it("can't put an ADMIN_EMAILS address on an entry", () => {
			const added = change({ toEmail: 'boss@example.com', toAlwaysOwner: true, toRole: member });
			expect(accessChangeError(anEditor, added)).toBe('This email already has the Owner role. Ask someone who can give it.');
		});

		it("can't take an old editor's email", () => {
			const taken = change({ toEmail: 'legacy@example.com', toRole: member, legacyRole: editor });
			expect(accessChangeError(anEditor, taken)).toBe('This email already has the Editor role. Ask someone who can give it.');
		});

		it('may move an old editors list member', () => {
			const moved = change({ toEmail: 'old@example.com', toRole: member, legacyRole: member });
			expect(accessChangeError(anEditor, moved)).toBeNull();
		});
	});

	describe('an owner (roles.manage)', () => {
		it('gives any role and changes anyone else', () => {
			expect(accessChangeError(anOwner, change({ toEmail: 'new@example.com', toRole: owner }))).toBeNull();
			expect(accessChangeError(anOwner, change({ toEmail: 'new@example.com', toRole: editor }))).toBeNull();
			const demote = change({ fromEmail: 'owner2@example.com', toEmail: 'owner2@example.com', fromRole: owner, toRole: editor });
			expect(accessChangeError(anOwner, demote)).toBeNull();
		});

		it('changes ADMIN_EMAILS entries and takes old editors', () => {
			const admin = change({ fromEmail: 'boss@example.com', fromAlwaysOwner: true, toEmail: 'boss2@example.com', toAlwaysOwner: true });
			expect(accessChangeError(anOwner, admin)).toBeNull();
			const legacy = change({ toEmail: 'legacy@example.com', toRole: editor, legacyRole: editor });
			expect(accessChangeError(anOwner, legacy)).toBeNull();
		});

		it('works the same with roles.manage alone', () => {
			const manager = actor('manager@example.com', { id: 'manager', name: 'Manager', permissions: ['roles.manage'] });
			expect(accessChangeError(manager, change({ toEmail: 'new@example.com', toRole: owner }))).toBeNull();
		});
	});

	it('refuses every sign in change to a role without roles.assign', () => {
		const message = 'Your role can’t change who signs in.';
		expect(accessChangeError(aWriter, change({ toEmail: 'new@example.com', toRole: member }))).toBe(message);
		expect(accessChangeError(aWriter, change({ toEmail: 'new@example.com' }))).toBe(message);
		const cleared = change({ fromEmail: 'member@example.com', fromRole: member, toEmail: 'member@example.com' });
		expect(accessChangeError(aWriter, cleared)).toBe(message);
	});

	it('counts the ADMIN_EMAILS flags only with an email', () => {
		expect(accessChangeError(anEditor, change({ fromAlwaysOwner: true, toEmail: 'new@example.com', toRole: member }))).toBeNull();
		expect(accessChangeError(anEditor, change({ fromEmail: 'a@example.com', toAlwaysOwner: true, fromRole: member }))).toBeNull();
	});
});

describe('removeError', () => {
	const person = (email: string | null, role: RuleRole | null, alwaysOwner = false) => ({ email, role, alwaysOwner });

	it('refuses removing yourself', () => {
		expect(removeError(anOwner, person(anOwner.email, owner), owner)).toBe(
			'You can’t remove yourself. Ask someone who can give your role.'
		);
		expect(removeError(anEditor, person(anEditor.email, editor), owner)).toMatch(/remove yourself/);
	});

	it('lets an editor remove a member, or someone with no role', () => {
		expect(removeError(anEditor, person('member@example.com', member), owner)).toBeNull();
		expect(removeError(anEditor, person('kept@example.com', null), owner)).toBeNull();
		expect(removeError(anEditor, person(null, null), owner)).toBeNull();
	});

	it('refuses an editor removing an editor or owner', () => {
		expect(removeError(anEditor, person('editor2@example.com', editor), owner)).toBe(
			'You can’t remove someone with the Editor role.'
		);
		expect(removeError(anEditor, person('owner2@example.com', owner), owner)).toBe(
			'You can’t remove someone with the Owner role.'
		);
	});

	it('treats an ADMIN_EMAILS person as an owner', () => {
		expect(removeError(anEditor, person('boss@example.com', null, true), owner)).toBe(
			'You can’t remove someone with the Owner role.'
		);
		expect(removeError(anEditor, person('boss@example.com', member, true), owner)).toMatch(/Owner role/);
		expect(removeError(anOwner, person('boss@example.com', null, true), owner)).toBeNull();
	});

	it('lets an owner remove another owner', () => {
		expect(removeError(anOwner, person('owner2@example.com', owner), owner)).toBeNull();
	});

	it('lets a role without roles.assign remove only people without a role', () => {
		expect(removeError(aWriter, person(null, null), owner)).toBeNull();
		expect(removeError(aWriter, person('member@example.com', member), owner)).toBe(
			'You can’t remove someone with the Member role.'
		);
	});
});
