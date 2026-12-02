import { defineConfig } from 'vitest/config';

/**
 * Unit tests for the pure modules (permissions, admin routes, access rules) and the schema's
 * exports. No SvelteKit plugin: tests import plain TypeScript, and `#lib/...` resolves through
 * the "imports" field in package.json. Browser tests are separate (playwright.config.ts).
 */
export default defineConfig({
	test: {
		include: ['tests/unit/**/*.test.ts'],
		environment: 'node'
	}
});
