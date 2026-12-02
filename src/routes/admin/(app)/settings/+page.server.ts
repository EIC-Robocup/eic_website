import { fail } from '@sveltejs/kit';
import { and, asc, eq, isNotNull, ne, or, inArray } from 'drizzle-orm';
import { dev } from '$app/env';
import { DEV_AUTH_EMAIL } from '$app/env/private';
import { readText } from '#lib/components/admin/form-data.ts';
import { canGrant } from '#lib/permissions.ts';
import { actorStillAllowed, lockAccounts } from '#lib/server/access.ts';
import { logActivity } from '#lib/server/activity.ts';
import {
	isBootstrapEmail,
	listBootstrapEmails,
	listRoles,
	ownerRole,
	requirePermission,
	type RoleInfo
} from '#lib/server/auth.ts';
import { db } from '#lib/server/db/index.ts';
import { editors, people } from '#lib/server/db/schema.ts';
import { MEDIA_BUCKET } from '#lib/server/storage.ts';
import { authConfigured, getAdminClient, storageConfigured } from '#lib/server/supabase.ts';
import type { Actions, PageServerLoad } from './$types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const displayName = (row: { name: string | null; email: string }) => row.name?.trim() || row.email;

/**
 * One row of "Who can sign in". `from` says where the role comes from: a People entry (edited
 * there), the old editors list (an editor invited before accounts moved to the People page),
 * or ADMIN_EMAILS only.
 */
type AccountRow = {
	key: string;
	from: 'people' | 'legacy' | 'config';
	/** The People entry, or the old editors row. Null for ADMIN_EMAILS only. */
	id: string | null;
	email: string;
	name: string | null;
	roleId: string;
	roleName: string;
	alwaysOwner: boolean;
	/** Whether the viewer could change or remove this sign in. */
	manageable: boolean;
	lastSignInAt: Date | null;
};

type StorageCheck = { ok: boolean; message: string };

/** Ask Supabase Storage for the media bucket (4 s at most). Never rejects. */
async function checkStorage(): Promise<StorageCheck> {
	const client = getAdminClient();
	if (!client) return { ok: false, message: 'Not set up' };
	try {
		const result = await Promise.race([
			client.storage.getBucket(MEDIA_BUCKET),
			new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000))
		]);
		if (result.error) {
			return { ok: false, message: `The "${MEDIA_BUCKET}" bucket could not be read: ${result.error.message}` };
		}
		return { ok: true, message: `The "${MEDIA_BUCKET}" bucket is ready.` };
	} catch (err) {
		return {
			ok: false,
			message: err instanceof Error && err.message === 'timeout' ? 'Supabase Storage did not answer in time.' : 'Supabase Storage could not be reached.'
		};
	}
}

