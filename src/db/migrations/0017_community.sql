CREATE TYPE "app"."community_post_status" AS ENUM('visible', 'hidden', 'removed');--> statement-breakpoint
CREATE TYPE "app"."community_reaction_kind" AS ENUM('helpful', 'inspiring', 'same', 'congrats');--> statement-breakpoint
CREATE TYPE "app"."community_report_reason" AS ENUM('spam', 'harassment', 'unsafe', 'impersonation', 'other');--> statement-breakpoint
CREATE TYPE "app"."community_report_status" AS ENUM('open', 'actioned', 'dismissed');--> statement-breakpoint
CREATE TYPE "app"."community_report_target" AS ENUM('post', 'user');--> statement-breakpoint
ALTER TYPE "app"."notification_type" ADD VALUE 'community_reply';--> statement-breakpoint
ALTER TYPE "app"."notification_type" ADD VALUE 'community_report_outcome';--> statement-breakpoint
ALTER TYPE "app"."notification_type" ADD VALUE 'community_warning';--> statement-breakpoint
CREATE TABLE "app"."community_blocks" (
	"blocker_id" text NOT NULL,
	"blocked_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "community_blocks_blocker_id_blocked_id_pk" PRIMARY KEY("blocker_id","blocked_id")
);
--> statement-breakpoint
CREATE TABLE "app"."community_channels" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "community_channels_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "app"."community_member_state" (
	"user_id" text PRIMARY KEY NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_18_at" timestamp with time zone NOT NULL,
	"consent_at" timestamp with time zone,
	"muted_until" timestamp with time zone,
	"suspended_until" timestamp with time zone,
	"strike_count" integer DEFAULT 0 NOT NULL,
	"last_seen_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "app"."community_posts" (
	"id" text PRIMARY KEY NOT NULL,
	"channel_id" text NOT NULL,
	"author_id" text,
	"title" text,
	"body" text NOT NULL,
	"parent_id" text,
	"root_id" text,
	"status" "app"."community_post_status" DEFAULT 'visible' NOT NULL,
	"pinned_at" timestamp with time zone,
	"edited_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."community_reactions" (
	"post_id" text NOT NULL,
	"user_id" text NOT NULL,
	"kind" "app"."community_reaction_kind" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "community_reactions_post_id_user_id_kind_pk" PRIMARY KEY("post_id","user_id","kind")
);
--> statement-breakpoint
CREATE TABLE "app"."community_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"reporter_id" text,
	"target_type" "app"."community_report_target" NOT NULL,
	"target_id" text NOT NULL,
	"target_user_id" text,
	"reason" "app"."community_report_reason" NOT NULL,
	"note" text,
	"snapshot" jsonb NOT NULL,
	"status" "app"."community_report_status" DEFAULT 'open' NOT NULL,
	"resolution" text,
	"handled_by" text,
	"handled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."community_blocks" ADD CONSTRAINT "community_blocks_blocker_id_users_id_fk" FOREIGN KEY ("blocker_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."community_blocks" ADD CONSTRAINT "community_blocks_blocked_id_users_id_fk" FOREIGN KEY ("blocked_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."community_member_state" ADD CONSTRAINT "community_member_state_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."community_posts" ADD CONSTRAINT "community_posts_channel_id_community_channels_id_fk" FOREIGN KEY ("channel_id") REFERENCES "app"."community_channels"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."community_posts" ADD CONSTRAINT "community_posts_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."community_posts" ADD CONSTRAINT "community_posts_parent_id_community_posts_id_fk" FOREIGN KEY ("parent_id") REFERENCES "app"."community_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."community_posts" ADD CONSTRAINT "community_posts_root_id_community_posts_id_fk" FOREIGN KEY ("root_id") REFERENCES "app"."community_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."community_reactions" ADD CONSTRAINT "community_reactions_post_id_community_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "app"."community_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."community_reactions" ADD CONSTRAINT "community_reactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."community_reports" ADD CONSTRAINT "community_reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."community_reports" ADD CONSTRAINT "community_reports_target_user_id_users_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."community_reports" ADD CONSTRAINT "community_reports_handled_by_users_id_fk" FOREIGN KEY ("handled_by") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "community_blocks_blocked_idx" ON "app"."community_blocks" USING btree ("blocked_id");--> statement-breakpoint
CREATE INDEX "community_posts_channel_created_idx" ON "app"."community_posts" USING btree ("channel_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "community_posts_root_created_idx" ON "app"."community_posts" USING btree ("root_id","created_at");--> statement-breakpoint
CREATE INDEX "community_posts_author_created_idx" ON "app"."community_posts" USING btree ("author_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "community_reports_status_created_idx" ON "app"."community_reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "community_reports_target_idx" ON "app"."community_reports" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "community_reports_open_once_idx" ON "app"."community_reports" USING btree ("reporter_id","target_type","target_id") WHERE "status" = 'open';--> statement-breakpoint
-- The six starting channels. Staff may rename or archive them later; the seed script keeps them present too.
INSERT INTO "app"."community_channels" ("id", "slug", "name", "description", "position") VALUES
  (gen_random_uuid()::text, 'introductions', 'Introductions', 'Say who you are, what you are building and what you need.', 1),
  (gen_random_uuid()::text, 'show-and-tell', 'Show and tell', 'Share something you made or shipped, however small.', 2),
  (gen_random_uuid()::text, 'ask-the-community', 'Ask the community', 'Ask a question. Say what you have already tried.', 3),
  (gen_random_uuid()::text, 'cofounders-and-teammates', 'Cofounders and teammates', 'Find people to build with, or offer your skills.', 4),
  (gen_random_uuid()::text, 'opportunities-and-events', 'Opportunities and events', 'Hackathons, grants, programmes and meetups worth knowing about.', 5),
  (gen_random_uuid()::text, 'meta', 'Meta', 'How this community works, and how to make it better.', 6)
ON CONFLICT ("slug") DO NOTHING;