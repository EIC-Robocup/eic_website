-- The accounts the browser tests sign in as and change, on top of the starter content
-- (supabase/seed.sql). owner@example.com is in ADMIN_EMAILS (playwright.config.ts).
-- Members are picked by name, so the same people get the same emails every run.

-- The old editors list: one with a sign in history, one who signs in as the legacy persona.
insert into editors (email, name, role, last_sign_in_at, user_id) values ('legacy@example.com', 'Legacy Editor', 'editor', now() - interval '3 days', '00000000-0000-4000-8000-0000000000aa');
insert into editors (email, name, role) values ('legacy2@example.com', 'Legacy Two', 'editor');

update people set email = 'member@example.com', role_id = 'member' where id = (select id from people where kind = 'member' order by name offset 3 limit 1);
update people set email = 'editor@example.com', role_id = 'editor' where id = (select id from people where kind = 'member' order by name offset 5 limit 1);
update people set email = 'owner2@example.com', role_id = 'owner' where id = (select id from people where kind = 'member' order by name offset 7 limit 1);

-- A custom role with one permission.
insert into roles (id, name, description, sort_order) values ('writer', 'Writer', 'Writes posts.', 4);
insert into role_permissions (role_id, permission) values ('writer', 'posts.edit');
update people set email = 'writer@example.com', role_id = 'writer' where id = (select id from people where kind = 'member' order by name offset 11 limit 1);

-- Only the owner persona changes these, so the other personas find the rows above as they are,
-- whichever runs first.
insert into editors (email, name, role, last_sign_in_at, user_id) values ('legacy3@example.com', 'Legacy Three', 'editor', now() - interval '3 days', '00000000-0000-4000-8000-0000000000ab');
update people set email = 'owner3@example.com', role_id = 'owner' where id = (select id from people where kind = 'member' order by name offset 9 limit 1);
update people set email = 'owner4@example.com', role_id = 'owner' where id = (select id from people where kind = 'member' order by name offset 13 limit 1);
