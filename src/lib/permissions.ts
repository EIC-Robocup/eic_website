/**
 * Role based access: the permissions code can check. Which role has which lives in the
 * database (roles, role_permissions); people.role_id gives a person a role. Check with
 * hasPermission / requirePermission (#lib/server/auth.ts) on the server and `can` here in
 * components. Client safe.
 *
 * Adding a permission: add it here (with a label), check it in code, and give it to roles in
 * a migration. Roles with all_permissions (the owner role) get new permissions automatically.
 */
export const PERMISSIONS = [
	'pages.edit',
	'projects.edit',
	'posts.edit',
	'people.edit',
	'lists.edit',
	'media.manage',
	'inbox.manage',
	'settings.view',
	'roles.assign',
	'roles.manage',
	'bambuddy.use'
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const PERMISSION_LABELS = {
	'pages.edit': 'Edit pages',
	'projects.edit': 'Edit projects',
	'posts.edit': 'Write posts',
	'people.edit': 'Edit people',
	'lists.edit': 'Edit achievements and lists',
	'media.manage': 'Manage media',
	'inbox.manage': 'Read the inbox',
	'settings.view': 'See settings',
	'roles.assign': 'Give smaller roles',
	'roles.manage': 'Give any role',
	'bambuddy.use': 'Use Bambuddy'
} as const satisfies Record<Permission, string>;

/** Changing what visitors see, or reading what they send: what makes someone an editor. */
export const CONTENT_PERMISSIONS = [
	'pages.edit',
	'projects.edit',
	'posts.edit',
	'people.edit',
	'lists.edit',
	'media.manage',
	'inbox.manage',
	'settings.view'
] as const satisfies readonly Permission[];

/** Everything with an image field, which uploads through /admin/api/upload. */
export const UPLOAD_PERMISSIONS = [
	'pages.edit',
	'projects.edit',
	'posts.edit',
	'people.edit',
	'lists.edit',
	'media.manage'
] as const satisfies readonly Permission[];

export function isPermission(value: unknown): value is Permission {
	return typeof value === 'string' && (PERMISSIONS as readonly string[]).includes(value);
}

type Held = readonly string[] | null | undefined;

/** Whether `held` (an account's or a role's permissions) includes `permission`. */
export function can(held: Held, permission: Permission): boolean {
	return !!held && held.includes(permission);
}

/** Whether `held` includes at least one of `permissions`. */
export function canAny(held: Held, permissions: readonly Permission[]): boolean {
	return !!held && permissions.some((p) => held.includes(p));
}

/** Whether `held` includes every permission in `role`. */
export function covers(held: Held, role: readonly string[]): boolean {
	return !!held && role.every((p) => held.includes(p));
}

/**
 * Whether someone holding `held` may give a role with `role` permissions to a person, or
 * take it away. `roles.manage` may give any role. `roles.assign` may give only roles with
 * fewer permissions than their own, all of which they hold, so nobody can make someone
 * their equal or more: an editor can give Member, but not Editor or Owner.
 */
export function canGrant(held: Held, role: readonly string[]): boolean {
	if (can(held, 'roles.manage')) return true;
	if (!can(held, 'roles.assign') || !held) return false;
	return covers(held, role) && role.length < held.length;
}
