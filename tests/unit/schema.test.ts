import { describe, expect, it } from 'vitest';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { is } from 'drizzle-orm';
import * as schema from '#lib/server/db/schema.ts';

/** Every module in src/lib/server/db/schema/, the files drizzle-kit reads. */
const files = import.meta.glob<Record<string, unknown>>('../../src/lib/server/db/schema/*.ts', {
	eager: true
});

const tablesIn = (module: Record<string, unknown>) =>
	Object.entries(module).filter((entry): entry is [string, PgTable] => is(entry[1], PgTable));

describe('schema', () => {
	it('re-exports every table from schema.ts', () => {
		expect(Object.keys(files)).toContain('../../src/lib/server/db/schema/accounts.ts');
		const missing = Object.entries(files).flatMap(([file, module]) =>
			tablesIn(module)
				.filter(([name, table]) => (schema as Record<string, unknown>)[name] !== table)
				.map(([name]) => `${name} (${file})`)
		);
		expect(missing).toEqual([]);
	});

	it('enables row level security on every table', () => {
		const open = tablesIn(schema).filter(([, table]) => !getTableConfig(table).enableRLS);
		expect(open.map(([name]) => name)).toEqual([]);
		expect(tablesIn(schema).length).toBeGreaterThan(0);
	});
});
