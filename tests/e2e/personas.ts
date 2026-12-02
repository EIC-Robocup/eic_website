/**
 * Who the browser tests sign in as. Each persona gets its own `vite dev` server, signed in
 * as its email through DEV_AUTH_EMAIL, on its own port (playwright.config.ts). The accounts
 * are made by setup.sql; owner@example.com is the ADMIN_EMAILS owner. The visitor has no email:
 * its server runs without DEV_AUTH_EMAIL, so nobody is signed in there.
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../..', import.meta.url));

export const ADMIN_EMAILS = 'owner@example.com';

export const PERSONAS = [
	{ name: 'member', email: 'member@example.com', port: 5301 },
	{ name: 'legacy', email: 'legacy2@example.com', port: 5302 },
	{ name: 'editor', email: 'editor@example.com', port: 5303 },
	{ name: 'owner', email: ADMIN_EMAILS, port: 5304 },
	{ name: 'writer', email: 'writer@example.com', port: 5305 },
	{ name: 'nobody', email: 'nobody@example.com', port: 5306 },
	{ name: 'visitor', email: '', port: 5307 }
] as const;

let url: string | undefined;

/**
 * The throwaway local database (scripts/local-db.sh, which reads EIC_PG_DIR and EIC_PG_PORT).
 * Never DATABASE_URL from .env or the shell: the tests wipe the database they use.
 */
export function databaseUrl(): string {
	url ??= execFileSync('scripts/local-db.sh', ['url'], { cwd: ROOT, encoding: 'utf8' }).trim();
	return url;
}
