ALTER TABLE "project_quote" ADD COLUMN "producer_decision_viewed_at" timestamp with time zone;--> statement-breakpoint
-- Spec 0089 AC-11: decyzje podjęte przed wdrożeniem nie pokazują się jako akcje na pulpicie.
UPDATE "project_quote" SET "producer_decision_viewed_at" = now()
WHERE "status" IN ('accepted', 'rejected') AND "producer_decision_viewed_at" IS NULL;
