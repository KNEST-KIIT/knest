ALTER TABLE "app"."access_levels" ADD COLUMN "perks" text[] DEFAULT '{}'::text[] NOT NULL;
--> statement-breakpoint
-- The five incubation rooms named in the stakeholder spec. Names and order only: the admin writes each room's summary and perks. Safe to run twice.
INSERT INTO "app"."access_levels" ("id", "name", "sort_order")
SELECT gen_random_uuid()::text, v.name, v.ord
FROM (VALUES ('Ideation', 1), ('Ignition', 2), ('Liftoff', 3), ('Propulsion', 4), ('Momentum', 5)) AS v(name, ord)
ON CONFLICT DO NOTHING;
