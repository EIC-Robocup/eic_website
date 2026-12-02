import { error, redirect } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { dev } from '$app/env';
import { BAMBUDDY_OAUTH_CLIENT_ID } from '$app/env/private';
import { can } from '#lib/permissions.ts';
import { bambuddyOrigin } from '#lib/server/bambuddy.ts';
import { authorizePath, bambuddyCallback, readAuthorizationId } from '#lib/server/bambuddy-sso.ts';
import { db } from '#lib/server/db/index.ts';
import { hit, limitKey } from '#lib/server/rate-limit.ts';
import type { PageServerLoad } from './$types';

/**
 * Single sign on for Bambuddy (docs/setup-bambuddy-sso.md). Supabase's OAuth server sends the
 * browser here (its Authorization Path) with ?authorization_id= whenever Bambuddy asks it to
 * sign someone in. Members are approved without a consent screen and sent straight back to
 * Bambuddy; everyone else gets a page that explains why. Refusals never redirect back to
 * Bambuddy: with its automatic SSO sign in on, it would only send them here again, in a loop.
 *
 * Every /admin response is private, no-store (hooks.server.ts), so no answer is ever cached.
 * Approval is also a plain Supabase Auth call anyone with a session could make without this
 * page, so the custom_access_token_hook migration refuses Bambuddy's tokens for non-members
 * inside Supabase too, by the same rule (public.can_use_bambuddy).
 */

/** What the page explains instead of redirecting. */
type Notice =
	| 'refused'
	| 'no-entry'
	| 'not-set-up'
	| 'expired'
	| 'wrong-client'
	| 'loop'
	| 'unavailable'
	| 'dev-session';

/**
 * Bambuddy's automatic sign in sends a browser here again whenever its own sign in fails after
 * an approval (for example a stale account link in Bambuddy). Past this many approvals for one
 * person in a short time, stop and explain instead of going round again.
 */
const LOOP_LIMIT = { max: 10, windowSeconds: 120 };

/** Whether the person with this email may use Bambuddy, by the rule the token hook uses. */
async function canUseBambuddy(email: string): Promise<boolean> {
	const rows = await db.execute<{ ok: boolean }>(sql`select public.can_use_bambuddy(${email}) as ok`);
	return rows[0]?.ok === true;
}

export const load: PageServerLoad = async ({ url, locals }) => {
	const id = readAuthorizationId(url.searchParams.get('authorization_id'));
	if (!id) error(400, 'This sign in link is not valid. Open Bambuddy again and sign in from there.');

	const user = await locals.getUser();
	const account = locals.account;
	if (!account && !user) {
		// Only the checked id travels: sign in brings the browser back here (safeNext allows /admin).
		redirect(303, `/admin/login?next=${encodeURIComponent(authorizePath(id))}`);
	}

	const origin = bambuddyOrigin();
	const notice = (kind: Notice) => ({
		notice: kind,
		email: user?.email ?? account?.email ?? null,
		hasAccount: Boolean(account),
		bambuddyUrl: origin ? `${origin}/` : null
	});

	/**
	 * Turn the request down at Supabase (best effort; its redirect is never followed). Only works
	 * once getAuthorizationDetails has bound the request to this user, so it is used only after.
	 */
	const deny = async () => {
		if (!locals.supabase || !user?.id) return;
		try {
			const { error: denyError } = await locals.supabase.auth.oauth.denyAuthorization(id, { skipBrowserRedirect: true });
			if (denyError) console.warn('Could not deny the Bambuddy sign in', denyError.code ?? denyError.name);
		} catch (err) {
			console.warn('Could not deny the Bambuddy sign in', err);
		}
	};

	// The account lookup failed (database down): say so, rather than refusing a member.
	if (locals.accountLookupFailed) return notice('unavailable');
	// Checked before getAuthorizationDetails: for someone who approved before, that call itself
	// hands out the code. Nothing is denied at Supabase here: the request isn't bound to this
	// user yet, and the request simply expires.
	if (!account || !can(account.permissions, 'bambuddy.use')) {
		console.warn('Bambuddy sign in refused', account ? `person ${account.personId ?? 'not on People'}` : 'no account');
		return notice('refused');
	}
	// The role may come from ADMIN_EMAILS or the old editors list, which Supabase's token hook
	// can't see: it goes by the People page only. Approving here would only fail there.
	try {
		if (!(await canUseBambuddy(account.email))) {
			console.warn('Bambuddy sign in refused', `person ${account.personId ?? 'not on People'}: no role on the People page that opens Bambuddy`);
			return notice('no-entry');
		}
	} catch (err) {
		console.error('Could not check Bambuddy access', err);
		return notice('unavailable');
	}

	if (!BAMBUDDY_OAUTH_CLIENT_ID || !origin || !locals.supabase) return notice('not-set-up');
	// DEV_AUTH_EMAIL (pnpm dev only) signs in without a Supabase session, which approving needs.
	if (dev && !user?.id) return notice('dev-session');

	if (await hit(await limitKey('bambuddy-sso', account.personId ?? account.email), LOOP_LIMIT)) {
		console.warn('Bambuddy sign in stopped: too many in a row', `person ${account.personId}`);
		return notice('loop');
	}

	const oauth = locals.supabase.auth.oauth;
	const { data: details, error: detailsError } = await oauth.getAuthorizationDetails(id);
	if (detailsError || !details) {
		console.warn('Could not read the Bambuddy sign in request', detailsError?.code ?? detailsError?.name);
		return notice('expired');
	}

	let redirectUrl: string;
	if ('authorization_id' in details) {
		// Bambuddy's client, asking to come back to Bambuddy's callback: checked before approving,
		// so no consent is stored for a request that is then refused.
		if (details.client?.id !== BAMBUDDY_OAUTH_CLIENT_ID || !bambuddyCallback(details.redirect_uri, origin)) {
			console.warn('Sign in refused for an app or address that is not Bambuddy', details.client?.id);
			await deny();
			return notice('wrong-client');
		}
		const { data: approved, error: approveError } = await oauth.approveAuthorization(id, { skipBrowserRedirect: true });
		if (approveError || !approved) {
			console.warn('Could not approve the Bambuddy sign in', approveError?.code ?? approveError?.name);
			return notice('expired');
		}
		redirectUrl = approved.redirect_url;
	} else {
		// Approved before: Supabase already made the code. Only Bambuddy's callback may get it.
		redirectUrl = details.redirect_url;
	}

	const target = bambuddyCallback(redirectUrl, origin);
	if (!target) {
		console.warn('Sign in refused: Supabase returned an address that is not Bambuddy’s callback');
		return notice('wrong-client');
	}
	redirect(303, target, { external: true });
};
