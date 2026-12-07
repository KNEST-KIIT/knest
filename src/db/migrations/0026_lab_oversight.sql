CREATE TYPE "app"."lab_message_kind" AS ENUM('reminder', 'warning');--> statement-breakpoint
CREATE TABLE "app"."lab_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"lab_id" text NOT NULL,
	"kind" "app"."lab_message_kind" NOT NULL,
	"message" text NOT NULL,
	"sent_by" text,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"recipient_count" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."lab_staff_invites" (
	"id" text PRIMARY KEY NOT NULL,
	"lab_id" text NOT NULL,
	"email" text NOT NULL,
	"role" "app"."lab_staff_role" NOT NULL,
	"token_hash" text NOT NULL,
	"invited_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"last_sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"accepted_at" timestamp with time zone,
	"accepted_by" text,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "lab_staff_invites_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "app"."lab_tasks" (
	"id" text PRIMARY KEY NOT NULL,
	"lab_id" text NOT NULL,
	"title" text NOT NULL,
	"details" text,
	"due_on" date,
	"assigned_to" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"done_at" timestamp with time zone,
	"done_by" text
);
--> statement-breakpoint
ALTER TABLE "app"."lab_messages" ADD CONSTRAINT "lab_messages_lab_id_labs_id_fk" FOREIGN KEY ("lab_id") REFERENCES "app"."labs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."lab_messages" ADD CONSTRAINT "lab_messages_sent_by_users_id_fk" FOREIGN KEY ("sent_by") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."lab_staff_invites" ADD CONSTRAINT "lab_staff_invites_lab_id_labs_id_fk" FOREIGN KEY ("lab_id") REFERENCES "app"."labs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."lab_staff_invites" ADD CONSTRAINT "lab_staff_invites_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "app"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."lab_staff_invites" ADD CONSTRAINT "lab_staff_invites_accepted_by_users_id_fk" FOREIGN KEY ("accepted_by") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."lab_tasks" ADD CONSTRAINT "lab_tasks_lab_id_labs_id_fk" FOREIGN KEY ("lab_id") REFERENCES "app"."labs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."lab_tasks" ADD CONSTRAINT "lab_tasks_assigned_to_users_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."lab_tasks" ADD CONSTRAINT "lab_tasks_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."lab_tasks" ADD CONSTRAINT "lab_tasks_done_by_users_id_fk" FOREIGN KEY ("done_by") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lab_messages_lab_idx" ON "app"."lab_messages" USING btree ("lab_id","sent_at");--> statement-breakpoint
CREATE UNIQUE INDEX "lab_staff_invites_one_open_idx" ON "app"."lab_staff_invites" USING btree ("lab_id","email") WHERE "app"."lab_staff_invites"."accepted_at" is null and "app"."lab_staff_invites"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "lab_staff_invites_lab_idx" ON "app"."lab_staff_invites" USING btree ("lab_id");--> statement-breakpoint
CREATE INDEX "lab_tasks_lab_open_idx" ON "app"."lab_tasks" USING btree ("lab_id","done_at");