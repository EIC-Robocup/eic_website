import { BAMBUDDY_URL } from '$app/env/private';

const DEFAULT_URL = 'https://bambu-farm.eicchula.club';

/**
 * The print farm's address (Bambuddy, self-hosted behind a Cloudflare tunnel), as an origin:
 * BAMBUDDY_URL, or the club's farm by default. Null when BAMBUDDY_URL is set to something
 * that is not an https:// address, so a typo never sends members somewhere unexpected.
 *
 * Bambuddy can't run under a path such as eicchula.club/admin/bambuddy (its assets, API and
 * WebSocket all live at the root of its host), so /admin/bambuddy forwards here instead.
 */
export function bambuddyOrigin(): string | null {
	const raw = BAMBUDDY_URL ?? DEFAULT_URL;
	try {
		const url = new URL(raw);
		return url.protocol === 'https:' && !url.username && !url.password ? url.origin : null;
	} catch {
		return null;
	}
}
