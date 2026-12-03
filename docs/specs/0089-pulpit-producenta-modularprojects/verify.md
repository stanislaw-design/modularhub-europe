# Verify: pulpit producenta ModularProjects · spec 0089 · updated 2026-11-23
_Steps derived from spec 0089 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual
- [ ] Log in as an approved producer with a few matching ModularProjects, open `/pl/producer/panel` → block „Najważniejsze akcje” on top, then section „ModularProjects”, then the tiles, „Dokończ profil” on the right → AC-5, AC-6
- [ ] In the section → at most 3 cards; projects not yet opened by this person come first with „Nowe”; each card shows name (title for a ModularHub project, else country), „N domów · rodziny”, „Oferty do <data>” → AC-2, AC-3
- [ ] A project with deadline within 3 days → card shows „· za N dni” or „· dziś” in text, not only colour → AC-3
- [ ] Card markup → no investor email, phone or contact name anywhere on the page → AC-3, Key invariants
- [ ] Header link „Zobacz wszystkie (N)” → N equals the tile value and the number of available projects on `/producer/panel/board` → AC-4, AC-12
- [ ] Producer with no projects to quote → section says „Nie ma nowych projektów do wyceny” with a link to ModularProjects → AC-4
- [ ] Producer without approved capacity and no ModularHub project → section says „Po zatwierdzeniu mocy produkcyjnych zobaczysz tu projekty inwestorów.” with a link to `/producer/panel/capacity`, and the capacity row is in the actions → AC-4, AC-7
- [ ] Actions order: „Klient/ModularHub wybrał Twoją ofertę”, then „Termin oferty mija za N dni / dziś”, then „Klient wybrał innego producenta / ModularHub wybrał inną ofertę”, then the capacity row → AC-7
- [ ] More than 3 action rows → 3 visible, „Pokaż więcej (N)”; Tab to it, Enter expands, screen reader announces expanded state → AC-8
- [ ] No old rows („N zapytań czeka na ofertę”, „Klient podjął decyzję…”, „N ogłoszeń czeka…”) and no product inquiry anywhere on the dashboard, even with an open `bulk_product_inquiry` for this producer → AC-1, AC-6
- [ ] Open a project with an accepted or rejected own quote at `/producer/panel/board/[id]`, go back → its action row is gone, also for a second member of the same company → AC-10
- [ ] Open an unopened project from the section, go back → „Nowe” is gone for you, still there for another member who has not opened it → AC-2
- [ ] Tile „ModularProjects do wyceny” → value N, line „N nowe” only when above 0, links to `/producer/panel/board` → AC-12
- [ ] 320 px width, light and dark theme → no horizontal scroll, cards and actions wrap cleanly → AC-5
- [ ] Switch to en, de, nl → all new texts translated, „ModularProjects” stays untranslated → AC-14
- [ ] Menu counters, „Zapytania” list, board, product inquiry detail and right column unchanged → AC-15

## Commands
- [ ] Query dev DB: `select column_name from information_schema.columns where table_name='project_quote' and column_name='producer_decision_viewed_at'` → one row → AC-11
- [ ] Query dev DB: `select count(*) from project_quote where status in ('accepted','rejected') and producer_decision_viewed_at is null` right after migration → 0 → AC-11
- [ ] Production: run `drizzle/0077_producer_decision_viewed.sql` BEFORE deploying the code, then repeat the two queries on prod → AC-11, Migration plan
- [ ] `npx vitest run lib/producer-dashboard-0089.test.ts lib/panel-seen-actions.test.ts lib/producer-panel-summary.test.ts` (PowerShell, from `C:\`) → all pass → AC-1, AC-2, AC-7, AC-10, AC-13
- [ ] `npx vitest run components/producent/ProducerReactionList.test.tsx lib/age-in-days.test.ts` → all pass → AC-8, AC-3
- [ ] `node --env-file=.env.local node_modules/@playwright/test/cli.js test e2e/pulpit-producenta-0089.spec.ts e2e/panel-producenta-0074.spec.ts` (restart `next dev` first so new messages load) → both pass → AC-2, AC-8, AC-10, AC-15
- [ ] `npm run check:translations` and the messages parity tests → no gaps → AC-14

## Acceptance-criteria coverage
- AC-1 DB test counts and exclusions, manual bulk check · AC-2 DB sort test, E2E · AC-3 manual card, E2E · AC-4 manual empty states, E2E link · AC-5 manual layout 320 px · AC-6 manual, 0074 E2E · AC-7 DB decisions test, E2E · AC-8 component test, E2E Enter · AC-9 manual (project can be in both) · AC-10 DB test, E2E · AC-11 DB queries · AC-12 E2E tile · AC-13 DB stranger test · AC-14 manual languages · AC-15 0074 E2E, manual
