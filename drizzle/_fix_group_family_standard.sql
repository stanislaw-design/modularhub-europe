-- Spec 0093 AC-6, krok 2 na PROD: poprawka. Uruchamiać dopiero po pokazaniu Stanisławowi wyniku
-- drizzle/_fix_group_family_standard_preview.sql, przed wdrożeniem kawałka 1:
--   SQL_TARGET_URL=<adres bazy prod> npx tsx scripts/run-sql-file.ts drizzle/_fix_group_family_standard.sql
-- Jeden plik to jedna transakcja. Zmienia tylko zapytania z grupą w stanie aktywnym. Zapytania
-- zamknięte, zapytania bez grupy (stare, z 0070) i wiersze project_request_group zostają bez zmian.

-- Standard wykończenia ma sens tylko dla domu.
UPDATE project_request
SET completion_standard = NULL, updated_at = now()
WHERE group_id IS NOT NULL
  AND status IN ('open', 'quoted', 'published')
  AND NOT (families @> '["dom"]'::jsonb)
  AND completion_standard IS NOT NULL;

-- Metraż ma sens tylko dla domu i kontenera.
UPDATE project_request
SET floor_area_m2_min = NULL, floor_area_m2_max = NULL, updated_at = now()
WHERE group_id IS NOT NULL
  AND status IN ('open', 'quoted', 'published')
  AND NOT (families @> '["dom"]'::jsonb)
  AND NOT (families @> '["kontenery-modulowe"]'::jsonb)
  AND (floor_area_m2_min IS NOT NULL OR floor_area_m2_max IS NOT NULL);
