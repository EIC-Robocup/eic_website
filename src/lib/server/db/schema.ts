/**
 * Database schema: the single source of truth for the EIC Chula database. The tables live in
 * ./schema/, one file per area; this file re-exports them all, so import tables and types from
 * here. A new file of tables in ./schema/ needs a line below too (tests/unit/schema.test.ts
 * checks). columns.ts only holds shared column helpers and is left out on purpose.
 *
 * `pnpm db:generate` turns changes in ./schema/ into SQL migrations in supabase/migrations,
 * which the Supabase GitHub integration (or `pnpm db:migrate`) applies.
 *
 * Every table has row level security enabled and no policies. The site reads and
 * writes through a direct Postgres connection on the server (which bypasses RLS),
 * so Supabase's public Data API cannot read or change any of these tables.
 */
export * from './schema/accounts.ts';
export * from './schema/people.ts';
export * from './schema/projects.ts';
export * from './schema/posts.ts';
export * from './schema/lists.ts';
export * from './schema/media.ts';
export * from './schema/sections.ts';
export * from './schema/messages.ts';
export * from './schema/activity.ts';
export * from './schema/rate-limits.ts';
