// member@example.com: the Member role (bambuddy.use only).
import { action, expect, noBrowserErrors, personForm, personId, personaPage, test } from './fixtures.ts';

const shared = personaPage();

test('member lands on member dashboard', async () => {
	const { page } = shared;
	await page.goto('/admin');
	await expect(page.locator('text=Open Bambuddy')).toHaveCount(1);
});

test('member sees greeting', async () => {
	await expect(shared.page.locator('h1')).toHaveText(/^Hi, /);
});

test('member nav is Dashboard + Bambuddy', async () => {
	const nav = await shared.page.locator('nav[aria-label="Admin"] a').allInnerTexts();
	expect(nav.map((t) => t.trim())).toEqual(['Dashboard', 'Bambuddy']);
});

test('no inbox count leaks to member', async () => {
	expect(await shared.page.content()).not.toContain('unread');
});

for (const path of ['/admin/posts', '/admin/settings', '/admin/people']) {
	test(`member ${path} answers 403`, async () => {
		const { page } = shared;
		const res = await page.goto(path);
		expect(res?.status()).toBe(403);
		expect(await page.content()).toContain('No access');
	});
}

test('/admin/bambuddy forwards to the farm', async () => {
	const res = await shared.page.request.get('/admin/bambuddy', { maxRedirects: 0 });
	expect(res.status()).toBe(303);
	expect(res.headers()['location']).toBe('https://bambu-farm.eicchula.club/');
});

test('Bambuddy sign in with a bad request id is an error page', async () => {
	const { page } = shared;
	for (const query of ['', '?authorization_id=', '?authorization_id=not%20valid', `?authorization_id=${'x'.repeat(129)}`]) {
		const res = await page.goto(`/admin/oauth/authorize${query}`);
		expect(res?.status()).toBe(400);
		await expect(page.locator('main')).toContainText('This sign in link is not valid');
	}
});

test('Bambuddy sign in says so when it is not set up, and is never cached', async () => {
	const { page } = shared;
	const res = await page.goto('/admin/oauth/authorize?authorization_id=abc-123_XYZ');
	expect(res?.status()).toBe(200);
	expect(res?.headers()['cache-control']).toBe('private, no-store');
	expect(new URL(page.url()).pathname).toBe('/admin/oauth/authorize');
	await expect(page.locator('h1')).toHaveText('Bambuddy sign in is not set up');
});

test('member POST to people save is 403 with a JSON message', async ({ db }) => {
	const r = await action(shared.page, '/admin/people?/save', await personForm(db, await personId(db, 'member@example.com'), { name: 'Hacked' }));
	expect(r.status).toBe(403);
	expect(r.text).toContain('"message":"You don’t have access to this."');
});

test('member admin API is 403', async () => {
	const origin = test.info().project.use.baseURL as string;
	const res = await shared.page.request.post('/admin/api/upload', { headers: { origin } });
	expect(res.status()).toBe(403);
});

test('signed-in member skips login page', async () => {
	const { page } = shared;
	await page.goto('/admin/login');
	expect(new URL(page.url()).pathname).toBe('/admin');
});

test('public people data has no emails', async () => {
	const data = await shared.page.request.get('/people/__data.json');
	expect(data.ok()).toBe(true);
	expect(await data.text()).not.toContain('@example.com');
});

noBrowserErrors(shared);
