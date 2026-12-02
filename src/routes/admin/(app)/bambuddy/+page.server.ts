import { redirect } from '@sveltejs/kit';
import { requireAccount } from '#lib/server/auth.ts';
import { bambuddyOrigin } from '#lib/server/bambuddy.ts';
import type { PageServerLoad } from './$types';

/**
 * The club's entrance to the print farm: anyone who may sign in (members, editors, owners) is
 * sent on to Bambuddy. Signed out visitors are sent to sign in first by the admin layout, and
 * come back here afterwards. Only the configured origin is ever the target; nothing from the
 * request is forwarded.
 */
export const load: PageServerLoad = ({ locals }) => {
	requireAccount(locals);
	const origin = bambuddyOrigin();
	if (origin) redirect(303, `${origin}/`, { external: true });
	return {};
};
