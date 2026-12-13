-- Wider notice audiences: everyone with a verified account, chosen kinds of member, and applicants to one program.
-- Additive only: a release that rolls back simply never writes these values.
ALTER TYPE "app"."notice_audience" ADD VALUE IF NOT EXISTS 'everyone';
--> statement-breakpoint
ALTER TYPE "app"."notice_audience" ADD VALUE IF NOT EXISTS 'roles';
--> statement-breakpoint
ALTER TYPE "app"."notice_audience" ADD VALUE IF NOT EXISTS 'program_applicants';
