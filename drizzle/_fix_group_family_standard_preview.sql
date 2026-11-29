-- Spec 0093 AC-6, krok 1 na PROD: podgląd. Tylko odczyt, nic nie zapisuje.
-- Uruchom w konsoli Neon albo przez Neon MCP (run_sql), żeby zobaczyć wyniki: scripts/run-sql-file.ts
-- nie wypisuje wyników SELECT. Wynik trafia do Stanisława przed krokiem 2
-- (drizzle/_fix_group_family_standard.sql).

-- A. Zapytania z grupy w stanie aktywnym, rodzina inna niż dom, z odziedziczonym standardem.
SELECT r.id, r.group_id, r.position_index, r.families, r.status, r.completion_standard,
       r.floor_area_m2_min, r.floor_area_m2_max, r.inspiration_name, r.deadline_at
FROM project_request r
WHERE r.group_id IS NOT NULL
  AND r.status IN ('open', 'quoted', 'published')
  AND NOT (r.families @> '["dom"]'::jsonb)
  AND r.completion_standard IS NOT NULL
ORDER BY r.group_id, r.position_index;

-- B. Producenci, którzy po wyczyszczeniu standardu zostaną NOWO dopasowani do tych zapytań.
-- Ta sama reguła co lib/db/project-request-matching.ts (zapytanie klienta), tylko warunek
-- standardu jest dziś niespełniony, a reszta spełniona. Ci producenci zobaczą zapytanie na
-- tablicy i dostaną przypomnienia o terminie, ale nie pierwszy mail.
SELECT r.id AS project_request_id, r.families, r.completion_standard, p.id AS producer_id, p.name AS producer_name,
       cp.completion_standards_supported
FROM project_request r
JOIN producer p ON p.deleted_at IS NULL
JOIN producer_capacity_profile cp ON cp.producer_id = p.id AND cp.volume_verification_status = 'approved'
WHERE r.group_id IS NOT NULL
  AND r.status IN ('open', 'quoted', 'published')
  AND NOT (r.families @> '["dom"]'::jsonb)
  AND r.completion_standard IS NOT NULL
  AND NOT r.is_platform_owned
  AND NOT EXISTS (
    SELECT 1 FROM producer_member pm JOIN users u ON u.id = pm.user_id
    WHERE pm.producer_id = p.id AND (u.blocked_at IS NOT NULL OR u.deleted_at IS NOT NULL)
  )
  AND NOT EXISTS (
    SELECT 1 FROM project_request_producer_override o
    WHERE o.project_request_id = r.id AND o.producer_id = p.id
  )
  AND EXISTS (
    SELECT 1 FROM product pd
    WHERE pd.producer_id = p.id AND pd.status = 'published' AND pd.deleted_at IS NULL
      AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(r.families) f WHERE f = pd.family::text)
  )
  AND (cp.units_per_month IS NULL OR cp.units_per_month * 12 >= r.unit_count)
  AND jsonb_array_length(cp.completion_standards_supported) > 0
  AND NOT (cp.completion_standards_supported @> to_jsonb(r.completion_standard::text))
ORDER BY r.id, p.name;
