/**
 * What each admin route needs, by route id. hooks.server.ts refuses every request that
 * changes data, and every /admin/api call, unless the account's role has one of the listed
 * permissions. A route that is not listed refuses all of them, so add new admin routes here.
 * Pages and actions still check with requirePermission themselves.
 */
import { UPLOAD_PERMISSIONS, canAny, type Permission } from '#lib/permissions.ts';

/** Permissions that open the route (any one), or 'signed-in' for every role. */
type Rule = readonly Permission[] | 'signed-in';

/** Route id prefixes; a prefix also covers the routes below it. */
const RULES: readonly [route: string, rule: Rule][] = [
	['/admin/(app)/[...rest]', 'signed-in'],
	['/admin/(app)/bambuddy', ['bambuddy.use']],
	// Bambuddy single sign on: a page without actions, whose load checks bambuddy.use itself.
	['/admin/oauth/authorize', ['bambuddy.use']],
	['/admin/(app)/pages', ['pages.edit']],
	['/admin/(app)/projects', ['projects.edit']],
	['/admin/(app)/posts', ['posts.edit']],
	['/admin/(app)/people', ['people.edit']],
	['/admin/(app)/lists', ['lists.edit']],
	['/admin/(app)/media', ['media.manage']],
	['/admin/(app)/inbox', ['inbox.manage']],
	['/admin/(app)/settings', ['settings.view']],
	['/admin/(app)/api/upload', UPLOAD_PERMISSIONS],
	['/admin/(app)/api/preview', ['posts.edit']]
];

/** The rule for a route id: the dashboard is open to every role; unknown routes get null. */
export function routeRule(routeId: string): Rule | null {
	if (routeId === '/admin/(app)') return 'signed-in';
	let best: [string, Rule] | null = null;
	for (const [route, rule] of RULES) {
		if ((routeId === route || routeId.startsWith(`${route}/`)) && (!best || route.length > best[0].length)) {
			best = [route, rule];
		}
	}
	return best ? best[1] : null;
}

/** Whether an account with `permissions` may use the route. */
export function allowsRoute(permissions: readonly string[], routeId: string): boolean {
	const rule = routeRule(routeId);
	if (!rule) return false;
	return rule === 'signed-in' || canAny(permissions, rule);
}
