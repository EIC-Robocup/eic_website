/**
 * What the persona specs share: the database, one page per persona, and the helpers that
 * post form actions the way the admin does.
 */
import { test as base, expect, type Page } from '@playwright/test';
import postgres from 'postgres';
import { databaseUrl } from './personas.ts';

export { expect };

export const test = base.extend<object, { db: postgres.Sql }>({
	db: [
		async ({}, use) => {
			const db = postgres(databaseUrl(), { max: 2, onnotice: () => {} });
			await use(db);
			await db.end();
		},
		{ scope: 'worker' }
	]
});

/** Browser errors that are expected: refusals the tests ask for, and the favicon. */
const EXPECTED_ERRORS = /favicon|Failed to load resource: the server responded with a status of (400|401|403|404)/;

/**
 * One page for all of a persona's tests, which run in order like one person clicking through
 * (each test may use what the one before it did). Collects browser errors for `noBrowserErrors`.
 */
export function personaPage() {
	test.describe.configure({ mode: 'serial' });
	const shared = { page: undefined as unknown as Page, errors: [] as string[] };
	test.beforeAll(async ({ browser }, testInfo) => {
		const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL });
		page.on('pageerror', (e) => shared.errors.push(String(e)));
		page.on('console', (m) => {
			if (m.type() === 'error') shared.errors.push(m.text());
		});
		shared.page = page;
	});
	test.afterAll(async () => {
		await shared.page?.close();
	});
	return shared;
}

/** The last test of a persona: nothing went wrong in the browser along the way. */
export function noBrowserErrors(shared: { errors: string[] }) {
	test('no browser errors', () => {
		expect(shared.errors.filter((e) => !EXPECTED_ERRORS.test(e))).toEqual([]);
	});
}

/** Post a form action the way use:enhance does, from inside the page (same origin). */
export async function action(page: Page, path: string, fields: Record<string, string>) {
	return page.evaluate(
		async ({ path, fields }) => {
			const body = new FormData();
			for (const [k, v] of Object.entries(fields)) body.append(k, v);
			const res = await fetch(path, { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } });
			return { status: res.status, text: await res.text() };
		},
		{ path, fields }
	);
}

/** The id of the person with this email. */
export async function personId(db: postgres.Sql, email: string): Promise<string> {
	const [row] = await db<{ id: string }[]>`select id from people where email = ${email}`;
	if (!row) throw new Error(`Nobody has the email ${email}`);
	return row.id;
}

/** The first member (by name) with no email yet. */
export async function anyMemberWithoutEmail(db: postgres.Sql): Promise<string> {
	const [row] = await db<{ id: string }[]>`select id from people where kind = 'member' and email is null order by name limit 1`;
	return row.id;
}

/** Every field the People save action reads, from a person's row, with overrides. */
export async function personForm(db: postgres.Sql, id: string, overrides: Record<string, string> = {}) {
	const [row] = await db`
		select id, name, kind, coalesce(team_id::text, '') as "teamId", coalesce(role, '') as role,
			is_lead, featured, coalesce(cohort::text, '') as cohort, coalesce(profile_url, '') as "profileUrl",
			coalesce(photo_url, '') as "photoUrl", visible, coalesce(email, '') as email, coalesce(role_id, 'none') as "roleId"
		from people where id = ${id}`;
	const form: Record<string, string> = {
		id: row.id,
		name: row.name,
		kind: row.kind,
		teamId: row.teamId || 'none',
		role: row.role,
		cohort: row.cohort,
		profileUrl: row.profileUrl,
		photoUrl: row.photoUrl,
		email: row.email,
		roleId: row.roleId
	};
	if (row.is_lead) form.isLead = 'on';
	if (row.featured) form.featured = 'on';
	if (row.visible) form.visible = 'on';
	return { ...form, ...overrides };
}
