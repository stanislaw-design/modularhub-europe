ALTER TABLE "project_request" ADD COLUMN "site_scope" jsonb;--> statement-breakpoint
ALTER TABLE "project_request_group" ADD COLUMN "site_scope" jsonb;--> statement-breakpoint
ALTER TABLE "project_request" ADD CONSTRAINT "project_request_site_scope_shape" CHECK ("project_request"."site_scope" IS NULL OR jsonb_typeof("project_request"."site_scope") = 'object');--> statement-breakpoint
ALTER TABLE "project_request_group" ADD CONSTRAINT "project_request_group_site_scope_shape" CHECK ("project_request_group"."site_scope" IS NULL OR jsonb_typeof("project_request_group"."site_scope") = 'object');