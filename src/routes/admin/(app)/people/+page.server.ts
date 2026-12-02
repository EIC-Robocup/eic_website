import { fail } from '@sveltejs/kit';
import { readJson, readText } from '#lib/components/admin/form-data.ts';
import { describeDiff } from '#lib/components/admin/lists/rows.ts';
import { isUuid, validatePerson, validateTeams, type TeamDraft } from '#lib/components/admin/people/person-form.ts';
import { can, canGrant } from '#lib/permissions.ts';
import { logActivity } from '#lib/server/activity.ts';
import { listRoles, requirePermission } from '#lib/server/auth.ts';
import {
	deletePerson,
	listLegacyRoles,
	listPeople,
	listTeams,
	movePerson,
	readPersonDraft,
	savePerson,
	saveTeams,
	teamIds
} from './people.server.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const editor = requirePermission(locals, 'people.edit');
	const [teamRows, peopleRows, roles, legacy] = await Promise.all([listTeams(), listPeople(), listRoles(), listLegacyRoles()]);
	// Old editors this editor could move: only those whose role they could give.
	const legacyRoles = Object.fromEntries(
		Object.entries(legacy).filter(([, roleId]) => {
			const role = roles.find((r) => r.id === roleId);
			return role && canGrant(editor.permissions, role.permissions);
		})
	);
	return {
		teams: teamRows,
		people: peopleRows,
		roles: roles.map(({ id, name, description, isDefault, permissions }) => ({ id, name, description, isDefault, permissions })),
		legacyRoles,
		// The sheet greys out the sign in fields this editor may not change (the server checks too).
		viewer: {
			email: editor.email,
			roleId: editor.role.id,
			permissions: editor.permissions,
			canAssign: can(editor.permissions, 'roles.assign') || can(editor.permissions, 'roles.manage')
		}
	};
};

export const actions = {
	/** Add a person (no `id`) or save one. */
	save: async ({ request, locals }) => {
		const editor = requirePermission(locals, 'people.edit');
		const form = await request.formData();
		const draft = readPersonDraft(form);
		if (draft.id && !isUuid(draft.id)) return fail(400, { message: 'Reload the page and try again.', errors: {} });

		const { values, errors } = validatePerson(draft, await teamIds());
		if (Object.keys(errors).length) {
			return fail(400, { message: errors.teamId ?? 'Check the highlighted fields.', errors });
		}

		const result = await savePerson(draft.id || null, values, editor);
		if (!result.ok) return fail(result.status, { message: result.message, errors: result.errors });
		// Sign in changes name the new role in Recent edits, never the email.
		const label = result.accessChanged ? `${values.name} · ${result.roleName ?? 'No access'}` : values.name;
		await logActivity(editor, { entityType: 'person', entityId: result.id, label, action: draft.id ? 'updated' : 'created' });
		return { message: `${values.name} ${draft.id ? 'saved' : 'added'}.`, id: result.id };
	},

	delete: async ({ request, locals }) => {
		const editor = requirePermission(locals, 'people.edit');
		const form = await request.formData();
		const id = readText(form, 'id', { max: 60 });
		if (!isUuid(id)) return fail(400, { message: 'Pick a person to remove.' });
		const result = await deletePerson(id, editor);
		if (!result.ok) return fail(result.status, { message: result.message });
		const { name } = result;
		await logActivity(editor, { entityType: 'person', entityId: id, label: name, action: 'deleted' });
		return { message: `${name} removed. They leave the site within a minute.`, deleted: id };
	},

	/** Move a person one place within their team (or the advisors, or the alumni): `target=<id>:up`. */
	move: async ({ request, locals }) => {
		const editor = requirePermission(locals, 'people.edit');
		const form = await request.formData();
		const [id, direction] = readText(form, 'target', { max: 80 }).split(':');
		if (!isUuid(id) || (direction !== 'up' && direction !== 'down')) {
			return fail(400, { message: 'Pick a person to move.' });
		}
		const result = await movePerson(id, direction);
		if (!result) return fail(404, { message: 'That person no longer exists. Reload the page.' });
		if (!result.moved) {
			return { message: `${result.name} is already at the ${direction === 'up' ? 'top' : 'bottom'}.`, moved: id, direction };
		}
		await logActivity(editor, { entityType: 'person', entityId: id, label: result.name, action: `moved ${direction}` });
		return { message: `${result.name} moved ${direction}.`, moved: id, direction };
	},

	/** The Manage teams dialog: the whole list as JSON in `teams` ({ id, name } in order). */
	teams: async ({ request, locals }) => {
		const editor = requirePermission(locals, 'people.edit');
		const form = await request.formData();
		const raw = readJson<unknown>(form, 'teams', null);
		if (!Array.isArray(raw) || raw.some((row) => !row || typeof row !== 'object')) {
			return fail(400, { message: 'The teams could not be read. Reload the page and try again.', errors: {} });
		}
		const drafts: TeamDraft[] = raw.map((row: Record<string, unknown>) => ({
			id: typeof row.id === 'string' ? row.id : '',
			name: typeof row.name === 'string' ? row.name.slice(0, 400) : ''
		}));
		const { values, errors, message } = validateTeams(drafts);
		if (message) return fail(400, { message, errors });
		if (Object.keys(errors).length) return fail(400, { message: 'Check the highlighted team names.', errors });

		const result = await saveTeams(values);
		if (!result.ok) return fail(result.status, { message: result.message, errors: {} });
		const { diff, insertedIds, before } = result;
		const changes = describeDiff(diff);
		if (!changes) return { message: 'No changes to the teams.' };

		const single = (i: number, e: number, d: number) =>
			diff.inserts.length === i && diff.edited.length === e && diff.deletes.length === d && !diff.reordered;
		if (single(1, 0, 0)) {
			await logActivity(editor, { entityType: 'team', entityId: insertedIds[0], label: diff.inserts[0].name, action: 'created' });
		} else if (single(0, 1, 0)) {
			const team = diff.updates.find((u) => u.id === diff.edited[0]);
			const label = team ? `${before.get(team.id) ?? 'Team'} → ${team.name}` : 'Teams';
			await logActivity(editor, { entityType: 'team', entityId: team?.id ?? null, label, action: 'renamed' });
		} else if (single(0, 0, 1)) {
			const id = diff.deletes[0];
			await logActivity(editor, { entityType: 'team', entityId: id, label: before.get(id) ?? 'Team', action: 'deleted' });
		} else {
			await logActivity(editor, { entityType: 'team', label: `Teams · ${changes}`, action: 'updated' });
		}
		return { message: `Teams saved: ${changes}.` };
	}
} satisfies Actions;
