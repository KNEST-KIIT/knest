CREATE TYPE "app"."venture_stage" AS ENUM('idea', 'building', 'launched');--> statement-breakpoint
CREATE TYPE "app"."venture_status" AS ENUM('draft', 'published', 'unpublished');--> statement-breakpoint
CREATE TYPE "app"."venture_template" AS ENUM('info', 'releasing_soon', 'contact');--> statement-breakpoint
CREATE TABLE "app"."public_profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"handle" text NOT NULL,
	"headline" text DEFAULT '' NOT NULL,
	"about" text DEFAULT '' NOT NULL,
	"github_url" text,
	"is_published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."ventures" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"tagline" text DEFAULT '' NOT NULL,
	"story" text DEFAULT '' NOT NULL,
	"stage" "app"."venture_stage" DEFAULT 'idea' NOT NULL,
	"template" "app"."venture_template" DEFAULT 'info' NOT NULL,
	"website_url" text,
	"contact_email" text,
	"launch_on" date,
	"status" "app"."venture_status" DEFAULT 'draft' NOT NULL,
	"published_at" timestamp with time zone,
	"moderation_reason" text,
	"moderated_by" text,
	"moderated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."public_profiles" ADD CONSTRAINT "public_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."ventures" ADD CONSTRAINT "ventures_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."ventures" ADD CONSTRAINT "ventures_moderated_by_users_id_fk" FOREIGN KEY ("moderated_by") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "public_profiles_handle_unique" ON "app"."public_profiles" USING btree (lower("handle"));--> statement-breakpoint
CREATE UNIQUE INDEX "ventures_slug_unique" ON "app"."ventures" USING btree (lower("slug"));--> statement-breakpoint
CREATE INDEX "ventures_owner_idx" ON "app"."ventures" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "ventures_status_idx" ON "app"."ventures" USING btree ("status","published_at");