CREATE TYPE "app"."community_commitment" AS ENUM('full_time', 'part_time', 'exploring');--> statement-breakpoint
CREATE TYPE "app"."community_connection_closed_reason" AS ENUM('blocked', 'reported');--> statement-breakpoint
CREATE TYPE "app"."community_connection_status" AS ENUM('requested', 'accepted', 'declined', 'withdrawn');--> statement-breakpoint
ALTER TYPE "app"."notification_type" ADD VALUE 'community_intro';--> statement-breakpoint
ALTER TYPE "app"."notification_type" ADD VALUE 'community_intro_accepted';--> statement-breakpoint
ALTER TYPE "app"."notification_type" ADD VALUE 'community_message';--> statement-breakpoint
ALTER TYPE "app"."community_report_target" ADD VALUE 'message';--> statement-breakpoint
CREATE TABLE "app"."community_connections" (
	"id" text PRIMARY KEY NOT NULL,
	"requester_id" text NOT NULL,
	"recipient_id" text NOT NULL,
	"status" "app"."community_connection_status" DEFAULT 'requested' NOT NULL,
	"note" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"responded_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"closed_reason" "app"."community_connection_closed_reason",
	"last_message_at" timestamp with time zone,
	"requester_read_at" timestamp with time zone,
	"recipient_read_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "app"."community_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"connection_id" text NOT NULL,
	"sender_id" text,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."community_member_state" ADD COLUMN "building" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."community_member_state" ADD COLUMN "looking_for" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."community_member_state" ADD COLUMN "commitment" "app"."community_commitment";--> statement-breakpoint
ALTER TABLE "app"."community_member_state" ADD COLUMN "areas" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."community_connections" ADD CONSTRAINT "community_connections_requester_id_users_id_fk" FOREIGN KEY ("requester_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."community_connections" ADD CONSTRAINT "community_connections_recipient_id_users_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."community_messages" ADD CONSTRAINT "community_messages_connection_id_community_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "app"."community_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."community_messages" ADD CONSTRAINT "community_messages_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "community_connections_pair_idx" ON "app"."community_connections" USING btree (least("requester_id", "recipient_id"),greatest("requester_id", "recipient_id"));--> statement-breakpoint
CREATE INDEX "community_connections_recipient_idx" ON "app"."community_connections" USING btree ("recipient_id","status");--> statement-breakpoint
CREATE INDEX "community_connections_requester_idx" ON "app"."community_connections" USING btree ("requester_id","status");--> statement-breakpoint
CREATE INDEX "community_messages_thread_idx" ON "app"."community_messages" USING btree ("connection_id","created_at","id");