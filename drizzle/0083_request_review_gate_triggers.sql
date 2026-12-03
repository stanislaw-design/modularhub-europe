-- Spec 0094, Kawałek 1, zadanie 1: wyzwalacze dla statusu pending_review. Osobny plik od 0082, bo
-- Postgres nie pozwala użyć wartości enumu w transakcji, która ją dodała (lib/db/AGENTS.md).
-- Reszta każdej funkcji bez zmian względem drizzle/0079.

-- 1) AC-3: zapytanie oczekujące na zatwierdzenie liczy się do limitu 15 aktywnych na e mail.
CREATE OR REPLACE FUNCTION enforce_bulk_request_email_limit() RETURNS trigger AS $$
DECLARE
  open_count integer;
BEGIN
  IF coalesce((to_jsonb(NEW)->>'is_platform_owned')::boolean, false) THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(NEW.contact_email));

  SELECT count(*) INTO open_count FROM (
    SELECT id FROM "project_request" WHERE "contact_email" = NEW.contact_email AND NOT "is_platform_owned" AND "status" IN ('open', 'quoted', 'published', 'pending_review')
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

-- 2) AC-12: nowa pozycja dziedziczy stan grupy, gdy grupa ma jeszcze zapytania pending_review.
-- Blokada doradcza grupy jest ta sama, którą biorą approveGroup i rejectGroup w jednym db.batch.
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

  IF NEW."status" = 'open' AND NOT NEW."held_for_review" AND EXISTS (
    SELECT 1 FROM "project_request" WHERE "group_id" = NEW."group_id" AND "status" = 'pending_review'
  ) THEN
    NEW."status" := 'pending_review';
    NEW."held_for_review" := true;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint

-- 3) AC-4: inwestor może zarządzać plikami zapytania pending_review, bez warunku terminu
-- (deadline_at jest tam tymczasowe). Obie gałęzie (grupa i pojedyncze zapytanie).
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
  IF ((NEW."project_request_id" IS NOT NULL)::int + (NEW."bulk_product_inquiry_id" IS NOT NULL)::int
      + (NEW."project_request_group_id" IS NOT NULL)::int) <> 1 THEN
    RETURN NEW;
  END IF;

  IF NEW."project_request_group_id" IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext(NEW."project_request_group_id"::text));

    IF NEW."uploaded_by_kind" <> 'staff' AND NOT EXISTS (
      SELECT 1 FROM "project_request" r
      WHERE r."group_id" = NEW."project_request_group_id"
        AND r."selected_quote_id" IS NULL AND r."summary_published_at" IS NULL
        AND (
          (r."status" IN ('open', 'quoted', 'published') AND r."deadline_at" >= now())
          OR r."status" = 'pending_review'
        )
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
    IF v_status IS NULL OR v_status NOT IN ('open', 'quoted', 'published', 'pending_review')
       OR v_selected IS NOT NULL OR v_published IS NOT NULL
       OR (v_status <> 'pending_review' AND v_deadline < now()) THEN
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
