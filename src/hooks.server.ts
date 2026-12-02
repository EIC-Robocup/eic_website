import { sequence, type Handle, type HandleServerError } from '@sveltejs/kit/hooks';

import { dev } from '$app/env';
import { DEV_AUTH_EMAIL, VERCEL_ENV } from '$app/env/private';
import { allowsRoute } from '#lib/server/admin-routes.js';
import { findAccount } from '#lib/server/auth.js';
import { createRequestClient } from '#lib/server/supabase.js';

/**
 * Sessions this site never makes, refused even with a valid signature: tokens Supabase issued
 * to another app through its OAuth server (they carry `client_id`), and password sign ins (the
 * site has no passwords, so one can only come from calling Supabase directly).
 */
function isForeignSession(claims: { client_id?: unknown; amr?: unknown }): boolean {
	if (claims.client_id) return true;
	const methods = Array.isArray(claims.amr) ? claims.amr : [];
	return methods.some((entry) => (typeof entry === 'string' ? entry : entry?.method) === 'password');
}

/** Attach a per-request Supabase auth client and a cached, verified user lookup. */
const supabase: Handle = async ({ event, resolve }) => {
	event.locals.supabase = createRequestClient(event);
	event.locals.account = null;

	let userPromise: Promise<App.AuthUser | null> | undefined;
	event.locals.getUser = () => {
		userPromise ??= (async () => {
			if (dev && DEV_AUTH_EMAIL) return { id: null, email: DEV_AUTH_EMAIL };
			const client = event.locals.supabase;
			if (!client) return null;
			// getClaims() verifies the session token; never trust getSession() on the server.
			const { data, error } = await client.auth.getClaims();
			if (error || !data?.claims?.sub) return null;
			if (isForeignSession(data.claims)) return null;
			const email = typeof data.claims.email === 'string' ? data.claims.email : null;
			if (!email) return null;
			return { id: data.claims.sub, email };
		})().catch((err) => {
			console.error('Could not verify the session', err);
			return null;
		});
		return userPromise;
	};

	return resolve(event, {
		filterSerializedResponseHeaders: (name) =>
			name === 'content-range' || name === 'x-supabase-api-version'
	});
};

/** Admin routes (by route id) that work without being signed in. */
const PUBLIC_ADMIN_PATHS = new Set(['/admin/login', '/admin/logout']);

/**
 * A refusal as JSON `{ message }`: use:enhance turns that into an error with this message, so
 * the admin toast says "You don’t have access to this." (and offers to sign in for a 401).
 */
function refuse(status: 401 | 403, message: string): Response {
	return new Response(JSON.stringify({ message }), {
		status,
		headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
	});
}

/**
 * Guard the admin panel. Sets `locals.account` (role and permissions) for anyone who may sign
 * in. Requests that change data (anything but GET/HEAD) and admin API routes are refused here
 * unless the account's role opens that route (#lib/server/admin-routes.ts): 401 when nobody is
 * signed in, 403 otherwise. Page loads are sent to sign in by the admin layout, and every load
 * and action checks its permission again.
 */
const admin: Handle = async ({ event, resolve }) => {
	const path = event.url.pathname;
	// Kit matches routes on the decoded path, so /%61dmin/... reaches the admin routes: test
	// the matched route as well as the raw path.
	const routeId: string = event.route.id ?? '';
	const isAdmin = routeId.startsWith('/admin/') || path === '/admin' || path.startsWith('/admin/');
	if (!isAdmin) return resolve(event);

	const user = await event.locals.getUser();
	if (user) {
		try {
			event.locals.account = await findAccount(user.email);
		} catch (err) {
			console.error('Could not look up the account', err);
			event.locals.account = null;
			event.locals.accountLookupFailed = true;
		}
	}

	// The public pages' route ids equal their paths. An unmatched path (a 404) is never public.
	const isPublic = PUBLIC_ADMIN_PATHS.has(routeId);
	const changesData = event.request.method !== 'GET' && event.request.method !== 'HEAD';
	const isApi = routeId.startsWith('/admin/(app)/api/') || path.startsWith('/admin/api/');
	if (!isPublic && (changesData || isApi)) {
		if (!event.locals.account) return refuse(401, 'Sign in to continue.');
		if (!allowsRoute(event.locals.account.permissions, routeId)) return refuse(403, 'You don’t have access to this.');
	}

	const response = await resolve(event);
	response.headers.set('cache-control', 'private, no-store');
	response.headers.set('x-robots-tag', 'noindex, nofollow');
	return response;
};

