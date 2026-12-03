CREATE TYPE "public"."attachment_label" AS ENUM('interior', 'facade', 'layout', 'materials', 'site', 'other');--> statement-breakpoint
CREATE TABLE "project_request_group" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contact_name" text NOT NULL,
	"contact_email" text NOT NULL,
	"contact_phone" text,
	"contact_locale" text DEFAULT 'pl' NOT NULL,
	"country_code" text NOT NULL,
	"location_detail" text,
	"project_type" "project_type" NOT NULL,
	"start_window_from" date,
	"start_window_to" date,
	"delivery_window_from" date,
	"delivery_window_to" date,
	"intended_use" "intended_use",
	"intended_use_months" integer,
	"floor_area_m2_min" real,
	"floor_area_m2_max" real,
	"completion_standard" "completion_standard",
	"extras_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_request_group_contact_locale" CHECK ("project_request_group"."contact_locale" IN ('pl', 'en', 'de', 'nl')),
	CONSTRAINT "project_request_group_intended_use_months" CHECK ("project_request_group"."intended_use_months" IS NULL OR ("project_request_group"."intended_use_months" BETWEEN 1 AND 11 AND "project_request_group"."intended_use" = 'seasonal')),
	CONSTRAINT "project_request_group_start_window_order" CHECK ("project_request_group"."start_window_from" IS NULL OR "project_request_group"."start_window_to" IS NULL OR "project_request_group"."start_window_to" >= "project_request_group"."start_window_from"),
	CONSTRAINT "project_request_group_delivery_window_order" CHECK ("project_request_group"."delivery_window_from" IS NULL OR "project_request_group"."delivery_window_to" IS NULL OR "project_request_group"."delivery_window_to" >= "project_request_group"."delivery_window_from")
);
--> statement-breakpoint
ALTER TABLE "inquiry_attachment" DROP CONSTRAINT "inquiry_attachment_exactly_one_link";--> statement-breakpoint
ALTER TABLE "upload_intent" DROP CONSTRAINT "upload_intent_target";--> statement-breakpoint
ALTER TABLE "inquiry_attachment" ADD COLUMN "project_request_group_id" uuid;--> statement-breakpoint
ALTER TABLE "inquiry_attachment" ADD COLUMN "label" "attachment_label";--> statement-breakpoint
ALTER TABLE "inquiry_attachment" ADD COLUMN "caption" text;--> statement-breakpoint
ALTER TABLE "project_request" ADD COLUMN "group_id" uuid;--> statement-breakpoint
ALTER TABLE "project_request" ADD COLUMN "position_index" smallint;--> statement-breakpoint
ALTER TABLE "project_request" ADD COLUMN "inspiration_product_id" uuid;--> statement-breakpoint
ALTER TABLE "project_request" ADD COLUMN "inspiration_name" text;--> statement-breakpoint
ALTER TABLE "project_request" ADD COLUMN "inspiration_image_url" text;--> statement-breakpoint
ALTER TABLE "project_request" ADD COLUMN "position_note" text;--> statement-breakpoint
ALTER TABLE "upload_intent" ADD COLUMN "project_request_group_id" uuid;--> statement-breakpoint
ALTER TABLE "project_request_group" ADD CONSTRAINT "project_request_group_country_code_country_code_fk" FOREIGN KEY ("country_code") REFERENCES "public"."country"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_request_group_contact_email_idx" ON "project_request_group" USING btree ("contact_email");--> statement-breakpoint
ALTER TABLE "inquiry_attachment" ADD CONSTRAINT "inquiry_attachment_project_request_group_id_project_request_group_id_fk" FOREIGN KEY ("project_request_group_id") REFERENCES "public"."project_request_group"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_request" ADD CONSTRAINT "project_request_group_id_project_request_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."project_request_group"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_request" ADD CONSTRAINT "project_request_inspiration_product_id_product_id_fk" FOREIGN KEY ("inspiration_product_id") REFERENCES "public"."product"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "upload_intent" ADD CONSTRAINT "upload_intent_project_request_group_id_project_request_group_id_fk" FOREIGN KEY ("project_request_group_id") REFERENCES "public"."project_request_group"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "inquiry_attachment_project_request_group_idx" ON "inquiry_attachment" USING btree ("project_request_group_id") WHERE "inquiry_attachment"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "project_request_group_position_idx" ON "project_request" USING btree ("group_id","position_index") WHERE "project_request"."group_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "project_request_group_id_idx" ON "project_request" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "upload_intent_project_request_group_idx" ON "upload_intent" USING btree ("project_request_group_id") WHERE "upload_intent"."project_request_group_id" IS NOT NULL AND "upload_intent"."consumed_at" IS NULL AND "upload_intent"."purged_at" IS NULL;--> statement-breakpoint
ALTER TABLE "inquiry_attachment" ADD CONSTRAINT "inquiry_attachment_caption_length" CHECK ("inquiry_attachment"."caption" IS NULL OR char_length("inquiry_attachment"."caption") <= 200);--> statement-breakpoint
ALTER TABLE "inquiry_attachment" ADD CONSTRAINT "inquiry_attachment_exactly_one_link" CHECK ((("inquiry_attachment"."project_request_id" IS NOT NULL)::int + ("inquiry_attachment"."bulk_product_inquiry_id" IS NOT NULL)::int + ("inquiry_attachment"."project_request_group_id" IS NOT NULL)::int) = 1);--> statement-breakpoint
ALTER TABLE "project_request" ADD CONSTRAINT "project_request_group_position" CHECK (("project_request"."group_id" IS NULL) = ("project_request"."position_index" IS NULL) AND ("project_request"."position_index" IS NULL OR "project_request"."position_index" BETWEEN 1 AND 10));--> statement-breakpoint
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
      ));--> statement-breakpoint

