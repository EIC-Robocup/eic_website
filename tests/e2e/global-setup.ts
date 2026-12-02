/**
 * Before the browser tests: a fresh local database with the migrations and starter content
 * (scripts/local-db.sh reset --seed), plus the test accounts in setup.sql.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import postgres from 'postgres';
import { ROOT, databaseUrl } from './personas.ts';

export default async function globalSetup() {
	execFileSync('scripts/local-db.sh', ['reset', '--seed'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
	const db = postgres(databaseUrl(), { max: 1, onnotice: () => {} });
	try {
		await db.unsafe(readFileSync(new URL('./setup.sql', import.meta.url), 'utf8'));
	} finally {
		await db.end();
	}
}
