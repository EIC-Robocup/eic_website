// legacy2@example.com: an editor on the old editors list, not on the People page yet.
import { action, anyMemberWithoutEmail, expect, noBrowserErrors, personForm, personId, personaPage, test } from './fixtures.ts';

const shared = personaPage();

const AUTHORIZE = '/admin/oauth/authorize?authorization_id=abc-123_XYZ';

test('old-list editor is asked to join the People page before Bambuddy sign in', async () => {
	// Supabase's token hook goes by the People page only, so approving would fail there.
	const { page } = shared;
	await page.goto(AUTHORIZE);
	await expect(page.locator('h1')).toHaveText('Add yourself to the People page');
});

test("old-list editor can't put own email on an owner's row", async ({ db }) => {
	const { page } = shared;
	const owner2 = await personId(db, 'owner2@example.com');
	await page.goto('/admin');
	const r = await action(page, '/admin/people?/save', await personForm(db, owner2, { email: 'legacy2@example.com', roleId: 'editor' }));
	expect(r.text).toContain('Owner role');
	const [row] = await db`select email from people where id = ${owner2}`;
	expect(row.email).toBe('owner2@example.com');
});

test("old-list editor can't put own email on a member's row", async ({ db }) => {
	const member = await personId(db, 'member@example.com');
	const r = await action(shared.page, '/admin/people?/save', await personForm(db, member, { email: 'legacy2@example.com', roleId: 'editor' }));
	expect(r.text).toContain('Editor role');
	const [row] = await db`select email from people where id = ${member}`;
	expect(row.email).toBe('member@example.com');
});

let empty: string;

test('own email suggests own level (Editor)', async ({ db }) => {
	const { page } = shared;
	empty = await anyMemberWithoutEmail(db);
	await page.goto(`/admin/people?person=${empty}`);
	await page.waitForSelector('#person-form');
	await page.locator('#person-form input[name="email"]').fill('legacy2@example.com');
	await expect(page.locator('#person-form button[data-slot="select-trigger"]').last()).toContainText('Editor');
});

test('old-list editor moves themselves onto their entry', async ({ db }) => {
	await shared.page.locator('button[form="person-form"][type="submit"]').click();
	await expect.poll(async () => (await db`select role_id from people where id = ${empty}`)[0].role_id).toBe('editor');
	const [left] = await db`select count(*)::int as n from editors where email = 'legacy2@example.com'`;
	expect(left.n).toBe(0);
});

test('on the People page, the editor gets past the Bambuddy check', async () => {
	const { page } = shared;
	await page.goto(AUTHORIZE);
	await expect(page.locator('h1')).toHaveText('Bambuddy sign in is not set up');
});

noBrowserErrors(shared);
