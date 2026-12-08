CREATE TABLE "app"."ai_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"provider" text DEFAULT 'anthropic' NOT NULL,
	"model" text NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"api_key_cipher" text,
	"key_hint" text,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."hackathon_ai_reviews" (
	"id" text PRIMARY KEY NOT NULL,
	"submission_id" text NOT NULL,
	"hackathon_id" text NOT NULL,
	"model" text NOT NULL,
	"scores" jsonb NOT NULL,
	"summary" text NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."ai_settings" ADD CONSTRAINT "ai_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."hackathon_ai_reviews" ADD CONSTRAINT "hackathon_ai_reviews_submission_id_hackathon_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "app"."hackathon_submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."hackathon_ai_reviews" ADD CONSTRAINT "hackathon_ai_reviews_hackathon_id_hackathon_events_id_fk" FOREIGN KEY ("hackathon_id") REFERENCES "app"."hackathon_events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."hackathon_ai_reviews" ADD CONSTRAINT "hackathon_ai_reviews_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "hackathon_ai_reviews_submission_idx" ON "app"."hackathon_ai_reviews" USING btree ("submission_id");--> statement-breakpoint
CREATE INDEX "hackathon_ai_reviews_hackathon_idx" ON "app"."hackathon_ai_reviews" USING btree ("hackathon_id");