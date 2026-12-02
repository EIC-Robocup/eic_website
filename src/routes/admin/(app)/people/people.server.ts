/**
 * Server side of the People admin: the queries the page needs, and the writes (each in a
 * transaction). People are ordered within their group (a team's members, the advisors, the
 * alumni), by sort order then name, the same order as the public People page.
 *
 * A person's email and role decide whether they can sign in. Changes to those go through the
 * rules in #lib/access-rules.ts, checked inside the save's transaction.
 */
import { and, asc, count, eq, inArray, isNull, ne, sql, type SQL } from 'drizzle-orm';
import { accessChangeError, removeError } from '#lib/access-rules.ts';
import { readBool, readText } from '#lib/components/admin/form-data.ts';
import { diffRows, type Diff, type Errors } from '#lib/components/admin/lists/rows.ts';
import {
	groupKey,
	slugify,
	type PersonDraft,
	type PersonValues,
	type TeamValues
} from '#lib/components/admin/people/person-form.ts';
import { covers } from '#lib/permissions.ts';
import { actorStillAllowed, lockAccounts } from '#lib/server/access.ts';
import { isBootstrapEmail, listRoles, ownerRole, type SessionAccount } from '#lib/server/auth.ts';
import { db } from '#lib/server/db/index.ts';
import { editors, people, teams, type EditorRole, type PersonKind } from '#lib/server/db/schema.ts';
import { NON_TEAM_SLUGS } from '#lib/server/queries/site.ts';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type AdminTeam = { id: string; slug: string; name: string; sortOrder: number; count: number; isGroup: boolean };

export async function listTeams(): Promise<AdminTeam[]> {
	const rows = await db
		.select({ id: teams.id, slug: teams.slug, name: teams.name, sortOrder: teams.sortOrder, count: count(people.id) })
		.from(teams)
		.leftJoin(people, eq(people.teamId, teams.id))
		.groupBy(teams.id)
		.orderBy(asc(teams.sortOrder), asc(teams.name));
	return rows.map((row) => ({ ...row, isGroup: NON_TEAM_SLUGS.includes(row.slug) }));
}

export async function listPeople() {
	return db
		.select({
			id: people.id,
			name: people.name,
			role: people.role,
			kind: people.kind,
			teamId: people.teamId,
			isLead: people.isLead,
			featured: people.featured,
			cohort: people.cohort,
			photoUrl: people.photoUrl,
			profileUrl: people.profileUrl,
			visible: people.visible,
			sortOrder: people.sortOrder,
			email: people.email,
			roleId: people.roleId
		})
		.from(people)
		.orderBy(asc(people.sortOrder), asc(people.name))
		.then((rows) => rows.map((row) => ({ ...row, alwaysOwner: row.email !== null && isBootstrapEmail(row.email) })));
}

/** Emails still on the old editors list (not on the People page yet) and their role there. */
export async function listLegacyRoles(): Promise<Record<string, string>> {
	const rows = await db.select({ email: editors.email, role: editors.role }).from(editors);
	return Object.fromEntries(rows.map((row) => [row.email, row.role]));
}

/** What the edit sheet submitted. */
export function readPersonDraft(form: FormData): PersonDraft {
	const t = (name: string, max = 2000) => readText(form, name, { max });
	return {
		id: t('id', 60),
		name: t('name', 400),
		kind: t('kind', 20) as PersonKind,
		teamId: t('teamId', 60).replace(/^none$/, ''),
		role: t('role', 400),
		isLead: readBool(form, 'isLead'),
		featured: readBool(form, 'featured'),
		cohort: t('cohort', 20),
		profileUrl: t('profileUrl', 4000),
		photoUrl: t('photoUrl', 4000),
		visible: readBool(form, 'visible'),
		email: t('email', 400),
		roleId: t('roleId', 60).replace(/^none$/, '')
	};
}

export async function teamIds(): Promise<Set<string>> {
	const rows = await db.select({ id: teams.id }).from(teams);
	return new Set(rows.map((r) => r.id));
}

/** The SQL condition for everyone in a person's group. */
function inGroup(kind: PersonKind, teamId: string | null): SQL {
	if (kind === 'advisor') return eq(people.kind, 'advisor');
	if (kind === 'alumni') return eq(people.kind, 'alumni');
	return and(eq(people.kind, 'member'), teamId ? eq(people.teamId, teamId) : isNull(people.teamId)) as SQL;
}

async function nextSortOrder(tx: Tx, kind: PersonKind, teamId: string | null): Promise<number> {
	const [row] = await tx
		.select({ max: sql<number | null>`max(${people.sortOrder})` })
		.from(people)
		.where(inGroup(kind, teamId));
	return (row?.max ?? 0) + 1;
}

