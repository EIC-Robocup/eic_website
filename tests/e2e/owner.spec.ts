// owner@example.com: in ADMIN_EMAILS, so an owner (every permission) with no People entry yet.
// Changes only its own rows from setup.sql (legacy3, owner3, owner4) and the ones it adds.
import { action, anyMemberWithoutEmail, expect, noBrowserErrors, personForm, personId, personaPage, test } from './fixtures.ts';

const shared = personaPage();

const AUTHORIZE = '/admin/oauth/authorize?authorization_id=abc-123_XYZ';

test('ADMIN_EMAILS owner with no People entry is asked to add one for Bambuddy', async () => {
	const { page } = shared;
	await page.goto(AUTHORIZE);
	await expect(page.locator('h1')).toHaveText('Add yourself to the People page');
	await expect(page.locator('main')).toContainText('owner@example.com isn’t on it');
});

test('owner gets full dashboard', async () => {
	const { page } = shared;
	await page.goto('/admin');
	await expect(page.locator('text=Recent edits').first()).toBeVisible();
});

test('owner nav has Bambuddy', async () => {
	const nav = await shared.page.locator('nav[aria-label="Admin"] a').allInnerTexts();
	expect(nav.some((t) => t.includes('Bambuddy'))).toBe(true);
});

let target: string;

test('moving an old editor as Member is refused', async ({ db }) => {
	target = await anyMemberWithoutEmail(db);
	const r = await action(shared.page, '/admin/people?/save', await personForm(db, target, { email: 'legacy3@example.com', roleId: 'member' }));
	expect(r.text).toContain('old editors list as Editor');
	const [left] = await db`select count(*)::int as n from editors where email = 'legacy3@example.com'`;
	expect(left.n).toBe(1);
});

test("typing an old editor's email suggests Editor", async () => {
	const { page } = shared;
	await page.goto(`/admin/people?person=${target}`);
	await page.waitForSelector('#person-form');
	await page.locator('#person-form input[name="email"]').fill('legacy3@example.com');
	await expect(page.locator('#person-form button[data-slot="select-trigger"]').last()).toContainText('Editor');
});

test('owner moves the old editor onto a person', async ({ db }) => {
	await shared.page.locator('button[form="person-form"][type="submit"]').click();
	await expect.poll(async () => (await db`select count(*)::int as n from editors where email = 'legacy3@example.com'`)[0].n).toBe(0);
	const [row] = await db`select role_id from people where id = ${target}`;
	expect(row.role_id).toBe('editor');
});

test('the move keeps their sign in history', async ({ db }) => {
	const [row] = await db`select user_id is not null and last_sign_in_at is not null as kept from people where id = ${target}`;
	expect(row.kept).toBe(true);
});

test("clearing and retyping an editor's email keeps Editor", async ({ db }) => {
	const { page } = shared;
	await page.goto(`/admin/people?person=${await personId(db, 'editor@example.com')}`);
	await page.waitForSelector('#person-form');
	const email = page.locator('#person-form input[name="email"]');
	await email.fill('');
	await email.fill('editor@example.com');
	await expect(page.locator('#person-form button[data-slot="select-trigger"]').last()).toContainText('Editor');
	await page.keyboard.press('Escape');
});

test('two owner changes at once both succeed (no deadlock)', async ({ db }) => {
	const [c1, c2] = await Promise.all([
		action(shared.page, '/admin/people?/save', await personForm(db, await personId(db, 'owner3@example.com'), { roleId: 'editor' })),
		action(shared.page, '/admin/people?/save', await personForm(db, await personId(db, 'owner4@example.com'), { roleId: 'editor' }))
	]);
	expect([c1.status, c2.status]).toEqual([200, 200]);
	await db`update people set role_id = 'owner' where email = 'owner3@example.com'`;
});

let own: string;

test('owner cannot add own email with another role', async ({ db }) => {
	own = await anyMemberWithoutEmail(db);
	const r = await action(shared.page, '/admin/people?/save', await personForm(db, own, { email: 'owner@example.com', roleId: 'member' }));
	expect(r.text).toContain('own role');
});

test('owner adds own email as Owner', async ({ db }) => {
	const r = await action(shared.page, '/admin/people?/save', await personForm(db, own, { email: 'owner@example.com', roleId: 'owner' }));
	expect(r.status).toBe(200);
	const [row] = await db`select role_id from people where id = ${own}`;
	expect(row.role_id).toBe('owner');
});

test('with an Owner entry, the owner gets past the Bambuddy check', async () => {
	const { page } = shared;
	await page.goto(AUTHORIZE);
	await expect(page.locator('h1')).toHaveText('Bambuddy sign in is not set up');
});

test('owner demotes another owner', async ({ db }) => {
	await action(shared.page, '/admin/people?/save', await personForm(db, await personId(db, 'owner3@example.com'), { roleId: 'editor' }));
	const [row] = await db`select role_id from people where email = 'owner3@example.com'`;
	expect(row.role_id).toBe('editor');
});

test('owner removes an old editor', async ({ db }) => {
	const [{ id }] = await db`insert into editors (email, name, role) values ('old2@example.com', 'Old Two', 'editor') returning id`;
	await shared.page.goto('/admin/settings');
	await action(shared.page, '/admin/settings?/remove', { id });
	const [left] = await db`select count(*)::int as n from editors where email = 'old2@example.com'`;
	expect(left.n).toBe(0);
});

noBrowserErrors(shared);
