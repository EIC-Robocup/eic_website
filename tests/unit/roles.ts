/**
 * Roles shaped like the ones the seed migration gives (owner, editor, member), plus a custom
 * Writer.
 */
import { CONTENT_PERMISSIONS, PERMISSIONS, type Permission } from '#lib/permissions.ts';

const role = (id: string, name: string, permissions: readonly Permission[]) => ({ id, name, permissions: [...permissions] });

export const owner = role('owner', 'Owner', PERMISSIONS);
export const editor = role('editor', 'Editor', [...CONTENT_PERMISSIONS, 'roles.assign', 'bambuddy.use']);
export const member = role('member', 'Member', ['bambuddy.use']);
export const writer = role('writer', 'Writer', ['posts.edit']);