export type SaveResult =
	| { ok: true; id: string; accessChanged: boolean; roleName: string | null }
	| { ok: false; status: number; message: string; errors: Errors };

const reload = { ok: false, status: 409, message: 'Your access changed. Reload the page and try again.' } as const;

/**
 * Add a person (`id` null) at the end of their group, or save one. Moving someone to another
 * group (a new team, or member to alumni) puts them at the end of it. A changed email or role
 * is checked against the sign in rules first. A new email starts a fresh account (no Supabase
 * user or last sign in yet), except an email from the old editors list: that row moves here,
 * with its sign in history, and must keep every permission its role had.
 */
export async function savePerson(id: string | null, values: PersonValues, actor: SessionAccount): Promise<SaveResult> {
	return db.transaction(async (tx): Promise<SaveResult> => {
		await lockAccounts(tx);
		const [current] = id
			? await tx
					.select({ kind: people.kind, teamId: people.teamId, email: people.email, roleId: people.roleId })
					.from(people)
					.where(eq(people.id, id))
			: [null];
		if (id && !current) {
			return { ok: false, status: 404, message: 'This person was removed. Close the panel and reload the page.', errors: {} };
		}

		const roles = await listRoles(tx);
		const roleById = (roleId: string | null | undefined) => roles.find((r) => r.id === roleId) ?? null;
		const toRole = roleById(values.roleId);
		if (values.roleId && !toRole) {
			const message = 'That role no longer exists. Reload the page and pick another.';
			return { ok: false, status: 400, message, errors: { roleId: message } };
		}

		const fromEmail = current?.email ?? null;
		const fromRoleId = current?.roleId ?? null;
		const accessChanged = fromEmail !== values.email || fromRoleId !== values.roleId;
		let legacy: { role: EditorRole; userId: string | null; lastSignInAt: Date | null } | undefined;
		if (accessChanged) {
			if (values.email) {
				const [taken] = await tx
					.select({ name: people.name })
					.from(people)
					.where(id ? and(eq(people.email, values.email), ne(people.id, id)) : eq(people.email, values.email))
					.limit(1);
				if (taken) {
					const message = `${taken.name} already uses this email.`;
					return { ok: false, status: 400, message, errors: { email: message } };
				}
			}
			[legacy] = values.email
				? await tx
						.select({ role: editors.role, userId: editors.userId, lastSignInAt: editors.lastSignInAt })
						.from(editors)
						.where(eq(editors.email, values.email))
						.limit(1)
				: [];
			const legacyRole = legacy ? roleById(legacy.role) : null;
			const refusal = accessChangeError(actor, {
				fromEmail,
				toEmail: values.email,
				fromAlwaysOwner: fromEmail !== null && isBootstrapEmail(fromEmail),
				toAlwaysOwner: values.email !== null && isBootstrapEmail(values.email),
				fromRole: roleById(fromRoleId),
				toRole,
				legacyRole,
				ownerRole: ownerRole(roles)
			});
			if (refusal) return { ok: false, status: 403, message: refusal, errors: { roleId: refusal } };
			if (legacyRole && !covers(toRole?.permissions, legacyRole.permissions)) {
				const name = legacyRole.name;
				const message = `This email is on the old editors list as ${name}. Pick ${name} to keep their access, or remove them in Settings first.`;
				return { ok: false, status: 400, message, errors: { roleId: message } };
			}
			if (!(await actorStillAllowed(tx, actor))) return { ...reload, errors: {} };
			if (legacy) await tx.delete(editors).where(eq(editors.email, values.email as string));
		}
		// A different email is a different account: forget the old one's Supabase user (or take
		// the old editors row's, when that is where the email comes from).
		const account =
			fromEmail === values.email
				? {}
				: { userId: legacy?.userId ?? null, lastSignInAt: legacy?.lastSignInAt ?? null };

		if (!id || !current) {
			const sortOrder = await nextSortOrder(tx, values.kind, values.teamId);
			const [row] = await tx.insert(people).values({ ...values, ...account, sortOrder }).returning({ id: people.id });
			return { ok: true, id: row.id, accessChanged, roleName: toRole?.name ?? null };
		}
		const moved = groupKey(current.kind, current.teamId) !== groupKey(values.kind, values.teamId);
		const sortOrder = moved ? await nextSortOrder(tx, values.kind, values.teamId) : undefined;
		await tx
			.update(people)
			.set({ ...values, ...account, ...(sortOrder === undefined ? {} : { sortOrder }) })
			.where(eq(people.id, id));
		return { ok: true, id, accessChanged, roleName: toRole?.name ?? null };
	});
}

export type RemoveResult = { ok: true; name: string } | { ok: false; status: number; message: string };

