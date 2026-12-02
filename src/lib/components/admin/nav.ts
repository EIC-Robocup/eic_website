/** The admin sidebar's links, in the groups of the AdminNav design. */
import { can, type Permission } from '#lib/permissions.ts';

/**
 * Counts the admin layout loads for the sidebar badges (null when the database is unreachable).
 * Each badge counts every row of the list its link opens, drafts and hidden rows too, and
 * matches the big number on the dashboard (DashboardCounts in #lib/server/queries/admin.ts).
 */
export type AdminCounts = {
	/** Every project, published or not. */
	projects: number;
	/** Every post: drafts, scheduled and live. */
	posts: number;
	/** Everyone in /admin/people: members, advisors and alumni, hidden ones too. */
	people: number;
	achievements: number;
	/** Inbox messages not read and not archived. */
	unread: number;
};

export type AdminNavKey =
	| 'dashboard'
	| 'pages'
	| 'projects'
	| 'posts'
	| 'people'
	| 'achievements'
	| 'media'
	| 'inbox'
	| 'settings'
	| 'bambuddy';

export type AdminNavLink = {
	key: AdminNavKey;
	label: string;
	href: string;
	/** The permission that shows the link (#lib/permissions.ts). None: every role sees it. */
	permission?: Permission;
	/** Which count to show as a badge. `pages` is the number of editable pages. */
	count?: keyof AdminCounts | 'pages';
	/**
	 * Load the link as a full page instead of a client side navigation: /admin/bambuddy
	 * redirects to another site, which only a real page load follows cleanly.
	 */
	reload?: boolean;
};

export type AdminNavGroup = { label: string; links: AdminNavLink[] };

export const ADMIN_NAV: AdminNavGroup[] = [
	{
		label: 'Site',
		links: [
			{ key: 'dashboard', label: 'Dashboard', href: '/admin' },
			{ key: 'pages', label: 'Pages', href: '/admin/pages', permission: 'pages.edit', count: 'pages' }
		]
	},
	{
		label: 'Content',
		links: [
			{ key: 'projects', label: 'Projects', href: '/admin/projects', permission: 'projects.edit', count: 'projects' },
			{ key: 'posts', label: 'Posts', href: '/admin/posts', permission: 'posts.edit', count: 'posts' },
			{ key: 'people', label: 'People', href: '/admin/people', permission: 'people.edit', count: 'people' },
			{ key: 'achievements', label: 'Achievements', href: '/admin/lists', permission: 'lists.edit', count: 'achievements' }
		]
	},
	{
		label: 'Library',
		links: [
			{ key: 'media', label: 'Media', href: '/admin/media', permission: 'media.manage' },
			{ key: 'inbox', label: 'Inbox', href: '/admin/inbox', permission: 'inbox.manage', count: 'unread' },
			{ key: 'settings', label: 'Settings', href: '/admin/settings', permission: 'settings.view' }
		]
	},
	{
		label: 'Tools',
		links: [{ key: 'bambuddy', label: 'Bambuddy', href: '/admin/bambuddy', permission: 'bambuddy.use', reload: true }]
	}
];

/** The sidebar for someone holding `permissions`: only the links their role opens. */
export function navFor(permissions: readonly string[]): AdminNavGroup[] {
	return ADMIN_NAV.map((group) => ({
		...group,
		links: group.links.filter((link) => !link.permission || can(permissions, link.permission))
	})).filter((group) => group.links.length > 0);
}

/** Whether `href` is the current section: the dashboard only on /admin itself, others on any sub page. */
export function isActiveAdminPath(pathname: string, href: string): boolean {
	const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
	if (href === '/admin') return path === '/admin';
	return path === href || path.startsWith(`${href}/`);
}
