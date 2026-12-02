// nobody@example.com: signed in (DEV_AUTH_EMAIL), but with no role and not in ADMIN_EMAILS.
import { expect, noBrowserErrors, personaPage, test } from './fixtures.ts';

const shared = personaPage();

test('no access goes to login with next', async () => {
	const { page } = shared;
	await page.goto('/admin/people?group=ai');
	const url = new URL(page.url());
	expect(url.pathname).toBe('/admin/login');
	expect(url.searchParams.get('next')).toBe('/admin/people?group=ai');
});

test('/admin/bambuddy asks to sign in first', async () => {
	const res = await shared.page.request.get('/admin/bambuddy', { maxRedirects: 0 });
	expect(res.status()).toBe(303);
	expect(res.headers()['location']).toMatch(/^\/admin\/login\?next=%2Fadmin%2Fbambuddy/);
});

test('signed in with no access, Bambuddy sign in is refused on a page', async () => {
	const { page } = shared;
	const res = await page.goto('/admin/oauth/authorize?authorization_id=abc-123_XYZ');
	expect(res?.status()).toBe(200);
	expect(new URL(page.url()).pathname).toBe('/admin/oauth/authorize');
	await expect(page.locator('h1')).toHaveText('Bambuddy is for EIC members');
	await expect(page.locator('main')).toContainText('nobody@example.com has no access to EIC Chula');
	await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
});

noBrowserErrors(shared);
