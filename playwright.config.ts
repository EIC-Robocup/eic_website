import { defineConfig, devices } from '@playwright/test';
import { ADMIN_EMAILS, PERSONAS, databaseUrl } from './tests/e2e/personas.ts';

/**
 * Browser tests of who may do what in the admin panel (pnpm test:e2e). Every persona has its
 * own `vite dev` server, signed in as that persona with DEV_AUTH_EMAIL, and its own project
 * (tests/e2e/<persona>.spec.ts). The global setup wipes and seeds the local database from
 * scripts/local-db.sh first. One worker: the personas share that database.
 */
export default defineConfig({
	testDir: 'tests/e2e',
	globalSetup: './tests/e2e/global-setup.ts',
	fullyParallel: false,
	workers: 1,
	// The tests change the database as they go, so a retry would not start from the same place.
	retries: 0,
	forbidOnly: !!process.env.CI,
	timeout: 60_000,
	expect: { timeout: 10_000 },
	reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
	use: {
		...devices['Desktop Chrome'],
		trace: 'retain-on-failure'
	},
	projects: PERSONAS.map((persona) => ({
		name: persona.name,
		testMatch: `${persona.name}.spec.ts`,
		use: { baseURL: `http://localhost:${persona.port}` }
	})),
	webServer: PERSONAS.map((persona) => ({
		name: persona.name,
		command: `pnpm exec vite dev --port ${persona.port} --strictPort`,
		// A static file: ready without touching the database, which the global setup resets.
		url: `http://localhost:${persona.port}/robots.txt`,
		reuseExistingServer: false,
		timeout: 120_000,
		stdout: 'ignore',
		stderr: 'pipe',
		env: {
			// Empty for the visitor: an empty value also wins over DEV_AUTH_EMAIL in .env.
			DEV_AUTH_EMAIL: persona.email,
			ADMIN_EMAILS,
			DATABASE_URL: databaseUrl(),
			// The defaults the specs expect, whatever .env says.
			BAMBUDDY_URL: '',
			BAMBUDDY_OAUTH_CLIENT_ID: '',
			// Servers run side by side: each prebundles its dependencies in its own folder.
			EIC_VITE_CACHE_DIR: `node_modules/.vite-e2e/${persona.name}`
		}
	}))
});
