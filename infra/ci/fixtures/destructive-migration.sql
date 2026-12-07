-- SAMPLE ONLY. Used by infra/ci/migration-lint.test.ts to prove the lint rejects a destructive migration.
-- This file is not in src/db/migrations and is never applied.
ALTER TABLE "app"."users" DROP COLUMN "legacy_phone";
--> statement-breakpoint
ALTER TABLE "app"."users" RENAME COLUMN "name" TO "full_name";
--> statement-breakpoint
ALTER TABLE "app"."users" ADD COLUMN "tier" text NOT NULL;
