ALTER TYPE "public"."bulk_request_status" ADD VALUE 'pending_review';--> statement-breakpoint
ALTER TABLE "project_request" ADD COLUMN "approved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "project_request" ADD COLUMN "review_note" text;--> statement-breakpoint
ALTER TABLE "project_request" ADD COLUMN "held_for_review" boolean DEFAULT false NOT NULL;