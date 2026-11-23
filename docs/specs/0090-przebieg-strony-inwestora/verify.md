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

## Kawałek 2: ceny, ulubione i porównanie

### UI / manual
- [ ] Strona produktu każdej rodziny (`/pl/project/aldea`, `/pl/sauna/cocospa-bergen-300`, `/pl/outdoor-kitchen/compact-240`, `/pl/outdoor-tv/custom-lift-szafka-z-podnosnikiem-tv-na-zamowienie`) na komputerze i telefonie: brak kwoty, „ceny od”, „netto”, „wyceny indywidualnej”; panel po prawej i pasek na dole telefonu mają tylko „Zapytaj w ModularProjects” → AC-7, AC-22
- [ ] `/pl/project/aldea`: zmień wariant i zaznacz opcję → rzuty i wybór działają, przy opcjach brak kwot, „w cenie” i „cena na zapytanie” → AC-7
- [ ] `/pl/project/<dom z kilkoma standardami>`: sekcja „Zakres standardów” pokazuje kolumnę na standard ze statusami pozycji, bez „od … €”; w nawigacji sekcji pozycja „Zakres” → AC-7
- [ ] Strona produktu: brak serca ulubionych i przycisku „Porównaj z innym domem”; nazwa producenta jest zwykłym tekstem → AC-8, AC-9
- [ ] `/pl/results`, `/pl/sauna`, `/pl/outdoor-kitchen`, strona główna (`PopularHomes`): karty bez ceny, serca i pola „Porównaj”; brak paska „Do porównania” → AC-22
- [ ] `/pl/sauna` i `/pl/outdoor-kitchen`: brak filtra „Cena od”; `/pl/sauna?priceMin=5000&priceMax=10000` pokazuje pełną listę bez `noindex` → AC-22
- [ ] Strona główna: brak sekcji porównania dwóch domów z cenami → AC-2, AC-22
- [ ] Zalogowany inwestor: brak „Ulubionych” w nagłówku, w menu (grupa „Panel klienta”) i w pasku bocznym panelu → AC-18, AC-19
- [ ] `/pl/verified-manufacturers`: karty modeli bez ceny (strona znika w kawałku 4) → AC-22

### Commands
- [ ] `curl -sI http://localhost:3000/pl/compare?products=a,b` i `/de/compare` → 308, `location: /pl|de/results` bez parametrów → AC-14
- [ ] `curl -sI http://localhost:3000/pl/panel/favorites` → 308 na `/pl/panel/quotes`; `/pl/klient/panel/ulubione` → 308 od razu na `/pl/panel/quotes` (jeden skok) → AC-14
- [ ] `curl -s http://localhost:3000/pl/project/aldea | grep -c '"offers"'` → 0 → AC-7, AC-22
- [ ] `npx vitest run lib/retired-route-links.test.ts proxy.test.ts components/klient app/[locale]/(customer)` → zielone → AC-7, AC-14, AC-17, AC-22
- [ ] `node --env-file=.env.local node_modules/@playwright/test/cli.js test e2e/projekt-szczegoly.spec.ts e2e/kategoria-sauny.spec.ts -g "spec 0090"` → zielone → AC-7, AC-14, AC-22
- [ ] `npm run build`, `npm run test`, `npm run check:translations` → przechodzą → AC-21

### Acceptance-criteria coverage
- AC-7: strony produktu, konfigurator, tabela standardów, JSON-LD · AC-8: bez serca i porównania na stronie produktu · AC-9: nazwa producenta bez linku · AC-14: `/compare`, `/panel/favorites`, `klient/panel/ulubione` · AC-18: bez „Ulubionych” w nagłówku i menu (pełne nowe menu w kawałku 4) · AC-19: bez „Ulubionych” w pasku panelu („Zapytania” w kawałku 5) · AC-22: karty, filtry, strona główna, `/commercial-displays`, test e2e każdej rodziny

