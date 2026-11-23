CREATE TABLE "support_ticket" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"user_id" text,
	"actor_kind" text NOT NULL,
	"contact_email" text NOT NULL,
	"category" text NOT NULL,
	"description" text NOT NULL,
	"page_path" text,
	"error_id" text,
	"user_agent" text,
	"locale" text NOT NULL,
	"ip_hash" text,
	"status" text DEFAULT 'new' NOT NULL,
	"admin_note" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "support_ticket_actor_kind" CHECK ("support_ticket"."actor_kind" IN ('producer', 'client', 'guest')),
	CONSTRAINT "support_ticket_category" CHECK ("support_ticket"."category" IN ('login', 'products', 'orders_offers', 'profile_verification', 'inquiries', 'offers_comparison', 'company_verification', 'files', 'other')),
	CONSTRAINT "support_ticket_description_length" CHECK (char_length("support_ticket"."description") BETWEEN 10 AND 4000),
	CONSTRAINT "support_ticket_page_path_length" CHECK ("support_ticket"."page_path" IS NULL OR char_length("support_ticket"."page_path") <= 500),
	CONSTRAINT "support_ticket_error_id_length" CHECK ("support_ticket"."error_id" IS NULL OR char_length("support_ticket"."error_id") <= 100),
	CONSTRAINT "support_ticket_user_agent_length" CHECK ("support_ticket"."user_agent" IS NULL OR char_length("support_ticket"."user_agent") <= 500),
	CONSTRAINT "support_ticket_locale" CHECK ("support_ticket"."locale" IN ('pl', 'en', 'de', 'nl')),
	CONSTRAINT "support_ticket_status" CHECK ("support_ticket"."status" IN ('new', 'in_progress', 'resolved'))
);
--> statement-breakpoint
CREATE TABLE "support_ticket_attachment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticket_id" uuid NOT NULL,
	"r2_key" text NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"purged_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "support_ticket_attachment_mime" CHECK ("support_ticket_attachment"."mime_type" IN ('image/jpeg', 'image/png', 'image/webp')),
	CONSTRAINT "support_ticket_attachment_size" CHECK ("support_ticket_attachment"."size_bytes" BETWEEN 1 AND 5242880)
);
--> statement-breakpoint
ALTER TABLE "upload_intent" DROP CONSTRAINT "upload_intent_purpose";--> statement-breakpoint
ALTER TABLE "upload_intent" DROP CONSTRAINT "upload_intent_target";--> statement-breakpoint
ALTER TABLE "upload_intent" ADD COLUMN "support_ticket_id" uuid;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "onboarding_guide_hidden_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "welcome_email_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "support_ticket" ADD CONSTRAINT "support_ticket_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_ticket_attachment" ADD CONSTRAINT "support_ticket_attachment_ticket_id_support_ticket_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."support_ticket"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "support_ticket_reference_idx" ON "support_ticket" USING btree ("reference");--> statement-breakpoint
CREATE INDEX "support_ticket_status_created_idx" ON "support_ticket" USING btree ("status","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "support_ticket_user_created_idx" ON "support_ticket" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "support_ticket_email_created_idx" ON "support_ticket" USING btree ("contact_email","created_at");--> statement-breakpoint
CREATE INDEX "support_ticket_ip_created_idx" ON "support_ticket" USING btree ("ip_hash","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "support_ticket_attachment_r2_key_idx" ON "support_ticket_attachment" USING btree ("r2_key");--> statement-breakpoint
CREATE INDEX "support_ticket_attachment_ticket_idx" ON "support_ticket_attachment" USING btree ("ticket_id");--> statement-breakpoint
ALTER TABLE "upload_intent" ADD CONSTRAINT "upload_intent_support_ticket_id_support_ticket_id_fk" FOREIGN KEY ("support_ticket_id") REFERENCES "public"."support_ticket"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "upload_intent_support_ticket_idx" ON "upload_intent" USING btree ("support_ticket_id") WHERE "upload_intent"."support_ticket_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "upload_intent" ADD CONSTRAINT "upload_intent_purpose" CHECK ("upload_intent"."purpose" IN ('inquiry_attachment', 'project_quote_pdf', 'support_attachment'));--> statement-breakpoint
ALTER TABLE "upload_intent" ADD CONSTRAINT "upload_intent_target" CHECK ((
        "upload_intent"."purpose" = 'inquiry_attachment'
        AND (("upload_intent"."project_request_id" IS NOT NULL)::int + ("upload_intent"."bulk_product_inquiry_id" IS NOT NULL)::int) = 1
        AND "upload_intent"."project_quote_id" IS NULL
        AND "upload_intent"."support_ticket_id" IS NULL
      ) OR (
        "upload_intent"."purpose" = 'project_quote_pdf'
        AND "upload_intent"."project_quote_id" IS NOT NULL
        AND "upload_intent"."project_request_id" IS NULL
        AND "upload_intent"."bulk_product_inquiry_id" IS NULL
        AND "upload_intent"."support_ticket_id" IS NULL
      ) OR (
        "upload_intent"."purpose" = 'support_attachment'
        AND "upload_intent"."support_ticket_id" IS NOT NULL
        AND "upload_intent"."actor_kind" IN ('client', 'producer')
        AND "upload_intent"."actor_user_id" IS NOT NULL
        AND "upload_intent"."project_request_id" IS NULL
        AND "upload_intent"."bulk_product_inquiry_id" IS NULL
        AND "upload_intent"."project_quote_id" IS NULL
      ));