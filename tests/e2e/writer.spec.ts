// writer@example.com: a custom Writer role with posts.edit only (setup.sql).
import { action, expect, noBrowserErrors, personForm, personId, personaPage, test } from './fixtures.ts';

const shared = personaPage();

test('custom Writer role sees Dashboard and Posts only', async () => {
	const { page } = shared;
	await page.goto('/admin');
	const nav = await page.locator('nav[aria-label="Admin"] a').allInnerTexts();
	expect(nav.map((t) => t.replace(/\s*\d+$/, '').trim())).toEqual(['Dashboard', 'Posts']);
});

test('writer dashboard shows the Posts number only', async () => {
	const { page } = shared;
	// The stat cards at the top of the dashboard, by their labels.
	const stats = page.locator('#admin-main li > a > [data-slot="card"] > .text-label');
	await expect(stats).toHaveText(['Posts']);
	await expect(page.locator('#inbox-callout')).toHaveCount(0);
});

test('writer opens posts', async () => {
	const res = await shared.page.goto('/admin/posts');
	expect(res?.status()).toBe(200);
});

test('writer gets 403 on projects', async () => {
	const res = await shared.page.goto('/admin/projects');
	expect(res?.status()).toBe(403);
});

test('writer cannot change people (hook 403)', async ({ db }) => {
	const { page } = shared;
	await page.goto('/admin');
	const r = await action(page, '/admin/people?/save', await personForm(db, await personId(db, 'member@example.com'), { roleId: 'none' }));
	expect(r.status).toBe(403);
	expect(r.text).toContain('You don’t have access to this.');
});

test('writer without bambuddy.use gets 403 on Bambuddy', async () => {
	const res = await shared.page.request.get('/admin/bambuddy', { maxRedirects: 0 });
	expect(res.status()).toBe(403);
});

noBrowserErrors(shared);
