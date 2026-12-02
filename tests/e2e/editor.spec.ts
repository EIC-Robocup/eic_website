// editor@example.com: the Editor role (content, roles.assign, bambuddy.use).
import { action, anyMemberWithoutEmail, expect, noBrowserErrors, personForm, personId, personaPage, test } from './fixtures.ts';

const shared = personaPage();

let target: string;

test('typing an email picks Member', async ({ db }) => {
	const { page } = shared;
	target = await anyMemberWithoutEmail(db);
	await page.goto(`/admin/people?person=${target}`);
	await page.waitForSelector('#person-form');
	await page.locator('#person-form input[name="email"]').fill('newmember@example.com');
	await expect(page.locator('#person-form button[data-slot="select-trigger"]').last()).toContainText('Member');
});

test('editor cannot pick Editor in the menu', async () => {
	const { page } = shared;
	await page.locator('#person-form button[data-slot="select-trigger"]').last().click();
	expect(await page.getByRole('option', { name: 'Editor' }).getAttribute('data-disabled')).not.toBeNull();
	await page.keyboard.press('Escape');
});

test('editor gave Member access', async ({ db }) => {
	await shared.page.locator('button[form="person-form"][type="submit"]').click();
	await expect.poll(async () => (await db`select role_id from people where id = ${target}`)[0].role_id).toBe('member');
});

test('editor cannot give Editor (server)', async ({ db }) => {
	const r = await action(shared.page, '/admin/people?/save', await personForm(db, target, { roleId: 'editor' }));
	expect(r.text).toContain('give the Editor role');
});

test("editor cannot change an owner's email", async ({ db }) => {
	const owner2 = await personId(db, 'owner2@example.com');
	const r = await action(shared.page, '/admin/people?/save', await personForm(db, owner2, { email: 'mine@example.com' }));
	expect(r.text).toContain('Owner role');
});

test('editor cannot remove an owner', async ({ db }) => {
	const r = await action(shared.page, '/admin/people?/delete', { id: await personId(db, 'owner2@example.com') });
	expect(r.text).toContain('remove someone with the Owner role');
});

test('editor cannot lower own role', async ({ db }) => {
	const r = await action(shared.page, '/admin/people?/save', await personForm(db, await personId(db, 'editor@example.com'), { roleId: 'member' }));
	expect(r.text).toContain('own role');
});

test("editor cannot take an old editor's email", async ({ db }) => {
	const other = await anyMemberWithoutEmail(db);
	const r = await action(shared.page, '/admin/people?/save', await personForm(db, other, { email: 'legacy@example.com', roleId: 'member' }));
	expect(r.text).toContain('already has the Editor role');
});

test('duplicate email is refused', async ({ db }) => {
	const other = await anyMemberWithoutEmail(db);
	const r = await action(shared.page, '/admin/people?/save', await personForm(db, other, { email: 'member@example.com', roleId: 'member' }));
	expect(r.text).toContain('already uses this email');
});

test('bad email is refused', async ({ db }) => {
	const other = await anyMemberWithoutEmail(db);
	const r = await action(shared.page, '/admin/people?/save', await personForm(db, other, { email: 'not-an-email', roleId: 'member' }));
	expect(r.text).toContain('full email address');
});

test('owner row is read only for editors', async ({ db }) => {
	const { page } = shared;
	await page.goto(`/admin/people?person=${await personId(db, 'owner2@example.com')}`);
	await page.waitForSelector('#person-form');
	await expect(page.locator('#person-form input[name="email"][type="email"]')).toHaveCount(0);
});

test('no Remove button on owner row for editors', async () => {
	await expect(shared.page.getByRole('button', { name: 'Remove' })).toHaveCount(0);
});

let settings: string;

test('settings lists the old editor', async () => {
	const { page } = shared;
	await page.goto('/admin/settings');
	settings = await page.locator('main, #admin-main').first().innerText();
	expect(settings).toContain('Legacy Editor');
	expect(settings).toContain('Not on People');
});

test('settings lists the ADMIN_EMAILS owner', async () => {
	expect(settings).toContain('owner@example.com');
});

test('settings lists roles with permissions', async () => {
	expect(settings).toContain('Every permission');
	expect(settings).toContain('Use Bambuddy');
	expect(settings).toContain('Writer');
});

noBrowserErrors(shared);
