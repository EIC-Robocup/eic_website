import { redirect } from '@sveltejs/kit';
import { requirePermission } from '#lib/server/auth.ts';
import type { PageServerLoad } from './$types';

/** /admin/pages opens the first page, Home. */
export const load: PageServerLoad = async ({ locals }) => {
	requirePermission(locals, 'pages.edit');
	redirect(307, '/admin/pages/home');
};
