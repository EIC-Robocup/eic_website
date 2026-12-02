// See https://svelte.dev/docs/kit/types#app.d.ts
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SessionAccount, SessionEditor } from '#lib/server/auth.js';

declare global {
	namespace App {
		/** A user whose session token was verified by Supabase. */
		interface AuthUser {
			/** Supabase auth user id (null for the local DEV_AUTH_EMAIL bypass). */
			id: string | null;
			email: string;
		}

		interface Locals {
			/** Per-request Supabase client for auth, or null when Supabase is not configured. */
			supabase: SupabaseClient | null;
			/** The verified signed-in user, cached for the request. */
			getUser(): Promise<AuthUser | null>;
			/** On /admin routes: whoever is signed in and may (member, editor or owner), otherwise null. */
			account: SessionAccount | null;
			/** On /admin routes: the account when it may change the site (editor or owner), otherwise null. */
			editor: SessionEditor | null;
			/** Set by handleError when a load threw (a 404 or a 5xx), so the CDN never shares the answer. */
			uncacheable?: boolean;
		}

		// interface Error {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
