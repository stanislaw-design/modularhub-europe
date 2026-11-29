# Verify: pola rodziny w kreatorze zapytania · spec 0093 · updated 2026-11-29 (kawałek 4)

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

## Kawałek 3: zakres i teren

### UI / manual
- [ ] `/pl/project-request`, krok „Informacje ogólne”, sekcja „Gdzie i co” → na końcu zwinięty wiersz „Zakres i teren” z trzema polami „bez preferencji” → AC-16
- [ ] Rozwiń wiersz: „Co ma być w ofercie” (Transport, Montaż na miejscu, Fundamenty, Podłączenie mediów), „Dojazd” (trzy przyciski), „Media na terenie” (Prąd, Woda, Kanalizacja, Nie wiem); zaznaczenia widać w nagłówku wiersza → AC-16
- [ ] Zaznacz „Woda”, potem „Nie wiem” → „Woda” się odznacza; potem „Prąd” → „Nie wiem” się odznacza → AC-16
- [ ] Odśwież stronę → zaznaczenia zostają (szkic w `localStorage`) → AC-16
- [ ] Karta pozycji nie ma wiersza „Zakres i teren” → AC-16

### Commands
- [ ] Neon dev (`bold-tree-78265613`): `project_request` i `project_request_group` mają kolumnę `site_scope` (jsonb) i warunki `project_request_site_scope_shape`, `project_request_group_site_scope_shape` → AC-17
- [ ] Po wysłaniu grupy z wypełnionym wierszem: `select site_scope from project_request_group where id = '<id>'` i `select site_scope from project_request where group_id = '<id>'` → ten sam dokument w grupie i w każdym zapytaniu; grupa bez wypełnienia ma NULL wszędzie → AC-17
- [ ] `npx vitest run lib/project-request-site-scope.test.ts lib/request-cart.test.ts components/klient/request-wizard/SiteScopeRow.test.tsx` → schemat (powtórzenia, pusty wiersz na null, zła wartość), wyłączne „nie wiem”, odczyt szkicu → AC-16, AC-17
- [ ] `npx vitest run lib/project-request-group-actions.test.ts lib/project-request-group-panel-actions.test.ts` → kopia w każdym zapytaniu, NULL dla pustego wiersza, kopia z grupy w „Dodaj pozycję”, `hasSiteScope` w zdarzeniu → AC-17, AC-27
- [ ] `npm run build`, `npm run check:translations` → bez błędów i braków → AC-28

## Kawałek 4: widok producenta i admina

### UI / manual
- [ ] Wyślij z kreatora grupę: dom z katalogu (zmień metraż), sauna z katalogu (zmień liczbę miejsc), własny projekt kontenera gastronomicznego, z wypełnionym „Zakres i teren” (transport, dojazd utrudniony, media „nie wiem”) → dane gotowe do kroków niżej → AC-28
- [ ] Jako producent saun otwórz `/pl/producer/panel/board` → wiersz sauny ma „Spa · sauna”, kontenera „Kontener · gastronomiczny” → AC-25
- [ ] Otwórz szczegół sauny → tytuł „N saun · Park wypoczynkowy · Holandia”, znacznik „pasuje do profilu”, pasek: ilość, okno dostawy, miejsce (kraj i miejsce), termin ofert z „zostało N dni” → AC-18
- [ ] Sekcja „Co wycenić”: zdjęcie i nazwa modelu z linkiem „Zobacz w katalogu”, tabela „Parametr / W modelu / Inwestor”; zmieniona liczba miejsc ma znacznik „zmiana”, piec równy modelowi bez znacznika, wiersze bez preferencji ukryte; nie ma dawnej sekcji „Zakres zamówienia” → AC-19
- [ ] Sekcja „Zakres i warunki na miejscu”: trzy karty ze znakami ✓, – i ?; karta bez danych mówi „bez preferencji” → AC-20
- [ ] Uwagi pozycji i całej inwestycji jako cytaty, kontekst (rodzaj inwestycji, użytkowanie, okna), pliki pozycji i wspólne; nie widać innych pozycji ani grupy → AC-21
- [ ] Kolumna z prawej (na telefonie, szerokość 390 px, nad treścią): przycisk oferty, lista „Na co odpowiedzieć w ofercie” z jednym zdaniem na zmianę, wymaganie, każde zaznaczenie w „Co ma być w ofercie”, dojazd utrudniony i media „nie wiem”; przy kraju spoza listy dostaw dzisiejsze ostrzeżenie; formularz oferty jak dawniej → AC-22, AC-23
- [ ] Szczegół kontenera z własnego projektu → „Własny projekt inwestora”, każdy parametr (także metraż) ze znacznikiem „wymaganie” → AC-19
- [ ] Przełącz język panelu na en, de, nl → tytuł, tabela, karty i zdania listy w tym języku → AC-23, AC-28
- [ ] Admin `/pl/internal/large-orders/<id sauny>?kind=request` → te same bloki (tytuł jako h1, pasek, tabela, zakres, uwagi, kontekst, pliki), bez listy „Na co odpowiedzieć” i bez znacznika dopasowania, pod nimi pozycje inwestycji, oferty, producenci widzący zapytanie, klient; szczegół domu pokazuje metraż, standard i użytkowanie → AC-24
- [ ] Admin `?kind=product` (zapytanie o produkt) → dawny układ bez zmian → AC-24
- [ ] Stare zapytanie 0070 bez grupy i zapytanie „w imieniu klienta” u producenta i w adminie → nowy układ, tabela tylko z metrażem i standardem (gdy są), bez sekcji zakresu, bez błędu → AC-26
- [ ] Na dev ustaw zepsuty dokument (`update project_request set position_specs = '{"v":1,"kind":"sauna","investor":{"seats":"x"},"model":null}' where id = '<id>'`) → strona działa bez tabeli, w Sentry zdarzenie z tagiem `area = request-brief-producer` (albo `-admin`); przywróć dokument → AC-26

