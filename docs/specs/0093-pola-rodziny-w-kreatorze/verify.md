# Verify: pola rodziny w kreatorze zapytania · spec 0093 · updated 2026-11-29

_Kroki z kryteriów akceptacji specu 0093. `/check verify` je uruchamia, `/test` blokuje te trwałe. Kawałki 2 do 4 mają jedno verify i jedno wdrożenie, więc ta lista rośnie z każdym kawałkiem._

## Kawałek 2: podkategoria i pola rodzin

### UI / manual
- [ ] Dodaj do koszyka saunę z katalogu (np. Kora Relax 550) i otwórz `/pl/project-request`, krok „Pozycje” → karta pokazuje „Liczba miejsc”, „Ogrzewanie”, „Przedsionek”, bez metrażu i standardu; wartości modelu są wpisane z dopiskiem „z modelu” → AC-9, AC-10
- [ ] Zmień liczbę miejsc w tej saunie → dopisek zmienia się na „zmienione przez Ciebie”; wpisz z powrotem wartość modelu → wraca „z modelu” → AC-10
- [ ] Dom z katalogu z jednym wariantem (np. `aldea`) startuje od metrażu i standardu modelu; dom z wariantami o różnym standardzie (np. `anka-dr-st`) ma standard „bez preferencji” → AC-10
- [ ] Sauna Life Polska startuje od „na drewno”, Kora od „elektryczny”, Cocomodule (Bez pieca) bez wartości → AC-11
- [ ] „Dodaj własny projekt” → „Spa modułowe” → widać kafelki „Sauna” i „Jacuzzi” (bez wellness); bez wyboru przejście dalej pokazuje „Wybierz rodzaj obiektu.” → AC-7
- [ ] Własny projekt „Kontenery modułowe” → kafelki „Mieszkalny”, „Gastronomiczny”, „Usługowy”; po wyborze widać metraż i wiersze tego rodzaju → AC-7, AC-9
- [ ] Dwie sauny i dom w jednym zapytaniu: „Kopiuj” w wierszu „Liczba miejsc” pokazuje dom wyszarzony z dopiskiem „inna rodzina”, druga sauna dostaje wartość → AC-13
- [ ] „Kopiuj całą pozycję do…” z sauny do domu: przy domu dopisek „inna rodzina, skopiujemy tylko terminy”; po kopii dom ma tylko terminy sauny, liczba sztuk, uwagi i pliki zostają bez zmian → AC-14
- [ ] Przy jednej pozycji nie ma przycisków kopiowania → AC-13, AC-14
- [ ] Przycisku „Jak poprzednia” już nie ma → AC-14
- [ ] Panel inwestora, „Dodaj pozycję” do istniejącej inwestycji: te same kafelki, wiersze i start z modelu → AC-15

### Commands
- [ ] Neon dev (`bold-tree-78265613`): `project_request` ma kolumny `spa_subcategory`, `container_subcategory`, `position_specs` i warunki `project_request_spa_subcategory_family`, `project_request_container_subcategory_family`, `project_request_position_specs_shape` → AC-7, AC-12
- [ ] Po wysłaniu grupy z sauną z inspiracji: `select spa_subcategory, position_specs from project_request where group_id = '<id>'` → `sauna` i `{ v: 1, kind: "sauna", investor: {...}, model: {...} }`, `model` z bazy → AC-12
- [ ] `npx vitest run lib/project-request-position-specs.test.ts lib/project-request-model-specs.test.ts lib/request-cart-actions.test.ts lib/request-cart.test.ts` → wszystkie przechodzą (kind, piec, standard, porównanie, schematy, limit 10 id, brak ceny i producenta) → AC-10, AC-11, AC-12, AC-19
- [ ] `npx vitest run lib/db/project-request-matching.test.ts` → blok „subcategory (spec 0093 AC-8)” przechodzi: sauna widzi saunę, nie jacuzzi, produkt spa bez podkategorii nie wystarcza, stare zapytanie bez podkategorii jak dawniej → AC-8
- [ ] `npx vitest run lib/project-request-group-actions.test.ts lib/project-request-group-panel-actions.test.ts` → przechodzą: model z bazy, ignorowany `model` z przeglądarki, `subcategory_required`, `position_model_changed`, błąd pola z `positionIndex` i `field`, nic nie powstaje przy błędzie, `subcategories` w zdarzeniu → AC-7, AC-12, AC-15, AC-27
- [ ] `npx vitest run components/klient/request-wizard/` → przechodzą testy kontekstu, startu z modelu, dopisków i kopiowania → AC-9, AC-10, AC-13, AC-14
- [ ] `node --env-file=.env.local node_modules/@playwright/test/cli.js test e2e/kreator-0092.spec.ts` (serwer bez `RESEND_API_KEY`, ze świeżymi tekstami) → oba testy przechodzą → AC-7, AC-12, AC-14, AC-28
- [ ] `npm run build`, `npm run check:translations` → bez błędów i braków → AC-28

## Acceptance-criteria coverage
- AC-7 … kafelki, własny projekt spa i kontenera, kolumny w bazie, testy akcji
- AC-8 … test dopasowania z podkategorią
- AC-9 … wiersze per rodzaj w karcie
- AC-10 … start z modelu, dopiski, `getInspirationModels`, test standardu na domach z dev
- AC-11 … reguła pieca na etykietach z dev
- AC-12 … dokument `position_specs`, błędy pozycji, `position_model_changed`
- AC-13, AC-14 … kopiowanie wiersza i całej pozycji
- AC-15 … „Dodaj pozycję” w panelu
- AC-27 … `subcategories` w zdarzeniu (`hasSiteScope` dochodzi w kawałku 3)
- AC-1 do AC-6 (kawałek 1) i AC-16 do AC-26 (kawałki 3 i 4) … poza tą listą
