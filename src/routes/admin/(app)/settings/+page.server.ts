import { fail } from '@sveltejs/kit';
import { and, asc, count, desc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import { dev } from '$app/env';
import { DEV_AUTH_EMAIL } from '$app/env/private';
import { readText } from '#lib/components/admin/form-data.ts';
import { actorStillAllowed, lockOwners } from '#lib/server/access.ts';
import { logActivity } from '#lib/server/activity.ts';
import { isBootstrapEmail, listBootstrapEmails, requireEditor, requireOwner } from '#lib/server/auth.ts';
import { db } from '#lib/server/db/index.ts';
import { editors, people, type AccessLevel } from '#lib/server/db/schema.ts';
import { MEDIA_BUCKET } from '#lib/server/storage.ts';
import { authConfigured, getAdminClient, storageConfigured } from '#lib/server/supabase.ts';
import type { Actions, PageServerLoad } from './$types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const displayName = (row: { name: string | null; email: string }) => row.name?.trim() || row.email;

/**
 * One row of "Owners and editors". `from` says where the access comes from: a People entry
 * (edited there), the old editors list (an editor invited before people and accounts were
 * merged, not on the People page yet), or ADMIN_EMAILS only.
 */
type AccountRow = {
	key: string;
	from: 'people' | 'legacy' | 'config';
	/** The People entry, or the old editors row. Null for ADMIN_EMAILS only. */
	id: string | null;
	email: string;
	name: string | null;
	access: AccessLevel;
	alwaysOwner: boolean;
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
	const me = requireEditor(locals);

	let accounts: AccountRow[] = [];
	let members = 0;
	let database = true;
	const bootstrap = listBootstrapEmails();
	const staffAccess = inArray(people.access, ['owner', 'editor']);
	try {
		const [staff, legacy, [memberCount]] = await Promise.all([
			db
				.select({
					id: people.id,
					email: people.email,
					name: people.name,
					access: people.access,
					lastSignInAt: people.lastSignInAt
				})
				.from(people)
				.where(bootstrap.length ? or(staffAccess, inArray(people.email, bootstrap)) : staffAccess)
				.orderBy(desc(sql`${people.access} = 'owner'`), asc(people.name)),
			db
				.select({
					id: editors.id,
					email: editors.email,
					name: editors.name,
					role: editors.role,
					lastSignInAt: editors.lastSignInAt
				})
				.from(editors)
				.orderBy(desc(sql`${editors.role} = 'owner'`), asc(editors.createdAt)),
			db.select({ n: count() }).from(people).where(eq(people.access, 'member'))
		]);
		members = memberCount?.n ?? 0;

		const onPeople = new Set(staff.map((row) => row.email as string));
		accounts = [
			...staff.map((row): AccountRow => {
				const email = row.email as string;
				const alwaysOwner = isBootstrapEmail(email);
				return {
					key: `people:${row.id}`,
					from: 'people',
					id: row.id,
					email,
					name: row.name,
					access: alwaysOwner ? 'owner' : (row.access ?? 'member'),
					alwaysOwner,
					lastSignInAt: row.lastSignInAt
				};
			}),
			...legacy
				.filter((row) => !onPeople.has(row.email))
				.map((row): AccountRow => ({
					key: `legacy:${row.id}`,
					from: 'legacy',
					id: row.id,
					email: row.email,
					name: row.name,
					access: isBootstrapEmail(row.email) ? 'owner' : row.role,
					alwaysOwner: isBootstrapEmail(row.email),
					lastSignInAt: row.lastSignInAt
				}))
		];
		const listed = new Set(accounts.map((row) => row.email));
		for (const email of bootstrap) {
			if (listed.has(email)) continue;
			accounts.push({ key: `config:${email}`, from: 'config', id: null, email, name: null, access: 'owner', alwaysOwner: true, lastSignInAt: null });
		}
		// Owners first, then editors; the order within each stays as loaded.
		accounts.sort((a, b) => Number(b.access === 'owner') - Number(a.access === 'owner'));
	} catch (err) {
		console.error('Could not load who can sign in', err);
		database = false;
	}

	return {
		me: { email: me.email, access: me.access },
		canManage: me.access === 'owner',
		accounts,
		members,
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
	 * Take an editor off the old editors list (one invited before people and accounts were
	 * merged, whose email is not on the People page). Everyone else's access is changed on the
	 * People page.
	 */
	remove: async ({ locals, request }) => {
		const me = requireOwner(locals);
		const form = await request.formData();
		const id = readText(form, 'id', { max: 64 });
		if (!UUID.test(id)) return fail(400, { message: 'That editor could not be found. Reload the page.' });

		const outcome = await db.transaction(async (tx) => {
			// The same locks as the People page, so two owners removing each other can't both win.
			await lockOwners(tx);
			if (!(await actorStillAllowed(tx, me))) return 'changed' as const;
			const [row] = await tx
				.delete(editors)
				.where(and(eq(editors.id, id), ne(editors.email, me.email)))
				.returning({ email: editors.email, name: editors.name });
			return row ?? null;
		});
		if (outcome === 'changed') return fail(409, { message: 'Your access changed. Reload the page and try again.' });
		const target = outcome;
		if (!target) return fail(400, { message: 'That editor is no longer on the list, or it is you. Reload the page.' });

		const label = displayName(target);
		await logActivity(me, { entityType: 'editor', entityId: id, label, action: 'deleted' });
		if (isBootstrapEmail(target.email)) {
			return {
				message: `${label} was removed, but their email is in ADMIN_EMAILS, so they can still sign in as an owner. Remove it there too.`
			};
		}
		return { message: `${label} can no longer sign in.` };
	}
} satisfies Actions;
