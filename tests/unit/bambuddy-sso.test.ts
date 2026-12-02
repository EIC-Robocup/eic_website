import { describe, expect, it } from 'vitest';
import { BAMBUDDY_CALLBACK_PATH, authorizePath, bambuddyCallback, readAuthorizationId } from '#lib/server/bambuddy-sso.ts';

const ORIGIN = 'https://bambu-farm.eicchula.club';
const CALLBACK = `${ORIGIN}${BAMBUDDY_CALLBACK_PATH}`;

describe('readAuthorizationId', () => {
	it('accepts url-safe tokens up to 128 characters', () => {
		expect(readAuthorizationId('abc-DEF_123')).toBe('abc-DEF_123');
		expect(readAuthorizationId('a')).toBe('a');
		expect(readAuthorizationId('x'.repeat(128))).toBe('x'.repeat(128));
	});

	it('refuses anything else', () => {
		for (const value of [null, undefined, '', 'x'.repeat(129), 'a b', 'a/b', '../consent', 'a?b', 'a#b', 'a%2Fb', 'a.b', 'ä', 'a\u0000']) {
			expect(readAuthorizationId(value)).toBeNull();
		}
	});
});

describe('authorizePath', () => {
	it('is this page with the id, a path that sign in may return to', () => {
		expect(authorizePath('abc')).toBe('/admin/oauth/authorize?authorization_id=abc');
	});
});

describe('bambuddyCallback', () => {
	it('accepts the callback on the farm with the code and state Supabase added', () => {
		const url = `${CALLBACK}?code=abc&state=xyz`;
		expect(bambuddyCallback(url, ORIGIN)).toBe(url);
		expect(bambuddyCallback(CALLBACK, ORIGIN)).toBe(CALLBACK);
	});

	it('normalises what URL treats as the same address', () => {
		expect(bambuddyCallback('https://BAMBU-FARM.eicchula.club:443/api/v1/auth/oidc/callback?code=1', ORIGIN)).toBe(`${CALLBACK}?code=1`);
	});

	it('refuses other hosts, schemes and ports', () => {
		for (const url of [
			'https://evil.example/api/v1/auth/oidc/callback?code=1',
			'https://bambu-farm.eicchula.club.evil.example/api/v1/auth/oidc/callback',
			'https://eicchula.club/api/v1/auth/oidc/callback',
			'http://bambu-farm.eicchula.club/api/v1/auth/oidc/callback',
			'https://bambu-farm.eicchula.club:8443/api/v1/auth/oidc/callback',
			'javascript:alert(1)//bambu-farm.eicchula.club/api/v1/auth/oidc/callback',
			'//bambu-farm.eicchula.club/api/v1/auth/oidc/callback',
			'/api/v1/auth/oidc/callback'
		]) {
			expect(bambuddyCallback(url, ORIGIN)).toBeNull();
		}
	});

	it('refuses other paths on the farm', () => {
		for (const path of ['/', '/login', '/api/v1/auth/oidc/callback/', '/api/v1/auth/oidc/callbackx', '/API/v1/auth/oidc/callback', '/api/v1/auth/oidc/%63allback']) {
			expect(bambuddyCallback(`${ORIGIN}${path}`, ORIGIN)).toBeNull();
		}
	});

	it('refuses credentials and fragments', () => {
		expect(bambuddyCallback('https://user:pass@bambu-farm.eicchula.club/api/v1/auth/oidc/callback', ORIGIN)).toBeNull();
		expect(bambuddyCallback('https://user@bambu-farm.eicchula.club/api/v1/auth/oidc/callback', ORIGIN)).toBeNull();
		expect(bambuddyCallback(`${CALLBACK}?code=1#token=x`, ORIGIN)).toBeNull();
	});

	it('refuses everything when the farm has no valid address', () => {
		expect(bambuddyCallback(CALLBACK, null)).toBeNull();
		expect(bambuddyCallback(CALLBACK, '')).toBeNull();
	});

	it('refuses values that are not URLs', () => {
		for (const value of [undefined, null, 42, {}, '', 'not a url']) {
			expect(bambuddyCallback(value, ORIGIN)).toBeNull();
		}
	});
});
