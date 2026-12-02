import { redirect } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { PAGE_KEYS } from '#lib/content/sections.ts';
import type { AdminCounts } from '#lib/components/admin/nav.ts';
import { CONTENT_PERMISSIONS, can, canAny, type Permission } from '#lib/permissions.ts';
import { db } from '#lib/server/db/index.ts';
import { achievements, messages, people, posts, projects } from '#lib/server/db/schema.ts';
import type { LayoutServerLoad } from './$types';

/**
 * The sidebar badges, in one round trip. Each counts every row of the list its link opens
 * (drafts, unpublished and hidden rows too), the same as the dashboard's big numbers.
 */
async function loadCounts(): Promise<AdminCounts> {
	const rows = await db.execute<Record<keyof AdminCounts, number | string | null>>(sql`
		select
			(select count(*) from ${projects})::int as projects,
			(select count(*) from ${posts})::int as posts,
			(select count(*) from ${people})::int as people,
			(select count(*) from ${achievements})::int as achievements,
			(select count(*) from ${messages} where ${messages.readAt} is null and not ${messages.archived})::int as unread
	`);
	const row = rows[0];
	const n = (value: number | string | null | undefined) => Number(value ?? 0) || 0;
	return {
		projects: n(row?.projects),
		posts: n(row?.posts),
		people: n(row?.people),
		achievements: n(row?.achievements),
		unread: n(row?.unread)
	};
}

/** Which permission each sidebar badge needs: nobody gets numbers for lists they can't open. */
const COUNT_PERMISSIONS = {
	projects: 'projects.edit',
	posts: 'posts.edit',
	people: 'people.edit',
	achievements: 'lists.edit',
	unread: 'inbox.manage'
} as const satisfies Record<keyof AdminCounts, Permission>;

/**
 * Every admin page needs someone signed in with a role (set on locals by hooks.server.ts). The
 * sidebar shows only what their role opens; pages still check their own permission with
 * requirePermission (a page they can't open answers 403 inside the admin shell).
 */
export const load: LayoutServerLoad = async ({ locals, url, depends }) => {
	if (!locals.account) {
		redirect(303, `/admin/login?next=${encodeURIComponent(url.pathname + url.search)}`);
	}
	const account = locals.account;
	const permissions = account.permissions;

	let counts: Partial<AdminCounts> | null = null;
	if (canAny(permissions, CONTENT_PERMISSIONS)) {
		depends('admin:counts');
		try {
			const all = await loadCounts();
			counts = Object.fromEntries(
				(Object.keys(COUNT_PERMISSIONS) as (keyof AdminCounts)[])
					.filter((key) => can(permissions, COUNT_PERMISSIONS[key]))
					.map((key) => [key, all[key]])
			);
		} catch (err) {
			// The shell still renders; the badges just go missing.
			console.error('Could not load the admin counts', err);
		}
	}

	return { account, counts, pageCount: can(permissions, 'pages.edit') ? PAGE_KEYS.length : 0 };
};
