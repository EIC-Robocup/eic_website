// Nobody signed in: this server runs without DEV_AUTH_EMAIL.
import { action, expect, noBrowserErrors, personaPage, test } from './fixtures.ts';

const shared = personaPage();

const AUTHORIZE = '/admin/oauth/authorize?authorization_id=abc-123_XYZ';

test('the admin asks a visitor to sign in, keeping the page', async () => {
	const { page } = shared;
	await page.goto('/admin/posts?status=draft');
	const url = new URL(page.url());
	expect(url.pathname).toBe('/admin/login');
	expect(url.searchParams.get('next')).toBe('/admin/posts?status=draft');
});

test('a visitor POST to the admin is 401', async () => {
	const r = await action(shared.page, '/admin/people?/save', { name: 'Hacked' });
	expect(r.status).toBe(401);
	expect(r.text).toContain('Sign in to continue.');
});

test('Bambuddy sign in sends a visitor to sign in, then back to it', async () => {
	const res = await shared.page.request.get(AUTHORIZE, { maxRedirects: 0 });
	expect(res.status()).toBe(303);
	expect(res.headers()['cache-control']).toBe('private, no-store');
	const location = new URL(res.headers()['location'], 'http://localhost');
	expect(location.pathname).toBe('/admin/login');
	expect(location.searchParams.get('next')).toBe(AUTHORIZE);
});

test('only the checked id travels to sign in', async () => {
	const { page } = shared;
	await page.goto(`${AUTHORIZE}&next=//evil.example&x=1`);
	const url = new URL(page.url());
	expect(url.pathname).toBe('/admin/login');
	expect(url.searchParams.get('next')).toBe(AUTHORIZE);
});

test('a bad Bambuddy sign in id is an error page, even signed out', async () => {
	const res = await shared.page.goto('/admin/oauth/authorize?authorization_id=../consent');
	expect(res?.status()).toBe(400);
	await expect(shared.page.locator('main')).toContainText('This sign in link is not valid');
});

noBrowserErrors(shared);
