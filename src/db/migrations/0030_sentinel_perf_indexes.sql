CREATE INDEX IF NOT EXISTS "audit_logs_created_idx" ON "app"."audit_logs" USING btree ("created_at" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_logs_entity_latest_idx" ON "app"."audit_logs" USING btree ("entity_type","entity_id","created_at" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_logs_actor_created_idx" ON "app"."audit_logs" USING btree ("actor_user_id","created_at" DESC);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "applications_status_submitted_idx" ON "app"."applications" USING btree ("status","submitted_at" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "users_active_created_idx" ON "app"."users" USING btree ("is_active","created_at" DESC,"id" DESC);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "community_member_state_consent_idx" ON "app"."community_member_state" USING btree ("consent_at","last_seen_at") WHERE ("consent_at" IS NOT NULL);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lab_bookings_lab_status_starts_idx" ON "app"."lab_bookings" USING btree ("lab_id","status","starts_at");
