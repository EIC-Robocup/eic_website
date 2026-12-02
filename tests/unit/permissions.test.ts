import { describe, expect, it } from 'vitest';
import { PERMISSIONS, can, canAny, canGrant, covers, isPermission } from '#lib/permissions.ts';
import { editor, member, owner, writer } from './roles.ts';

describe('can', () => {
	it('is true only for a permission the role holds', () => {
		expect(can(editor.permissions, 'posts.edit')).toBe(true);
		expect(can(editor.permissions, 'roles.manage')).toBe(false);
		expect(can(member.permissions, 'bambuddy.use')).toBe(true);
		expect(can(member.permissions, 'posts.edit')).toBe(false);
	});

	it('is false for no permissions', () => {
		expect(can([], 'posts.edit')).toBe(false);
		expect(can(null, 'posts.edit')).toBe(false);
		expect(can(undefined, 'posts.edit')).toBe(false);
	});
});

describe('canAny', () => {
	it('is true when one of the permissions is held', () => {
		expect(canAny(writer.permissions, ['media.manage', 'posts.edit'])).toBe(true);
		expect(canAny(member.permissions, ['media.manage', 'posts.edit'])).toBe(false);
	});

	it('is false for an empty list or no permissions', () => {
		expect(canAny(owner.permissions, [])).toBe(false);
		expect(canAny(null, ['posts.edit'])).toBe(false);
	});
});

describe('covers', () => {
	it('is true when every permission of the role is held', () => {
		expect(covers(editor.permissions, member.permissions)).toBe(true);
		expect(covers(editor.permissions, editor.permissions)).toBe(true);
		expect(covers(editor.permissions, owner.permissions)).toBe(false);
		expect(covers(member.permissions, writer.permissions)).toBe(false);
	});

	it('covers an empty role, unless nothing is held', () => {
		expect(covers(member.permissions, [])).toBe(true);
		expect(covers(null, [])).toBe(false);
	});
});

describe('canGrant', () => {
	it('lets an editor give Member, but not Editor or Owner', () => {
		expect(canGrant(editor.permissions, member.permissions)).toBe(true);
		expect(canGrant(editor.permissions, editor.permissions)).toBe(false);
		expect(canGrant(editor.permissions, owner.permissions)).toBe(false);
	});

	it('lets roles.manage give any role', () => {
		expect(canGrant(owner.permissions, owner.permissions)).toBe(true);
		expect(canGrant(['roles.manage'], owner.permissions)).toBe(true);
		expect(canGrant(['roles.manage'], editor.permissions)).toBe(true);
	});

	it('lets roles.assign give a role with no permissions', () => {
		expect(canGrant(editor.permissions, [])).toBe(true);
		expect(canGrant(member.permissions, [])).toBe(false);
	});

	it('refuses a role equal to your own', () => {
		expect(canGrant(['roles.assign', 'posts.edit'], ['posts.edit', 'roles.assign'])).toBe(false);
	});

	it('refuses a role with a permission the giver lacks, even a smaller one', () => {
		expect(canGrant(editor.permissions, ['roles.manage'])).toBe(false);
		expect(canGrant(['roles.assign', 'posts.edit', 'pages.edit'], ['bambuddy.use'])).toBe(false);
	});

	it('refuses without roles.assign or roles.manage', () => {
		expect(canGrant(writer.permissions, [])).toBe(false);
		expect(canGrant(writer.permissions, member.permissions)).toBe(false);
		expect(canGrant(null, [])).toBe(false);
		expect(canGrant(undefined, member.permissions)).toBe(false);
	});
});

describe('isPermission', () => {
	it('knows every permission and nothing else', () => {
		for (const permission of PERMISSIONS) expect(isPermission(permission)).toBe(true);
		expect(isPermission('posts.delete')).toBe(false);
		expect(isPermission(1)).toBe(false);
	});
});