-- Spec 0092, Kawałek 1, zadanie 1: część pisana ręcznie (wyzwalacze poza DSL drizzle-kit,
-- ten sam wzór co drizzle/0014, 0056, 0059 i 0062).

-- 1) Audyt grupy tą samą funkcją co project_request (drizzle/0014).
CREATE TRIGGER project_request_group_audit AFTER INSERT OR UPDATE OR DELETE ON "project_request_group"
  FOR EACH ROW EXECUTE FUNCTION audit_log_capture();
--> statement-breakpoint

-- 2) AC-16: limit aktywnych zapytań na e mail podniesiony z 3 do 15. Reszta funkcji bez zmian
-- względem drizzle/0062 (projekty własne pominięte, blokada doradcza na e mailu, te same statusy).
CREATE OR REPLACE FUNCTION enforce_bulk_request_email_limit() RETURNS trigger AS $$
DECLARE
  open_count integer;
BEGIN
  IF coalesce((to_jsonb(NEW)->>'is_platform_owned')::boolean, false) THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(NEW.contact_email));

  SELECT count(*) INTO open_count FROM (
    SELECT id FROM "project_request" WHERE "contact_email" = NEW.contact_email AND NOT "is_platform_owned" AND "status" IN ('open', 'quoted', 'published')
    UNION ALL
    SELECT id FROM "bulk_product_inquiry" WHERE "contact_email" = NEW.contact_email AND "status" IN ('open', 'quoted', 'published')
  ) combined;

  IF open_count >= 15 THEN
    RAISE EXCEPTION 'bulk_request_email_limit_exceeded' USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint

-- 3) AC-14, AC-26: numer pozycji w grupie nadaje baza, nigdy kod. Blokada doradcza na grupie
-- serializuje dwa równoczesne „dodaj pozycję” (neon-http nie ma transakcji z blokadą po stronie
-- kodu). Liczone są wszystkie zapytania grupy, także zamknięte; przy 10 błąd. W jednym db.batch
-- wiersze wchodzą po kolei, więc kolejność w batchu jest kolejnością pozycji.
CREATE OR REPLACE FUNCTION assign_project_request_group_position() RETURNS trigger AS $$
DECLARE
  v_count integer;
  v_max integer;
BEGIN
  IF NEW."group_id" IS NULL THEN
    NEW."position_index" := NULL;
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('project_request_group:' || NEW."group_id"::text));

  SELECT count(*), COALESCE(max("position_index"), 0) INTO v_count, v_max
    FROM "project_request" WHERE "group_id" = NEW."group_id";
  IF v_count >= 10 THEN
    RAISE EXCEPTION 'project_request_group_full' USING ERRCODE = 'P0001';
  END IF;

  NEW."position_index" := v_max + 1;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER project_request_group_position BEFORE INSERT ON "project_request"
  FOR EACH ROW EXECUTE FUNCTION assign_project_request_group_position();
--> statement-breakpoint

-- 4) AC-10, AC-18: wyzwalacz plików z drizzle/0059 z osobną gałęzią dla pliku wspólnego grupy.
-- Gałęzie dwóch dotychczasowych rodziców bez zmian. Dla grupy: blokada doradcza na id grupy,
-- liczniki tylko z plików grupy, „otwartość” jako jedno EXISTS po zapytaniach grupy spełniających
-- ten sam warunek przyjmowania plików (nie dotyczy staff). Wcześniej plik bez obu dawnych
-- powiązań wychodził z funkcji od razu, więc plik grupy omijałby limity.
CREATE OR REPLACE FUNCTION enforce_inquiry_attachment_limits() RETURNS trigger AS $$
DECLARE
  v_parent_id uuid;
  v_status text;
  v_selected uuid;
  v_deadline timestamptz;
  v_published timestamptz;
  v_active_count integer;
  v_active_bytes bigint;
  v_stored_count integer;
  v_stored_bytes bigint;
