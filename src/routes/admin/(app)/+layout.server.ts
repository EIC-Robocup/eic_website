import { redirect } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { PAGE_KEYS } from '#lib/content/sections.ts';
import type { AdminCounts } from '#lib/components/admin/nav.ts';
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

/** The admin pages a member may open (route ids). Everything else is for editors. */
const MEMBER_ROUTES = new Set(['/admin/(app)', '/admin/(app)/bambuddy']);

/**
 * Every admin page needs someone signed in who may (set on locals by hooks.server.ts). Members
 * only get the dashboard and Bambuddy; any other admin address sends them to the dashboard.
 * Pages still call requireEditor(locals) (or requireAccount) in their own loads and actions.
 */
export const load: LayoutServerLoad = async ({ locals, url, route, depends }) => {
	if (!locals.account) {
		redirect(303, `/admin/login?next=${encodeURIComponent(url.pathname + url.search)}`);
	}
	if (!locals.editor) {
		// Read route.id only here, so editors' layout data isn't reloaded on every navigation.
		if (!MEMBER_ROUTES.has(route.id ?? '')) redirect(303, '/admin');
		return { account: locals.account, isEditor: false, counts: null, pageCount: 0 };
	}
	depends('admin:counts');

	let counts: AdminCounts | null = null;
	try {
		counts = await loadCounts();
	} catch (err) {
		// The shell still renders; the badges just go missing.
		console.error('Could not load the admin counts', err);
	}

	return { account: locals.editor, isEditor: true, counts, pageCount: PAGE_KEYS.length };
};