/** Remove a person. Someone with a role can only be removed by someone who could give that role. */
export async function deletePerson(id: string, actor: SessionAccount): Promise<RemoveResult> {
	return db.transaction(async (tx): Promise<RemoveResult> => {
		await lockAccounts(tx);
		const [person] = await tx
			.select({ name: people.name, email: people.email, roleId: people.roleId })
			.from(people)
			.where(eq(people.id, id));
		if (!person) return { ok: false, status: 404, message: 'This person was already removed.' };
		const roles = await listRoles(tx);
		const role = roles.find((r) => r.id === person.roleId) ?? null;
		const alwaysOwner = person.email !== null && isBootstrapEmail(person.email);
		const refusal = removeError(actor, { email: person.email, alwaysOwner, role }, ownerRole(roles));
		if (refusal) return { ok: false, status: 403, message: refusal };
		if (person.roleId && !(await actorStillAllowed(tx, actor))) return reload;
		await tx.delete(people).where(eq(people.id, id));
		return { ok: true, name: person.name };
	});
}

/**
 * Move a person one place up or down within their group, renumbering the group 1..n so
 * equal sort orders can't make a move do nothing. Null when the person doesn't exist.
 */
export async function movePerson(
	id: string,
	direction: 'up' | 'down'
): Promise<{ name: string; moved: boolean } | null> {
	return db.transaction(async (tx) => {
		const [person] = await tx
			.select({ name: people.name, kind: people.kind, teamId: people.teamId })
			.from(people)
			.where(eq(people.id, id));
		if (!person) return null;
		const group = await tx
			.select({ id: people.id, sortOrder: people.sortOrder })
			.from(people)
			.where(inGroup(person.kind, person.teamId))
			.orderBy(asc(people.sortOrder), asc(people.name))
			.for('update');
		const index = group.findIndex((row) => row.id === id);
		const to = direction === 'up' ? index - 1 : index + 1;
		if (index < 0 || to < 0 || to >= group.length) return { name: person.name, moved: false };
		const order = group.map((row) => row.id);
		[order[index], order[to]] = [order[to], order[index]];
		const current = new Map(group.map((row) => [row.id, row.sortOrder]));
		for (const [i, rowId] of order.entries()) {
			if (current.get(rowId) !== i + 1) await tx.update(people).set({ sortOrder: i + 1 }).where(eq(people.id, rowId));
		}
		return { name: person.name, moved: true };
	});
}

export type TeamsResult =
	| { ok: false; status: number; message: string }
	| { ok: true; diff: Diff<TeamValues>; insertedIds: string[]; before: Map<string, string> };

/**
 * Save the teams list from the Manage teams dialog: add, rename, reorder, and delete the
 * teams nobody is in. One transaction; refuses to delete a team that still has people.
 */
export async function saveTeams(values: TeamValues[]): Promise<TeamsResult> {
	return db.transaction(async (tx): Promise<TeamsResult> => {
		const existing = await tx
			.select({ id: teams.id, name: teams.name, slug: teams.slug, sortOrder: teams.sortOrder })
			.from(teams)
			.orderBy(asc(teams.sortOrder), asc(teams.name))
			.for('update');
		const diff = diffRows(
			existing.map(({ id, name, sortOrder }) => ({ id, name, sortOrder })),
			values
		);
		if (diff.missing.length) {
			return { ok: false, status: 409, message: 'Someone else changed the teams. Close the dialog, reload the page and try again.' };
		}
		if (diff.deletes.length) {
			const used = await tx
				.select({ teamId: people.teamId, n: count() })
				.from(people)
				.where(inArray(people.teamId, diff.deletes))
				.groupBy(people.teamId);
			const busy = used.find((row) => row.n > 0);
			if (busy) {
				const name = existing.find((t) => t.id === busy.teamId)?.name ?? 'that team';
				const who = busy.n === 1 ? '1 person' : `${busy.n} people`;
				return { ok: false, status: 400, message: `Move the ${who} in ${name} to another team before removing it.` };
			}
			await tx.delete(teams).where(inArray(teams.id, diff.deletes));
		}
		for (const { id, ...set } of diff.updates) await tx.update(teams).set(set).where(eq(teams.id, id));

		const insertedIds: string[] = [];
		if (diff.inserts.length) {
			const taken = new Set(existing.filter((t) => !diff.deletes.includes(t.id)).map((t) => t.slug));
			for (const team of diff.inserts) {
				const base = slugify(team.name) || 'team';
				let slug = base;
				for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
				taken.add(slug);
				const [row] = await tx.insert(teams).values({ ...team, slug }).returning({ id: teams.id });
				insertedIds.push(row.id);
			}
		}
		return { ok: true, diff, insertedIds, before: new Map(existing.map((t) => [t.id, t.name])) };
	});
}
