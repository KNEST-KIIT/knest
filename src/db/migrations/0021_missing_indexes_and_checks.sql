-- Agent 4 / war room 2026-12-04, backend BE-06, BE-19, BE-22. Additive only: indexes the audit found missing and
-- four integrity rules that were enforced only in application code. Every statement is idempotent.
--
-- Plain CREATE INDEX (not CONCURRENTLY) because the migrator runs one transaction and every table here is small at
-- launch. Once analytics_events, audit_logs or notifications are large, add any further index to them in a separate
-- migration with CREATE INDEX CONCURRENTLY and SET lock_timeout = '5s' (BE-23).
--
-- Not mirrored in src/db/schema/*.ts on purpose: drizzle-kit would otherwise want a snapshot for 0021, which cannot be
-- generated until 0019 and 0020 (other branches) are merged. Run `pnpm drizzle-kit generate` after the merge; it must
-- report no changes. The indexes below live in the database only.

-- BE-06: capacity counts and the public event page filter by event alone; the unique index leads with user_id.
CREATE INDEX IF NOT EXISTS "event_registrations_event_idx" ON "app"."event_registrations" ("event_id");--> statement-breakpoint

-- BE-19: foreign keys with no covering index (cascades, anonymisation and listings scan these).
CREATE INDEX IF NOT EXISTS "community_posts_parent_idx" ON "app"."community_posts" ("parent_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "community_reactions_user_idx" ON "app"."community_reactions" ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "community_reports_reporter_idx" ON "app"."community_reports" ("reporter_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "community_reports_target_user_idx" ON "app"."community_reports" ("target_user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "community_reports_handled_by_idx" ON "app"."community_reports" ("handled_by");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "community_messages_sender_idx" ON "app"."community_messages" ("sender_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_logs_actor_idx" ON "app"."audit_logs" ("actor_user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_logs_created_idx" ON "app"."audit_logs" ("created_at" DESC);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notifications_user_created_idx" ON "app"."notifications" ("user_id", "created_at" DESC);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notifications_application_idx" ON "app"."notifications" ("application_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hackathon_team_members_user_idx" ON "app"."hackathon_team_members" ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hackathon_registrations_user_idx" ON "app"."hackathon_registrations" ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hackathon_teams_leader_idx" ON "app"."hackathon_teams" ("leader_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hackathon_announcements_author_idx" ON "app"."hackathon_announcements" ("author_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hackathon_events_organizer_idx" ON "app"."hackathon_events" ("organizer_id");--> statement-breakpoint

-- BE-03, BE-19: the activation count is an EXISTS on (event, user_id); the others serve time windows and sessions.
CREATE INDEX IF NOT EXISTS "analytics_events_event_user_idx" ON "app"."analytics_events" ("event", "user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "analytics_events_created_idx" ON "app"."analytics_events" ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "analytics_events_session_idx" ON "app"."analytics_events" ("session_id");--> statement-breakpoint

-- BE-19: the community home reads the newest visible root posts and the pinned prompt.
CREATE INDEX IF NOT EXISTS "community_posts_recent_roots_idx" ON "app"."community_posts" ("created_at" DESC) WHERE "parent_id" IS NULL AND "status" = 'visible';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "community_posts_pinned_idx" ON "app"."community_posts" ("pinned_at") WHERE "pinned_at" IS NOT NULL;--> statement-breakpoint

-- BE-22: integrity rules that lived only in application code. NOT VALID first, then VALIDATE, so a failure names the
-- constraint; each is skipped when it already exists.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'hackathon_scores_score_range') THEN
    ALTER TABLE "app"."hackathon_scores" ADD CONSTRAINT "hackathon_scores_score_range" CHECK ("score" BETWEEN 1 AND 10) NOT VALID;
    ALTER TABLE "app"."hackathon_scores" VALIDATE CONSTRAINT "hackathon_scores_score_range";
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'hackathon_events_team_size_order') THEN
    ALTER TABLE "app"."hackathon_events" ADD CONSTRAINT "hackathon_events_team_size_order" CHECK ("min_team_size" <= "max_team_size") NOT VALID;
    ALTER TABLE "app"."hackathon_events" VALIDATE CONSTRAINT "hackathon_events_team_size_order";
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'community_connections_not_self') THEN
    ALTER TABLE "app"."community_connections" ADD CONSTRAINT "community_connections_not_self" CHECK ("requester_id" <> "recipient_id") NOT VALID;
    ALTER TABLE "app"."community_connections" VALIDATE CONSTRAINT "community_connections_not_self";
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'community_member_state_strikes_nonnegative') THEN
    ALTER TABLE "app"."community_member_state" ADD CONSTRAINT "community_member_state_strikes_nonnegative" CHECK ("strike_count" >= 0) NOT VALID;
    ALTER TABLE "app"."community_member_state" VALIDATE CONSTRAINT "community_member_state_strikes_nonnegative";
  END IF;
END
$$;
