-- The starting roles. Owner has every permission (all_permissions), now and later.
-- Permission names are listed in src/lib/permissions.ts.
INSERT INTO "roles" ("id", "name", "description", "all_permissions", "is_default", "sort_order") VALUES
	('owner', 'Owner', 'Everything, including giving any role.', true, false, 1),
	('editor', 'Editor', 'Changes everything on the site and gives the Member role.', false, false, 2),
	('member', 'Member', 'Signs in to the dashboard and uses Bambuddy.', false, true, 3)
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "role_permissions" ("role_id", "permission") VALUES
	('editor', 'pages.edit'),
	('editor', 'projects.edit'),
	('editor', 'posts.edit'),
	('editor', 'people.edit'),
	('editor', 'lists.edit'),
	('editor', 'media.manage'),
	('editor', 'inbox.manage'),
	('editor', 'settings.view'),
	('editor', 'roles.assign'),
	('editor', 'bambuddy.use'),
	('member', 'bambuddy.use')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Databases that ran the earlier people_accounts migration keep each person's access as their role.
UPDATE "people" SET "role_id" = "access" WHERE "access" IS NOT NULL AND "role_id" IS NULL;
