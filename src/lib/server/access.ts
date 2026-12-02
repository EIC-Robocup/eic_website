/**
 * The locks that sign in changes run under (People saves and removals, Settings remove). The
 * rules for who may make a change are in #lib/access-rules.ts.
 */
import { sql } from 'drizzle-orm';
import { isBootstrapEmail, type SessionAccount } from './auth.ts';
import { db } from './db/index.ts';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** pg_advisory_xact_lock key for sign in changes: any constant, unique to this lock. */
const ACCOUNTS_LOCK = 4_178_302_116;

/**
 * Take the sign in lock: one transaction-scoped advisory lock shared by every change to who
 * signs in with which role (People saves and removals, Settings remove). They run one at a
 * time, so two people changing each other at the same moment can't both succeed, and no row
 * locks are taken here, so this can't deadlock with other writes (moving people, signing in).
 * Call it first in the transaction; it is released when the transaction ends.
 */
export async function lockAccounts(tx: Tx): Promise<void> {
	await tx.execute(sql`select pg_advisory_xact_lock(${ACCOUNTS_LOCK})`);
}

/** After lockAccounts: whether `actor` still has the email and role their session was given. */
export async function actorStillAllowed(tx: Tx, actor: SessionAccount): Promise<boolean> {
	if (isBootstrapEmail(actor.email)) return true;
	if (actor.personId) {
		const rows = await tx.execute<{ email: string | null; role_id: string | null }>(
			sql`select email, role_id from people where id = ${actor.personId}::uuid`
		);
		return rows[0]?.email === actor.email && rows[0]?.role_id === actor.role.id;
	}
	// On the old editors list: still there, with the same role, and not on the People page since.
	const legacy = await tx.execute<{ role: string }>(sql`select role from editors where email = ${actor.email}`);
	const onPeople = await tx.execute<{ id: string }>(sql`select id from people where email = ${actor.email} limit 1`);
	return !onPeople.length && legacy[0]?.role === actor.role.id;
}