/**
 * If Supabase falls back to the Site URL (a redirect URL that is not on its allow list),
 * sign in links arrive at "/?token_hash=..." or "/?code=...". Send them to /auth/confirm.
 */
const authFallback: Handle = async ({ event, resolve }) => {
	const { url } = event;
	if (url.pathname === '/' && (url.searchParams.has('token_hash') || url.searchParams.has('code'))) {
		return new Response(null, {
			status: 303,
			headers: { location: `/auth/confirm${url.search}`, 'cache-control': 'no-store' }
		});
	}
	return resolve(event);
};

/** Routes whose responses are the same for every visitor (no (site) load reads the user). */
const SHARED_ROUTES = new Set(['/rss.xml', '/sitemap.xml']);

/**
 * (site) routes that are never shared. /about: its contact form carries a token minted for each
 * render, which must be at least 3 seconds old when the form is sent (bots post at once). A
 * shared copy would hand every visitor a token minted up to 11 minutes earlier.
 */
const UNSHARED_ROUTES = new Set(['/(site)/about']);

/**
 * Let Vercel's CDN keep public pages (and their __data.json) for a minute and serve a stale
 * copy for ten more while it refreshes, so most views run no function and no queries. Editors'
 * changes show on the site within about a minute. Only a response that is safe to share gets
 * this: a GET or HEAD answered 200 on a public route, with no cookie and no cache header of its
 * own, and no load on it threw an error, a 404 as much as a 500 (`locals.uncacheable`, set by
 * handleError below). Kit answers __data.json 200 even when a load threw, with the error
 * inside, and a shared "Post not found" would hide a post published a moment later. The one
 * exception is Kit's `private, no-store` on __data.json, which it sets because a load might
 * read cookies: no (site) load does, and hover preloads fetch these. /about is left out
 * (UNSHARED_ROUTES).
 */
const publicCache: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	const method = event.request.method;
	const routeId: string = event.route.id ?? '';
	if (
		(method === 'GET' || method === 'HEAD') &&
		response.status === 200 &&
		!event.locals.uncacheable &&
		((routeId.startsWith('/(site)') && !UNSHARED_ROUTES.has(routeId)) || SHARED_ROUTES.has(routeId)) &&
		!response.headers.has('set-cookie') &&
		(!response.headers.has('cache-control') ||
			(event.isDataRequest && response.headers.get('cache-control') === 'private, no-store'))
	) {
		response.headers.set('cache-control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=600');
	}
	return response;
};

/** Baseline security headers for every response. */
const securityHeaders: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	response.headers.set('x-content-type-options', 'nosniff');
	response.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
	response.headers.set('x-frame-options', 'SAMEORIGIN');
	response.headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
	// Preview deployments share content with production: keep them out of search engines.
	if (VERCEL_ENV === 'preview') response.headers.set('x-robots-tag', 'noindex, nofollow');
	return response;
};

export const handle = sequence(securityHeaders, publicCache, authFallback, supabase, admin);

/**
 * Marks a request whose load (or endpoint) threw any error, a 404 as much as a 500, so
 * publicCache never shares the answer. This replaces Kit's default handleError, so it logs
 * unknown errors the way Kit does; app and framework errors (404s and the like) are not
 * logged, as before.
 */
export const handleError: HandleServerError = ({ kind, error, event }) => {
	event.locals.uncacheable = true;
	if (kind === 'unknown') console.error(error);
};
