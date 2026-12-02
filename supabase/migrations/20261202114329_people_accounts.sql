ALTER TABLE "people" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "access" text;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "user_id" uuid;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "last_sign_in_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "people_email_unique" UNIQUE("email");--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "people_email_lower_check" CHECK ("people"."email" = lower(btrim("people"."email")));--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "people_access_check" CHECK ("people"."access" in ('owner', 'editor', 'member'));--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "people_access_email_check" CHECK ("people"."access" is null or "people"."email" is not null);