BEGIN
  -- Wiersz bez dokładnie jednego powiązania odrzuci CHECK inquiry_attachment_exactly_one_link.
  IF ((NEW."project_request_id" IS NOT NULL)::int + (NEW."bulk_product_inquiry_id" IS NOT NULL)::int
      + (NEW."project_request_group_id" IS NOT NULL)::int) <> 1 THEN
    RETURN NEW;
  END IF;

  IF NEW."project_request_group_id" IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext(NEW."project_request_group_id"::text));

    IF NEW."uploaded_by_kind" <> 'staff' AND NOT EXISTS (
      SELECT 1 FROM "project_request" r
      WHERE r."group_id" = NEW."project_request_group_id"
        AND r."status" IN ('open', 'quoted', 'published')
        AND r."selected_quote_id" IS NULL AND r."deadline_at" >= now() AND r."summary_published_at" IS NULL
    ) THEN
      RAISE EXCEPTION 'inquiry_attachment_closed' USING ERRCODE = 'P0001';
    END IF;

    SELECT count(*), COALESCE(sum("size_bytes"), 0) INTO v_active_count, v_active_bytes
      FROM "inquiry_attachment"
      WHERE "deleted_at" IS NULL AND "project_request_group_id" = NEW."project_request_group_id";
    IF v_active_count >= 10 THEN
      RAISE EXCEPTION 'inquiry_attachment_limit_count' USING ERRCODE = 'P0001';
    END IF;
    IF v_active_bytes + NEW."size_bytes" > 62914560 THEN
      RAISE EXCEPTION 'inquiry_attachment_limit_size' USING ERRCODE = 'P0001';
    END IF;

    SELECT count(*), COALESCE(sum("size_bytes"), 0) INTO v_stored_count, v_stored_bytes
      FROM "inquiry_attachment"
      WHERE "purged_at" IS NULL AND "project_request_group_id" = NEW."project_request_group_id";
    IF v_stored_count >= 30 OR v_stored_bytes + NEW."size_bytes" > 157286400 THEN
      RAISE EXCEPTION 'inquiry_attachment_limit_stored' USING ERRCODE = 'P0001';
    END IF;

    RETURN NEW;
  END IF;

  v_parent_id := COALESCE(NEW."project_request_id", NEW."bulk_product_inquiry_id");
  PERFORM pg_advisory_xact_lock(hashtext(v_parent_id::text));

  IF NEW."project_request_id" IS NOT NULL THEN
    SELECT "status"::text, "selected_quote_id", "deadline_at", "summary_published_at"
      INTO v_status, v_selected, v_deadline, v_published
      FROM "project_request" WHERE "id" = NEW."project_request_id";
  ELSE
    SELECT "status"::text, "selected_quote_id", "deadline_at", "summary_published_at"
      INTO v_status, v_selected, v_deadline, v_published
      FROM "bulk_product_inquiry" WHERE "id" = NEW."bulk_product_inquiry_id";
  END IF;

  IF NEW."uploaded_by_kind" <> 'staff' THEN
    IF v_status IS NULL OR v_status NOT IN ('open', 'quoted', 'published')
       OR v_selected IS NOT NULL OR v_deadline < now() OR v_published IS NOT NULL THEN
      RAISE EXCEPTION 'inquiry_attachment_closed' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  SELECT count(*), COALESCE(sum("size_bytes"), 0) INTO v_active_count, v_active_bytes
    FROM "inquiry_attachment"
    WHERE "deleted_at" IS NULL
      AND COALESCE("project_request_id", "bulk_product_inquiry_id") = v_parent_id;
  IF v_active_count >= 10 THEN
    RAISE EXCEPTION 'inquiry_attachment_limit_count' USING ERRCODE = 'P0001';
  END IF;
  IF v_active_bytes + NEW."size_bytes" > 62914560 THEN
    RAISE EXCEPTION 'inquiry_attachment_limit_size' USING ERRCODE = 'P0001';
  END IF;

  SELECT count(*), COALESCE(sum("size_bytes"), 0) INTO v_stored_count, v_stored_bytes
    FROM "inquiry_attachment"
    WHERE "purged_at" IS NULL
      AND COALESCE("project_request_id", "bulk_product_inquiry_id") = v_parent_id;
  IF v_stored_count >= 30 OR v_stored_bytes + NEW."size_bytes" > 157286400 THEN
    RAISE EXCEPTION 'inquiry_attachment_limit_stored' USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
