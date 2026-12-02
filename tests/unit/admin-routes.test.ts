import { describe, expect, it } from 'vitest';
import { UPLOAD_PERMISSIONS } from '#lib/permissions.ts';
import { allowsRoute, routeRule } from '#lib/server/admin-routes.ts';
import { editor, member, owner, writer } from './roles.ts';

describe('routeRule', () => {
	it('opens the dashboard to every role, by its exact route id', () => {
		expect(routeRule('/admin/(app)')).toBe('signed-in');
	});

	it('matches a prefix and the routes below it', () => {
		expect(routeRule('/admin/(app)/posts')).toEqual(['posts.edit']);
		expect(routeRule('/admin/(app)/posts/[id]')).toEqual(['posts.edit']);
		expect(routeRule('/admin/(app)/posts/new')).toEqual(['posts.edit']);
		expect(routeRule('/admin/(app)/pages/[page]')).toEqual(['pages.edit']);
		expect(routeRule('/admin/(app)/media/[id]/usage')).toEqual(['media.manage']);
		expect(routeRule('/admin/(app)/bambuddy')).toEqual(['bambuddy.use']);
		expect(routeRule('/admin/oauth/authorize')).toEqual(['bambuddy.use']);
	});

	it('matches prefixes only at segment boundaries', () => {
		expect(routeRule('/admin/(app)/postsx')).toBeNull();
		expect(routeRule('/admin/(app)/pages-old')).toBeNull();
		expect(routeRule('/admin/(app)/api/uploads')).toBeNull();
	});

	it('knows nothing of unknown routes', () => {
		expect(routeRule('/admin/(app)/unknown')).toBeNull();
		expect(routeRule('/admin/(app)/api')).toBeNull();
		expect(routeRule('/admin/login')).toBeNull();
		expect(routeRule('/admin')).toBeNull();
		expect(routeRule('')).toBeNull();
	});

	it('lets every role reach the not found page', () => {
		expect(routeRule('/admin/(app)/[...rest]')).toBe('signed-in');
	});

	it('opens uploads to any permission with an image field', () => {
		expect(routeRule('/admin/(app)/api/upload')).toEqual(UPLOAD_PERMISSIONS);
		expect(routeRule('/admin/(app)/api/upload/complete')).toEqual(UPLOAD_PERMISSIONS);
		expect(routeRule('/admin/(app)/api/preview')).toEqual(['posts.edit']);
	});
});

describe('allowsRoute', () => {
	it('lets every role use the dashboard', () => {
		expect(allowsRoute([], '/admin/(app)')).toBe(true);
		expect(allowsRoute(member.permissions, '/admin/(app)')).toBe(true);
	});

	it('follows the permissions of the route', () => {
		expect(allowsRoute(member.permissions, '/admin/(app)/bambuddy')).toBe(true);
		expect(allowsRoute(member.permissions, '/admin/(app)/posts')).toBe(false);
		expect(allowsRoute(writer.permissions, '/admin/(app)/posts/[id]')).toBe(true);
		expect(allowsRoute(writer.permissions, '/admin/(app)/projects')).toBe(false);
		expect(allowsRoute(writer.permissions, '/admin/(app)/bambuddy')).toBe(false);
		expect(allowsRoute(member.permissions, '/admin/oauth/authorize')).toBe(true);
		expect(allowsRoute(writer.permissions, '/admin/oauth/authorize')).toBe(false);
		expect(allowsRoute(editor.permissions, '/admin/(app)/settings')).toBe(true);
	});

	it('allows uploads with any one of the upload permissions', () => {
		for (const permission of UPLOAD_PERMISSIONS) {
			expect(allowsRoute([permission], '/admin/(app)/api/upload')).toBe(true);
		}
		expect(allowsRoute(['inbox.manage', 'settings.view'], '/admin/(app)/api/upload')).toBe(false);
		expect(allowsRoute(member.permissions, '/admin/(app)/api/upload/complete')).toBe(false);
	});

	it('refuses unknown routes to everyone, owners too', () => {
		expect(allowsRoute(owner.permissions, '/admin/(app)/unknown')).toBe(false);
		expect(allowsRoute(owner.permissions, '/admin/(app)/postsx')).toBe(false);
	});
});