### Commands
- [ ] `npx vitest run lib/request-brief.test.ts lib/request-brief-server.test.ts components/producent/RequestBrief.test.tsx` → odczyt przez safeParse i zgłoszenie do Sentry, znaczniki (zakres metrażu, listy bez kolejności, własny projekt, stare zapytanie), lista „Na co odpowiedzieć”, tytuł i dni do terminu, układ komponentu → AC-18 do AC-23, AC-26
- [ ] `npx vitest run lib/db/queries.test.ts lib/db/large-orders-queries.test.ts` (baza dev) → szczegół tablicy wybiera `position_specs`, `site_scope` i podkategorie, admin ma `brief` z metrażem, standardem i użytkowaniem → AC-24, AC-25
- [ ] `PLAYWRIGHT_BASE_URL=<serwer> node --env-file=.env.local node_modules/@playwright/test/cli.js test e2e/widok-zapytania-0093.spec.ts e2e/inwestycja-0092.spec.ts` → wszystkie trzy testy przechodzą → AC-18 do AC-26, AC-28
- [ ] `npm run build`, `npm run test`, `npm run check:translations` → bez błędów i braków → AC-28
- [ ] Przed wdrożeniem: migracje 0080 i 0081 na prodzie, potem jedno wdrożenie kawałków 2 do 4 → AC-28

## Acceptance-criteria coverage
- AC-7 … kafelki, własny projekt spa i kontenera, kolumny w bazie, testy akcji
- AC-8 … test dopasowania z podkategorią
- AC-9 … wiersze per rodzaj w karcie
- AC-10 … start z modelu, dopiski, `getInspirationModels`, test standardu na domach z dev
- AC-11 … reguła pieca na etykietach z dev
- AC-12 … dokument `position_specs`, błędy pozycji, `position_model_changed`
- AC-13, AC-14 … kopiowanie wiersza i całej pozycji
- AC-15 … „Dodaj pozycję” w panelu
- AC-16 … wiersz „Zakres i teren”, wyłączne „nie wiem”, szkic
- AC-17 … kolumny `site_scope`, kopia w każdym zapytaniu, NULL dla pustego wiersza, kopia w „Dodaj pozycję”
- AC-27 … `subcategories` i `hasSiteScope` w zdarzeniu
- AC-18 … tytuł, znacznik, pasek liczb (producent, e2e)
- AC-19 … tabela „W modelu / Inwestor” ze znacznikami, testy reguły i e2e
- AC-20 … karty zakresu
- AC-21 … uwagi, kontekst, pliki
- AC-22, AC-23 … kolumna i lista „Na co odpowiedzieć”, zdania w czterech językach
- AC-24 … admin na RequestBrief, test zapytania admina
- AC-25 … „Spa · sauna” na tablicy
- AC-26 … stare zapytanie, zepsuty dokument i Sentry
- AC-28 … build, testy, tłumaczenia, e2e kawałków 2 do 4
- AC-1 do AC-6 (kawałek 1) … poza tą listą
