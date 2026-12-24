-- Ties each queued notice email to its notice, so the notice page can say how many were sent, are waiting or failed.
-- Additive: older rows and every non-notice message leave it empty.
ALTER TABLE "app"."email_outbox" ADD COLUMN IF NOT EXISTS "notice_id" text;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "email_outbox_notice_idx" ON "app"."email_outbox" USING btree ("notice_id");
