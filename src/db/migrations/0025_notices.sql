CREATE TYPE "app"."notice_audience" AS ENUM('all_students', 'room', 'selected', 'event', 'hackathon');--> statement-breakpoint
CREATE TYPE "app"."notice_status" AS ENUM('draft', 'sent');--> statement-breakpoint
ALTER TYPE "app"."notification_type" ADD VALUE 'notice';--> statement-breakpoint
CREATE TABLE "app"."notice_recipients" (
	"notice_id" text NOT NULL,
	"user_id" text NOT NULL,
	CONSTRAINT "notice_recipients_notice_id_user_id_pk" PRIMARY KEY("notice_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "app"."notices" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"audience" "app"."notice_audience" NOT NULL,
	"audience_ref" text,
	"audience_emails" text[] DEFAULT '{}'::text[] NOT NULL,
	"send_email" boolean DEFAULT true NOT NULL,
	"status" "app"."notice_status" DEFAULT 'draft' NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	"sent_by" text,
	"recipient_count" integer DEFAULT 0 NOT NULL,
	"skipped_count" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."notice_recipients" ADD CONSTRAINT "notice_recipients_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "app"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."notice_recipients" ADD CONSTRAINT "notice_recipients_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."notices" ADD CONSTRAINT "notices_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."notices" ADD CONSTRAINT "notices_sent_by_users_id_fk" FOREIGN KEY ("sent_by") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notice_recipients_user_idx" ON "app"."notice_recipients" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "notices_status_created_idx" ON "app"."notices" USING btree ("status","created_at");