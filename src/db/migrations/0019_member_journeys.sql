CREATE TYPE "app"."affiliation" AS ENUM('kiit_verified', 'self_declared', 'external');--> statement-breakpoint
CREATE TYPE "app"."mentor_review_status" AS ENUM('pending', 'approved', 'declined');--> statement-breakpoint
CREATE TYPE "app"."mentor_request_status" AS ENUM('requested', 'accepted', 'declined', 'withdrawn', 'expired');--> statement-breakpoint
ALTER TYPE "app"."notification_type" ADD VALUE 'mentor_request_received';--> statement-breakpoint
ALTER TYPE "app"."notification_type" ADD VALUE 'mentor_request_decided';--> statement-breakpoint
ALTER TYPE "app"."platform_role" ADD VALUE 'faculty';--> statement-breakpoint
ALTER TYPE "app"."enquiry_topic" ADD VALUE 'referral';--> statement-breakpoint
ALTER TYPE "app"."community_connection_closed_reason" ADD VALUE 'consent_withdrawn';--> statement-breakpoint
CREATE TABLE "app"."mentor_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"requester_id" text NOT NULL,
	"mentor_user_id" text NOT NULL,
	"mentor_slug" text NOT NULL,
	"need" text DEFAULT '' NOT NULL,
	"message" text NOT NULL,
	"status" "app"."mentor_request_status" DEFAULT 'requested' NOT NULL,
	"response" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"responded_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."users" ADD COLUMN "mentor_review_status" "app"."mentor_review_status";--> statement-breakpoint
ALTER TABLE "app"."users" ADD COLUMN "mentor_reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "app"."users" ADD COLUMN "mentor_reviewed_by" text;--> statement-breakpoint
ALTER TABLE "app"."users" ADD COLUMN "affiliation" "app"."affiliation" DEFAULT 'external' NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."users" ADD COLUMN "affiliation_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "app"."mentor_requests" ADD CONSTRAINT "mentor_requests_requester_id_users_id_fk" FOREIGN KEY ("requester_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."mentor_requests" ADD CONSTRAINT "mentor_requests_mentor_user_id_users_id_fk" FOREIGN KEY ("mentor_user_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mentor_requests_mentor_idx" ON "app"."mentor_requests" USING btree ("mentor_user_id","status");--> statement-breakpoint
CREATE INDEX "mentor_requests_requester_idx" ON "app"."mentor_requests" USING btree ("requester_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "mentor_requests_open_pair_idx" ON "app"."mentor_requests" USING btree ("requester_id","mentor_user_id") WHERE status = 'requested';--> statement-breakpoint
-- Backfill (PM-10): an account whose e-mail address is already verified and ends in kiit.ac.in is KIIT-verified. Everyone else stays external until they say otherwise.
UPDATE "app"."users" SET "affiliation" = 'kiit_verified', "affiliation_updated_at" = now() WHERE "email_verified" IS NOT NULL AND lower("email") ~ '@([a-z0-9-]+[.])*kiit[.]ac[.]in$';
