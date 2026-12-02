/**
 * Pure helpers for single sign on to Bambuddy through Supabase's OAuth server
 * (/admin/oauth/authorize, docs/setup-bambuddy-sso.md). No environment or database here, so
 * the unit tests can import them.
 */

/** Where Bambuddy takes the code back: its OIDC callback, always at the root of its host. */
export const BAMBUDDY_CALLBACK_PATH = '/api/v1/auth/oidc/callback';

/** The authorization page, as set in Supabase (Authentication > OAuth Server). */
export const AUTHORIZE_PATH = '/admin/oauth/authorize';

/** Supabase's authorization ids are url-safe tokens; anything else never reaches its API. */
const AUTHORIZATION_ID = /^[A-Za-z0-9_-]{1,128}$/;

/**
 * The `authorization_id` Supabase sent, or null when it is missing or not a url-safe token of
 * at most 128 characters. It goes into the path of a Supabase Auth request, so nothing else may.
 */
export function readAuthorizationId(value: string | null | undefined): string | null {
	return typeof value === 'string' && AUTHORIZATION_ID.test(value) ? value : null;
}

/** This page with a checked id: where sign in sends the browser back to. */
export function authorizePath(authorizationId: string): string {
	return `${AUTHORIZE_PATH}?authorization_id=${authorizationId}`;
}

/**
 * The address to send the browser to after Supabase approved a sign in, or null when it is not
 * Bambuddy's callback: an https:// URL on `origin` (bambuddyOrigin()), with exactly the path
 * /api/v1/auth/oidc/callback, and no user name, password or fragment. The query (the code and
 * state) is kept as Supabase made it.
 */
export function bambuddyCallback(redirectUrl: unknown, origin: string | null): string | null {
	if (!origin || typeof redirectUrl !== 'string') return null;
	let url: URL;
	try {
		url = new URL(redirectUrl);
	} catch {
		return null;
	}
	if (url.protocol !== 'https:' || url.origin !== origin) return null;
	if (url.username || url.password || url.hash) return null;
	if (url.pathname !== BAMBUDDY_CALLBACK_PATH) return null;
	return url.href;
}
