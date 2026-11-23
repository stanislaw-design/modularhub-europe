# Verify: przebieg strony pod inwestora · spec 0090 · updated 2026-11-23
_Steps derived from spec 0090 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## Kawałek 1: jedna ścieżka

### UI / manual
- [ ] `/pl/project-request`: wpisz 1 dom, wypełnij resztę, wyślij → zapytanie zapisane, brak wskazówki „przy 1 lub 2 domach” → AC-5
- [ ] Wpisz 0 domów → przycisk wysyłki zablokowany → AC-5
- [ ] Strona produktu każdej rodziny (`/pl/project/…`, `/pl/sauna/…`, `/pl/outdoor-kitchen/…`, `/pl/outdoor-tv/…`): przycisk „Zapytaj w ModularProjects” prowadzi do `/pl/project-request?inspiration=<ścieżka strony>`, brak modala „Zapytaj o większą ilość” (także w sekcji zastosowań komercyjnych) → AC-8
- [ ] Po kliknięciu: pole uwag zawiera „Inspiracja: <pełny adres modelu>” → AC-6
- [ ] `/pl/project-request?inspiration=https://obca.strona` oraz `?inspiration=/pl/results` → pole uwag puste, brak błędu → AC-6
- [ ] Wpisz tekst w uwagi, wróć przez link z `inspiration` → tekst inwestora nie jest nadpisany → AC-6
- [ ] `/pl/commercial-displays`: brak formularza na stronie, każdy przycisk „Zapytaj o wycenę” prowadzi do `/pl/project-request?inspiration=%2Fpl%2Fcommercial-displays` → AC-13
- [ ] `/pl/internal/large-orders/new` (admin): brak wyboru „zapytanie o konkretny produkt”, liczba domów od 1 → AC-16
- [ ] `/pl/results`: brak pola „Zaznacz … do zapytania” i paska „Zaznaczono: x/3” → AC-14, AC-17
- [ ] Menu i strona kontaktu: brak tekstu „od 3 domów” w pl, en, de, nl → AC-5

### Commands
- [ ] `curl -sI http://localhost:3000/pl/inquiry` i `/de/inquiry?projects=x` → 308, `location: /pl|de/project-request` bez parametrów → AC-14
- [ ] `curl -sI http://localhost:3000/pl/klient/zapytanie` → 308 od razu na `/pl/project-request` (jeden skok) → AC-14
- [ ] `curl -sI http://localhost:3000/pl/inquiry/claim/x` → brak przekierowania na `/project-request` (do kawałka 5) → AC-14
- [ ] Zapytanie do bazy dev: `select pg_get_constraintdef(oid) from pg_constraint where conname = 'project_request_unit_count'` → `CHECK ((unit_count >= 1))` → AC-5
- [ ] Przed wdrożeniem kawałka: migracja `drizzle/0078_project_request_unit_count_from_1.sql` puszczona na produkcji, to samo zapytanie na prod → AC-5
- [ ] `npx vitest run lib/retired-route-links.test.ts proxy.test.ts components/klient/useInspirationHint.test.tsx` → zielone → AC-6, AC-14, AC-17
- [ ] `node --env-file=.env.local node_modules/@playwright/test/cli.js test e2e/zapytanie.spec.ts e2e/projekt-szczegoly.spec.ts` → zielone → AC-14, AC-21
- [ ] `npm run build`, `npm run test`, `npm run check:translations` → przechodzą → AC-21

### Acceptance-criteria coverage
- AC-5: formularz, baza dev i prod, teksty · AC-6: uwagi z `inspiration`, obce adresy, brak nadpisania · AC-8: przyciski na stronach produktu · AC-13: `/commercial-displays` · AC-14: przekierowania `/inquiry` i `klient/zapytanie` (pozostałe wiersze tabeli w kolejnych kawałkach) · AC-16: formularz admina · AC-17: test linków · AC-21: build, testy, e2e
