# Verify: bramka akceptacji zapytań · spec 0094 · updated 2026-11-30
_Steps derived from spec 0094 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual
- [ ] Gość wysyła grupę z `/pl/project-request` → ekran "wysłane" mówi o zatwierdzeniu i nie pokazuje terminu ofert → AC-1, AC-5
- [ ] Producent otwiera adres oczekującego zapytania na tablicy → 404, brak go też na liście → AC-2
- [ ] Ten sam adres e mail z 15 oczekującymi zapytaniami → 16. wysyłka odrzucona; anulowanie zwalnia miejsce → AC-3
- [ ] Inwestor w panelu dołącza i usuwa plik w oczekującym zapytaniu → przyjęte; producent widzi plik dopiero po zatwierdzeniu → AC-4
- [ ] `/pl/internal` → kafelek "Czeka na zatwierdzenie"; lista z filtrem, od najstarszego, bez daty i bez "po terminie" → AC-6
- [ ] Szczegół oczekującego w adminie → blok "Zatwierdzenie" z pozycjami i liczbą dopasowanych, ekran wyjątków, brak "Zamknij" i "Przedłuż termin" → AC-7
- [ ] Pozycja bez dopasowanych → "Zatwierdź" zablokowane; po wyjątku `include` przechodzi → AC-8
- [ ] "Zatwierdź" → wszystkie pozycje `open`, termin 14 dni od zatwierdzenia, mail do producentów i do inwestora (sprawdzić treść w skrzynce) → AC-8, AC-9
- [ ] "Odrzuć" bez notatki zablokowane; z notatką → inwestor dostaje mail z notatką, producenci nic → AC-10
- [ ] Panel inwestora: "Czeka na zatwierdzenie", po odrzuceniu "zamknięte: odrzucone przez zespół" z notatką, bez przycisku "Wznów" → AC-11, AC-13
- [ ] "Dodaj pozycję" do grupy oczekującej → pozycja też czeka; do grupy bez oczekujących → od razu `open` → AC-12
- [ ] Klient z zatwierdzonym B2B wysyła grupę → od razu u producentów → AC-1, AC-15
- [ ] PostHog: `project_request_group_submitted` z `reviewState`, `project_request_group_reviewed` bez danych osobowych → AC-14

## Commands
- [ ] `npx vitest run --maxWorkers=3` (z PowerShell, katalog `C:\...`) → zielone → AC-15
- [ ] `npm run build` → zielone → AC-15
- [ ] `npm run check:translations` → zero braków → AC-15
- [ ] `node --env-file=.env.local node_modules/@playwright/test/cli.js test e2e/bramka-akceptacji-0094.spec.ts` → 4 zielone → AC-1, AC-2, AC-5, AC-6, AC-8, AC-10, AC-11, AC-13
- [ ] Przed wdrożeniem: migracje `0082` i `0083` na prod → kolumny `approved_at`, `review_note`, `held_for_review` i wartość enumu `pending_review` istnieją → AC-15

## Acceptance-criteria coverage
AC-1, AC-2: E2E i testy jednostkowe · AC-3, AC-4: testy jednostkowe, kroki ręczne · AC-5 do AC-11: E2E, testy akcji, kroki ręczne · AC-12: testy jednostkowe, krok ręczny · AC-13: E2E · AC-14: testy akcji, krok ręczny · AC-15: polecenia
