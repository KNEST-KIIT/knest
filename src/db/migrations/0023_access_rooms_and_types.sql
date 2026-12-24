CREATE TABLE "app"."access_level_rooms" (
	"level_id" text NOT NULL,
	"room_id" text NOT NULL,
	CONSTRAINT "access_level_rooms_level_id_room_id_pk" PRIMARY KEY("level_id","room_id")
);
--> statement-breakpoint
CREATE TABLE "app"."access_levels" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"summary" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."access_rooms" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."student_access" (
	"user_id" text PRIMARY KEY NOT NULL,
	"level_id" text NOT NULL,
	"assigned_by" text,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."access_level_rooms" ADD CONSTRAINT "access_level_rooms_level_id_access_levels_id_fk" FOREIGN KEY ("level_id") REFERENCES "app"."access_levels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."access_level_rooms" ADD CONSTRAINT "access_level_rooms_room_id_access_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "app"."access_rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."access_levels" ADD CONSTRAINT "access_levels_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."access_rooms" ADD CONSTRAINT "access_rooms_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."student_access" ADD CONSTRAINT "student_access_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."student_access" ADD CONSTRAINT "student_access_level_id_access_levels_id_fk" FOREIGN KEY ("level_id") REFERENCES "app"."access_levels"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."student_access" ADD CONSTRAINT "student_access_assigned_by_users_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "access_level_rooms_room_idx" ON "app"."access_level_rooms" USING btree ("room_id");--> statement-breakpoint
CREATE UNIQUE INDEX "access_levels_name_unique" ON "app"."access_levels" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "access_rooms_name_unique" ON "app"."access_rooms" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "student_access_level_idx" ON "app"."student_access" USING btree ("level_id");