## Kawałek 3: ściana inspiracji i kategorie

### UI / manual
- [ ] `/pl/results` (i `/en`, `/de`, `/nl`): tytuł karty przeglądarki „Inspiracje…” w języku strony, `link rel="canonical"` na `/{locale}/results`, brak `meta robots noindex` → AC-10
- [ ] `/pl/results?sizeMin=50` oraz `/pl/results?family=dom`: `meta robots` = `noindex, follow`, canonical dalej bez parametrów → AC-10
- [ ] `/pl/results?priceMax=100000&sort=price&producer=x&q=abc&storeys=pietrowy&country=DE`: strona się renderuje, ta sama lista co bez parametrów, `noindex` → AC-10, AC-11
- [ ] `/pl/results`: każda karta ma zdjęcie, nazwę i linijkę „Dom · 90 m²” (rodzina i metraż); brak ceny, producenta, kraju, serca, pola „Porównaj”, czasu produkcji i linku „Rzut dostępny” → AC-11
- [ ] `/pl/results`: w panelu filtrów tylko rodzina (Domy / Więcej niż dom) i „Metraż od / do”; brak sortowania, słowa kluczowego, chipów „Parterowy / Piętrowy” i listy podkategorii kontenerów; na telefonie arkusz „Filtruj” ma te same pola → AC-11
- [ ] `/pl/results?family=outdoor-kitchen`: brak pól metrażu (kuchnie go nie mają), pigułka „Filtruj” tylko na telefonie → AC-11
- [ ] `/pl/sauna`: wstęp dla inwestora (hotel, osiedle, oferty na liczbę sztuk), karty „Sauna · 4 miejsca” bez producenta; jedyny filtr to „Liczba miejsc”, bez „Producent” i „Sortuj” → AC-12
- [ ] `/pl/sauna?seatingMin=6` → `noindex`; `/pl/sauna?producer=<uuid>&sort=price-asc` → pełna lista, bez `noindex`, canonical `/pl/sauna` → AC-12
- [ ] `/pl/outdoor-kitchen`: wstęp dla inwestora, dwie sekcje (w obudowie, zestawy modułowe), w lewym panelu tylko przełącznik rodziny, brak filtra typu, ceny i sortowania; `/pl/outdoor-kitchen?type=box&sort=price-desc` pokazuje to samo, canonical `/pl/outdoor-kitchen` → AC-12

### Commands
- [ ] `npx vitest run "app/[locale]/(customer)/results" "app/[locale]/(customer)/sauna/page.test.tsx" components/klient/ResultCard.test.tsx components/klient/ResultsFilterBar.test.tsx components/klient/SaunaFilterBar.test.tsx lib/results-filters.test.ts lib/sauna-filters.test.ts lib/retired-route-links.test.ts` → zielone → AC-10, AC-11, AC-12, AC-17
- [ ] `node --env-file=.env.local node_modules/@playwright/test/cli.js test e2e/wyniki.spec.ts e2e/kategoria-sauny.spec.ts` → zielone → AC-10, AC-11, AC-12
- [ ] `curl -s "http://localhost:3000/pl/results?priceMax=1" | grep -o 'name="robots" content="[^"]*"'` → `noindex, follow` → AC-10
- [ ] `npm run build`, `npm run test`, `npm run check:translations` → przechodzą → AC-21

### Acceptance-criteria coverage
- AC-10: tytuł, opis i canonical w czterech językach, `noindex` dla każdego parametru (poza utm, gclid, fbclid) · AC-11: karta (zdjęcie, nazwa, rodzina, metraż; sauna: liczba miejsc), filtry rodzina i metraż, stare parametry ignorowane · AC-12: `/sauna` tylko liczba miejsc, `/outdoor-kitchen` bez filtra (kuchnie nie mają wymiaru wielkości, typ dzieli listę na sekcje), wstępy dla inwestora, `noindex` tylko dla widoku z filtrem