export const load: PageServerLoad = async ({ locals }) => {
	const me = requirePermission(locals, 'settings.view');

	let roles: RoleInfo[] = [];
	let accounts: AccountRow[] = [];
	let database = true;
	try {
		const bootstrap = listBootstrapEmails();
		const [roleRows, signIns, legacy] = await Promise.all([
			listRoles(),
			db
				.select({ id: people.id, email: people.email, name: people.name, roleId: people.roleId, lastSignInAt: people.lastSignInAt })
				.from(people)
				.where(
					and(isNotNull(people.email), bootstrap.length ? or(isNotNull(people.roleId), inArray(people.email, bootstrap)) : isNotNull(people.roleId))
				)
				.orderBy(asc(people.name)),
			db
				.select({ id: editors.id, email: editors.email, name: editors.name, role: editors.role, lastSignInAt: editors.lastSignInAt })
				.from(editors)
				.orderBy(asc(editors.createdAt))
		]);
		roles = roleRows;
		const owner = ownerRole(roles);
		const roleOf = (id: string | null) => roles.find((r) => r.id === id);
		const row = (from: AccountRow['from'], id: string | null, email: string, name: string | null, roleId: string | null, lastSignInAt: Date | null): AccountRow | null => {
			const alwaysOwner = isBootstrapEmail(email);
			const role = alwaysOwner ? owner : roleOf(roleId);
			if (!role) return null;
			return {
				key: `${from}:${id ?? email}`,
				from,
				id,
				email,
				name,
				roleId: role.id,
				roleName: role.name,
				alwaysOwner,
				manageable: email !== me.email && canGrant(me.permissions, role.permissions),
				lastSignInAt
			};
		};
		const onPeople = new Set(signIns.map((p) => p.email as string));
		accounts = [
			...signIns.map((p) => row('people', p.id, p.email as string, p.name, p.roleId, p.lastSignInAt)),
			...legacy.filter((e) => !onPeople.has(e.email)).map((e) => row('legacy', e.id, e.email, e.name, e.role, e.lastSignInAt))
		].filter((a): a is AccountRow => a !== null);
		const listed = new Set(accounts.map((a) => a.email));
		for (const email of bootstrap) {
			if (!listed.has(email)) accounts.push(row('config', null, email, null, null, null) as AccountRow);
		}
		// In role order (roles are sorted), then by name.
		const rank = new Map(roles.map((r, i) => [r.id, i]));
		accounts.sort((a, b) => (rank.get(a.roleId) ?? 99) - (rank.get(b.roleId) ?? 99) || displayName(a).localeCompare(displayName(b)));
	} catch (err) {
		console.error('Could not load who can sign in', err);
		database = false;
	}

	return {
		me: { email: me.email },
		roles: roles.map((r) => ({
			id: r.id,
			name: r.name,
			description: r.description,
			allPermissions: r.allPermissions,
			permissions: r.permissions,
			// The link opens the People page, so count only People entries (not ADMIN_EMAILS-only or old editors).
			people: accounts.filter((a) => a.roleId === r.id && a.from === 'people').length
		})),
		accounts,
		status: {
			database,
			auth: authConfigured,
			storage: storageConfigured,
			devSignIn: dev && DEV_AUTH_EMAIL ? DEV_AUTH_EMAIL : null
		},
		// Streamed: the page renders first, the bucket check fills in.
		storageCheck: storageConfigured ? checkStorage() : null,
		now: new Date()
	};
};

export const actions = {
	/**
	 * Take an editor off the old editors list (one invited before accounts moved to the People
	 * page, whose email is not on the People page). Everyone else's role is changed on the
	 * People page.
	 */
	remove: async ({ locals, request }) => {
		const me = requirePermission(locals, 'settings.view');
		const form = await request.formData();
		const id = readText(form, 'id', { max: 64 });
		if (!UUID.test(id)) return fail(400, { message: 'That editor could not be found. Reload the page.' });

		const outcome = await db.transaction(async (tx) => {
			// The same locks as the People page, so two people removing each other can't both win.
			await lockAccounts(tx);
			if (!(await actorStillAllowed(tx, me))) return 'changed' as const;
			const [target] = await tx.select().from(editors).where(eq(editors.id, id));
			if (!target || target.email === me.email) return null;
			const role = (await listRoles(tx)).find((r) => r.id === target.role);
			if (role && !canGrant(me.permissions, role.permissions)) return { refused: role.name } as const;
			const [row] = await tx
				.delete(editors)
				.where(and(eq(editors.id, id), ne(editors.email, me.email)))
				.returning({ email: editors.email, name: editors.name });
			return row ?? null;
		});
		if (outcome === 'changed') return fail(409, { message: 'Your access changed. Reload the page and try again.' });
		if (outcome && 'refused' in outcome) return fail(403, { message: `You can’t remove someone with the ${outcome.refused} role.` });
		const target = outcome;
		if (!target) return fail(400, { message: 'That editor is no longer on the list, or it is you. Reload the page.' });

		const label = displayName(target);
		await logActivity(me, { entityType: 'editor', entityId: id, label, action: 'deleted' });
		if (isBootstrapEmail(target.email)) {
			return {
				message: `${label} was removed, but their email is in ADMIN_EMAILS, so they can still sign in with every permission. Remove it there too.`
			};
		}
		return { message: `${label} can no longer sign in.` };
	}
} satisfies Actions;
