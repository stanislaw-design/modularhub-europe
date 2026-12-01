-- Spec 0095 (kreator wyceny producenta): szkice wycen, rodzaj oferty (form | pdf_only), cel wgrania
-- project_quote_pdf_only. Nowy enum project_quote_kind to CREATE TYPE (nie ADD VALUE), więc jego
-- użycie w tej samej transakcji jest dozwolone.
CREATE TYPE "public"."project_quote_kind" AS ENUM('form', 'pdf_only');--> statement-breakpoint
CREATE TABLE "project_quote_draft" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"producer_id" uuid NOT NULL,
	"project_request_id" uuid,
	"bulk_product_inquiry_id" uuid,
	"variant_key" text DEFAULT '' NOT NULL,
	"base_quote_id" uuid,
	"payload" jsonb NOT NULL,
	"payload_version" smallint DEFAULT 1 NOT NULL,
	"last_step" smallint DEFAULT 1 NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"updated_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_quote_draft_exactly_one_link" CHECK ((("project_quote_draft"."project_request_id" IS NOT NULL)::int + ("project_quote_draft"."bulk_product_inquiry_id" IS NOT NULL)::int) = 1),
	CONSTRAINT "project_quote_draft_product_inquiry_no_variant" CHECK ("project_quote_draft"."bulk_product_inquiry_id" IS NULL OR "project_quote_draft"."variant_key" = ''),
	CONSTRAINT "project_quote_draft_last_step" CHECK ("project_quote_draft"."last_step" BETWEEN 1 AND 5)
);
--> statement-breakpoint
ALTER TABLE "upload_intent" DROP CONSTRAINT "upload_intent_purpose";--> statement-breakpoint
ALTER TABLE "upload_intent" DROP CONSTRAINT "upload_intent_target";--> statement-breakpoint
ALTER TABLE "project_quote" ADD COLUMN "kind" "project_quote_kind" DEFAULT 'form' NOT NULL;--> statement-breakpoint
ALTER TABLE "project_quote_draft" ADD CONSTRAINT "project_quote_draft_producer_id_producer_id_fk" FOREIGN KEY ("producer_id") REFERENCES "public"."producer"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_quote_draft" ADD CONSTRAINT "project_quote_draft_project_request_id_project_request_id_fk" FOREIGN KEY ("project_request_id") REFERENCES "public"."project_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_quote_draft" ADD CONSTRAINT "project_quote_draft_bulk_product_inquiry_id_bulk_product_inquiry_id_fk" FOREIGN KEY ("bulk_product_inquiry_id") REFERENCES "public"."bulk_product_inquiry"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_quote_draft" ADD CONSTRAINT "project_quote_draft_base_quote_id_project_quote_id_fk" FOREIGN KEY ("base_quote_id") REFERENCES "public"."project_quote"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_quote_draft" ADD CONSTRAINT "project_quote_draft_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "project_quote_draft_per_request" ON "project_quote_draft" USING btree ("producer_id","project_request_id","variant_key") WHERE "project_quote_draft"."project_request_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "project_quote_draft_per_product_inquiry" ON "project_quote_draft" USING btree ("producer_id","bulk_product_inquiry_id") WHERE "project_quote_draft"."bulk_product_inquiry_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "project_quote_draft_producer_idx" ON "project_quote_draft" USING btree ("producer_id","updated_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "project_quote" ADD CONSTRAINT "project_quote_form_has_price" CHECK ("project_quote"."kind" = 'pdf_only' OR "project_quote"."total_price_cents" IS NOT NULL);--> statement-breakpoint
-- Spec 0095: NOT NULL zdjęte dopiero po CHECK, więc oferta z formularza ani przez chwilę nie może być bez ceny.
ALTER TABLE "project_quote" ALTER COLUMN "total_price_cents" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "upload_intent" ADD CONSTRAINT "upload_intent_purpose" CHECK ("upload_intent"."purpose" IN ('inquiry_attachment', 'project_quote_pdf', 'support_attachment', 'project_quote_pdf_only'));--> statement-breakpoint
ALTER TABLE "upload_intent" ADD CONSTRAINT "upload_intent_target" CHECK ((
        "upload_intent"."purpose" = 'inquiry_attachment'
        AND (("upload_intent"."project_request_id" IS NOT NULL)::int + ("upload_intent"."bulk_product_inquiry_id" IS NOT NULL)::int + ("upload_intent"."project_request_group_id" IS NOT NULL)::int) = 1
        AND "upload_intent"."project_quote_id" IS NULL
        AND "upload_intent"."support_ticket_id" IS NULL
      ) OR (
        "upload_intent"."purpose" = 'project_quote_pdf'
        AND "upload_intent"."project_quote_id" IS NOT NULL
        AND "upload_intent"."project_request_id" IS NULL
        AND "upload_intent"."bulk_product_inquiry_id" IS NULL
        AND "upload_intent"."project_request_group_id" IS NULL
        AND "upload_intent"."support_ticket_id" IS NULL
      ) OR (
        "upload_intent"."purpose" = 'support_attachment'
        AND "upload_intent"."support_ticket_id" IS NOT NULL
        AND "upload_intent"."actor_kind" IN ('client', 'producer')
        AND "upload_intent"."actor_user_id" IS NOT NULL
        AND "upload_intent"."project_request_id" IS NULL
        AND "upload_intent"."bulk_product_inquiry_id" IS NULL
        AND "upload_intent"."project_request_group_id" IS NULL
        AND "upload_intent"."project_quote_id" IS NULL
      ) OR (
        "upload_intent"."purpose" = 'project_quote_pdf_only'
        AND (("upload_intent"."project_request_id" IS NOT NULL)::int + ("upload_intent"."bulk_product_inquiry_id" IS NOT NULL)::int) = 1
        AND "upload_intent"."project_quote_id" IS NULL
        AND "upload_intent"."project_request_group_id" IS NULL
        AND "upload_intent"."support_ticket_id" IS NULL
        AND "upload_intent"."actor_kind" = 'producer'
      ));--> statement-breakpoint

-- Spec 0095 AC-14: szkic znika, gdy zapytanie przestaje przyjmować oferty przez zapis w bazie.
-- Lista ('open', 'quoted', 'published') to PRODUCER_VISIBLE_STATUSES z lib/project-request-statuses.ts;
-- lib/quote-draft.test.ts porównuje obie. platform_marked_quote_id celowo nie uruchamia triggera.
CREATE OR REPLACE FUNCTION delete_quote_drafts_on_request_close() RETURNS trigger AS $$
BEGIN
  IF NEW."status" NOT IN ('open', 'quoted', 'published') OR NEW."selected_quote_id" IS NOT NULL THEN
    DELETE FROM "project_quote_draft" WHERE "project_request_id" = NEW."id";
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "delete_quote_drafts_on_request_close"
  AFTER UPDATE OF "status", "selected_quote_id" ON "project_request"
  FOR EACH ROW EXECUTE FUNCTION delete_quote_drafts_on_request_close();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION delete_quote_drafts_on_product_inquiry_close() RETURNS trigger AS $$
BEGIN
  IF NEW."status" NOT IN ('open', 'quoted', 'published') OR NEW."selected_quote_id" IS NOT NULL THEN
    DELETE FROM "project_quote_draft" WHERE "bulk_product_inquiry_id" = NEW."id";
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "delete_quote_drafts_on_product_inquiry_close"
  AFTER UPDATE OF "status", "selected_quote_id" ON "bulk_product_inquiry"
  FOR EACH ROW EXECUTE FUNCTION delete_quote_drafts_on_product_inquiry_close();
