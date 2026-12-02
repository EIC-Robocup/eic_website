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

noBrowserErrors(shared);
