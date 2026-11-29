# Verify: kreator zapytania z inspiracji · spec 0092 · updated 2026-11-26
_Kroki z kryteriów akceptacji specu 0092. `/check verify` je uruchamia, `/test` utrwala te trwałe._

## Kawałek 1: baza i serwer grupy (bez interfejsu)

Kawałek 1 nie ma ekranu. Nic w interfejsie nie woła jeszcze `submitProjectRequestGroup`, więc kroki poniżej sprawdzają bazę, akcję i maile przez testy oraz zapytania SQL na bazie dev (projekt modularhub-dev).

### Komendy
- [ ] `npm run db:migrate` (z `.env.local`, baza dev) → brak nowych migracji do uruchomienia, 0079 jest już zastosowana → AC-14
- [ ] SQL na dev: `select count(*) from information_schema.columns where table_name = 'project_request' and column_name in ('group_id','position_index','inspiration_product_id','inspiration_name','inspiration_image_url','position_note')` → 6 → AC-14, AC-15
- [ ] SQL na dev: `select tgname from pg_trigger where tgrelid = 'project_request'::regclass and not tgisinternal` → jest `project_request_group_position` obok `project_request_email_limit` → AC-14, AC-26
- [ ] SQL na dev: `select position('>= 15' in pg_get_functiondef('enforce_bulk_request_email_limit'::regproc)) > 0` → true → AC-16
- [ ] `npx vitest run lib/db/project-request-group-schema.test.ts` (PowerShell, ścieżka `C:\...`) → przechodzi: pozycje 1..N w kolejności batcha, jedenasta pozycja odrzucona (`project_request_group_full`), z dwóch równoczesnych dodań przy 9 pozycjach przechodzi jedno, limit 15 na e mail, błąd limitu w środku `db.batch` cofa grupę i wszystkie zapytania → AC-14, AC-16, AC-17, AC-26
- [ ] Ten sam plik → pliki wspólne grupy: 10 przechodzi, 11. odrzucony; limit 60 MB liczony tylko z plików grupy; grupa przyjmuje pliki, dopóki przyjmuje je choć jedno zapytanie, admin zawsze; pliki zapytania i `bulk_product_inquiry` działają jak przed zmianą; dopisek ponad 200 znaków odrzucony → AC-10, AC-18, AC-28
- [ ] `npx vitest run lib/project-request-group-actions.test.ts` → przechodzi: jedna grupa i N zapytań z kopią danych ogólnych, nadpisania okna i standardu na pozycji, nazwa i okładka inspiracji z bazy, nazwa z przeglądarki bez zdjęcia dla usuniętego produktu, przy limicie `email_limit` z `remaining` i nic nie zapisane, błąd maila nie zmienia wyniku, zdarzenie bez e maila → AC-13, AC-14, AC-15, AC-17, AC-27
- [ ] `npx vitest run lib/inquiry-attachment-actions.test.ts lib/inquiry-attachment-token.test.ts` → przechodzi: token `group` otwiera tylko grupę, token zapytania nie otwiera grupy, właściciel to klient któregokolwiek zapytania grupy, producent nie widzi plików grupy po jej id, wgranie i usunięcie pliku wspólnego ustawia `attachments_changed_at` we wszystkich zapytaniach grupy → AC-10, AC-18
- [ ] `npx vitest run lib/notifications/large-order-group.test.ts lib/notifications/templates` → przechodzi: inwestor dostaje jeden mail w języku strony z listą pozycji i liczbą sztuk, zespół jeden mail z liczbą dopasowanych producentów przy każdej pozycji, każdy producent jeden mail tylko ze swoimi zapytaniami, w swoim języku → AC-19, AC-20, AC-21
- [ ] `npm run build`, `npm run test`, `npm run check:translations` → przechodzą → AC-28

### Ręcznie (opcjonalnie, mail na żywo)
- [ ] Z `RESEND_API_KEY` i `OPERATIONS_NOTIFY_EMAIL` ustawionymi na własne adresy wywołać `submitProjectRequestGroup` ze skryptu `tsx --env-file=.env.local` z dwiema pozycjami (dom i sauna) na własny e mail → jeden mail do inwestora z dwiema miniaturami, jeden mail do zespołu; potem usunąć wiersze testowe z dev → AC-19, AC-20

## Acceptance-criteria coverage (kawałek 1)
- AC-10: pliki z etykietą i dopiskiem, limit 10 plików wspólnych
- AC-13, AC-14: atomowy `db.batch`, grupa i N zapytań, numer pozycji z bazy
- AC-15: nazwa i okładka inspiracji z bazy, nazwa awaryjna bez zdjęcia
- AC-16, AC-17: limit 15, `remaining`, nic nie powstaje po odrzuceniu
- AC-18: plik wspólny grupy, znacznik zmian we wszystkich zapytaniach grupy (ukrycie przez admina w adminie dopiero w kawałku 3)
- AC-19, AC-20, AC-21: trzy maile zbiorcze
- AC-26: pełna grupa i wyścig na poziomie bazy (`addPositionToGroup` w kawałku 4)
- AC-27: zdarzenie serwerowe `project_request_group_submitted`
- AC-28: dotychczasowe zapytania, pliki i limity działają, build, testy i tłumaczenia przechodzą

## Dane testowe (kawałki 3 i 4)

Skrypt tworzy w bazie dev inwestycję przez prawdziwą akcję `submitProjectRequestGroup`: dwa opublikowane domy, jedną saunę, jedną pozycję „własny projekt”, jeden plik wspólny (etykieta „teren”, dopisek) i jeden plik pozycji 1 (etykieta „elewacja”, dopisek). Maile nie wychodzą (next-intl działa tylko w Next).

- [ ] `npx tsx --env-file=.env.local scripts/seed-0092-test-investment.ts create <twój e mail>` → wypisuje id grupy, cztery zapytania i adresy do obejrzenia
- [ ] `npx tsx --env-file=.env.local scripts/seed-0092-test-investment.ts clean` → usuwa wszystkie grupy z tego skryptu, ich zapytania, oferty, pliki (także w R2)

## Kawałek 3: producent i admin

### UI / ręcznie
- [ ] Producent dopasowany do domów, `/pl/producer/panel/board/<id pozycji 1>` → sekcja „Inspiracja inwestora” ze zdjęciem i nazwą modelu oraz linkiem „Zobacz w katalogu” do strony produktu, „Uwagi do tej pozycji”, uwagi ogólne, „Pliki inwestora” z plikiem „elewacja-wzor.png” (etykieta Elewacja, dopisek) i „Pliki wspólne inwestycji” z „plan-terenu.png” (etykieta Teren, dopisek); pobranie obu działa → AC-18, AC-22
- [ ] Ten sam producent na `/pl/producer/panel/board/<id pozycji 2>` → inna inspiracja, plik wspólny widoczny, pliku pozycji 1 nie ma; nigdzie nie ma listy innych pozycji ani liczby pozycji → AC-22
- [ ] Producent saun na pozycji 3 widzi saunę i plik wspólny; pozycji z domami nie ma na jego tablicy → AC-18, AC-22
- [ ] Odpublikowanie modelu z pozycji 1 → u producenta zamiast linku „Tego modelu nie ma już w katalogu.”, nazwa i zdjęcie zostają; zepsuty adres zdjęcia (np. zmiana `inspiration_image_url` w SQL) → grafika zastępcza zamiast pękniętego obrazka → AC-12, AC-15
- [ ] Admin `/pl/internal/large-orders` → przy czterech zapytaniach znacznik „Inwestycja: 4 pozycje”; zapytanie „w imieniu klienta” (`/pl/internal/large-orders/new`) powstaje bez znacznika → AC-23
- [ ] Admin, szczegół pozycji → tytuł to nazwa modelu (albo „Własny projekt (dom)”), ramka „Pozycje inwestycji” z linkami do pozostałych trzech pozycji i ich stanem, inspiracja, uwagi do pozycji, „Uwagi ogólne klienta”, sekcja „Pliki wspólne inwestycji” → AC-23
- [ ] Admin ukrywa plik wspólny z powodem → znika u producenta we wszystkich pozycjach, w adminie oznaczony jako ukryty; „Przywróć” przywraca wszędzie; producent z ofertą widzi „Pliki zmieniono po złożeniu Twojej oferty” → AC-18

### Komendy
- [ ] `npx vitest run lib/inquiry-attachment-actions.test.ts` (PowerShell, `C:\...`) → przechodzi: producent dopasowany widzi pliki wspólne przez swoje zapytanie z etykietą i dopiskiem, bez kontekstu zapytania i z zapytaniem innej grupy dostaje „nie znaleziono”, niedopasowany nic, ukrycie przez admina działa raz dla całej grupy i oznacza wszystkie zapytania → AC-18, AC-22
- [ ] `npx vitest run components/inquiry-attachments large-orders/page` → etykieta i dopisek na liście plików, pobranie pliku wspólnego z id zapytania, znacznik „Inwestycja: 3 pozycje” → AC-10, AC-22, AC-23

Uwaga: trwałe usuwanie plików wspólnych działa przez dzisiejsze zadanie czyszczące (pliki usunięte ponad 30 dni temu, bez względu na rodzica). Spec 0070 nie ma kasowania plików przy zamknięciu zapytania, więc dla grupy nie trzeba nic dopisywać.

## Kawałek 4: panel inwestora

### UI / ręcznie
- [ ] Inwestor (e mail z `create`), `/pl/panel/quotes` → jedna karta „Inwestycja: Holandia” z miejscem, liczbą pozycji i datą; cztery wiersze (miniatura albo grafika zastępcza, nazwa albo „Własny projekt (dom)”, liczba sztuk, liczba ofert, stan) → AC-24
- [ ] Rozwinięcie wiersza → dzisiejszy widok zapytania: nagłówek, „Zamknij zapytanie”, oferty, pliki pozycji → AC-24
- [ ] Zapytanie bez grupy (np. stare albo złożone przez admina) → osobna karta jak przed zmianą → AC-24, AC-28
- [ ] „Pliki wspólne inwestycji” na karcie: dodanie pliku z panelu (zgoda, etykieta pliku widoczna po wgraniu), plik widać u producenta każdej pozycji → AC-18, AC-25
- [ ] „Zamknij zapytanie” w jednym wierszu → zamyka tylko tę pozycję, reszta dalej zbiera oferty → AC-25
- [ ] „Anuluj całą inwestycję” → okno z opisem skutków → „Anuluj inwestycję” → „Zamknięto: X, pominięto: Y.” (pominięte to pozycje już zamknięte albo połączone) → „Zamknij” → karta w „Zamknięte zapytania”; zespół dostaje jeden mail zbiorczy tylko, gdy któraś pozycja miała opublikowane podsumowanie albo wybór czekający na połączenie → AC-25
- [ ] Drugi klient (inny e mail) nie widzi tej inwestycji w swoim panelu → AC-24
- [ ] „Dodaj pozycję” na karcie: patrz kroki kawałka 2 niżej → AC-26

### Komendy
- [ ] `npx vitest run lib/project-request-group-panel-actions.test.ts` → przechodzi: anulowanie całości zamyka aktywne pozycje, pomija rozstrzygnięte, jeden mail zespołu; obcy klient i gość dostają `not_found`; nowa pozycja kopiuje dane grupy, ma właściciela i własny termin, maile pojedynczego zapytania; z dwóch równoczesnych dodań przy 9 pozycjach przechodzi jedno z numerem 10, drugie `group_full`; przy 15 aktywnych `email_limit` z `remaining` 0 → AC-25, AC-26
- [ ] `npx vitest run components/klient/InvestmentGroupCard.test.tsx lib/notifications/large-order-team.test.ts` → karta inwestycji z wierszami pozycji i grafiką zastępczą, mail zbiorczy zespołu → AC-15, AC-24, AC-25
- [ ] E2E (serwer na `http://localhost:3000` albo `PLAYWRIGHT_BASE_URL`): `node --env-file=.env.local node_modules/@playwright/test/cli.js test e2e/inwestycja-0092.spec.ts` → producent widzi swoją pozycję, inspirację i plik wspólny (pobranie), nie widzi innych pozycji; model spoza katalogu z dopiskiem i grafiką zastępczą; admin widzi znacznik i pozycje, ukrywa plik wspólny dla całej grupy; inwestor widzi kartę, anuluje całość, zapytanie bez grupy zostaje otwarte → AC-12, AC-15, AC-18, AC-22 do AC-25, AC-28
- [ ] `npm run build`, `npm run test`, `npm run check:translations` → przechodzą → AC-28

Uwaga do regresji (2026-11-26, przebieg na `next start` na porcie 3200, bo port 3000 i serwer dev były zajęte): `e2e/przetarg-cala-sciezka-0070.spec.ts` szuka formularza oferty na stronie, a od commitu 64140e9 (sprzed tej pracy) oferta jest w oknie „Złóż ofertę”; w `e2e/wynik-i-zamkniecie-0070.spec.ts` sam scenariusz przechodzi, pada sprzątanie na wierszach `email_message` (spec 0079). `e2e/zalaczniki-0070.spec.ts` (wgranie gościa, 0 wgranych plików) i `e2e/zz-verify-0077.spec.ts` (przekierowanie spoza `/internal`) najpewniej padły przez inny port (CORS bucketu R2 i `AUTH_URL` ustawione na `localhost:3000`); powtórzyć na porcie 3000 przed `/check verify`.

## Kawałek 2: koszyk i kreator · 2026-11-27
_Kroki z AC specu 0092 dla koszyka, paska i kreatora. Zapytania z kreatora lądują w bazie dev i wysyłają maile do dopasowanych producentów, więc serwer do ręcznych prób uruchamiać z pustym `RESEND_API_KEY` (np. `next start -p 3200` po `npm run build`)._

### Ręcznie (przeglądarka)
- [ ] Strona główna, „Szukam pomysłu” (hero i zamknięcie) → `/pl/project-request?door=idea` → „Co planujesz?” z kafelkami rodzin, wybór kilku, „Pokaż inspiracje” → ściana pierwszej wybranej rodziny z zakładkami tylko wybranych rodzin; „Pokaż wszystkie rodziny” wraca do zwykłych zakładek → AC-1
- [ ] Na ścianie „Dodaj” w rogu zdjęcia: model w koszyku bez zmiany strony, przycisk „W zapytaniu”; drugie kliknięcie usuwa → AC-2
- [ ] Strona produktu każdej rodziny (`/project`, `/sauna`, `/outdoor-kitchen`, `/outdoor-tv`) i `/commercial-displays`: „Dodaj do zapytania” zamiast „Zapytaj w ModularProjects”, na telefonie w dolnym pasku → AC-2
- [ ] Od pierwszej inspiracji stały pasek „Twoje zapytanie: N inspiracji” z miniaturami i „Dalej”; na ścianie przycisk filtrów jest w tym samym pasku (na telefonie zawsze, od `sm` gdy pola metrażu są poza ekranem), nigdy dwa paski; na stronie głównej pasek zamiast pływającego „Zgłoś projekt”; w kreatorze, panelu i adminie paska nie ma → AC-5
- [ ] Odświeżenie strony i powrót następnego dnia: koszyk i szkic kreatora są; dane kontaktowe znikają po zamknięciu karty (sessionStorage); okno prywatne albo zablokowane dane strony: koszyk działa, bez błędu → AC-4
- [ ] Jedenasta pozycja: przycisk nie dodaje, nad paskiem komunikat z linkiem „Otwórz zapytanie” → AC-3
- [ ] `/pl/project-request?inspiration=/pl/sauna/<slug>` dodaje saunę do koszyka; `?inspiration=https://obca.strona` nic nie dodaje → AC-6
- [ ] Kreator: postęp 1 Informacje ogólne, 2 Pozycje, 3 Kontakt i wysyłka; „Wstecz” nie gubi danych; podsumowanie „Twoje zapytanie” po prawej (na telefonie rozwijane nad formularzem) liczy się na żywo → AC-7
- [ ] Informacje ogólne: kraj i rodzaj inwestycji z listy (wymagane, błąd przy „Dalej”), miejsce, start i dostawa kwartałami, użytkowanie (cały rok, sezonowo z liczbą miesięcy), domyślny metraż i standard (trzy kafelki z opisem), uwagi, pliki wspólne z etykietą i dopiskiem → AC-8, AC-10
- [ ] Pozycje: liczba sztuk wymagana (1, 5, 10, 20, Inna), odziedziczone metraż, standard i terminy widać jako tekst „jak w informacjach ogólnych”, „Zmień dla tej pozycji” pokazuje pola i znacznik „Własne dla tej pozycji”; „Jak poprzednia”, „Powiel” (liczy się do 10), „Usuń pozycję”; uwagi i obrazy pozycji z etykietą i dopiskiem → AC-9, AC-10
- [ ] „Mam projekt” (`/project-request` bez koszyka) zaczyna od pozycji „Własny projekt” z wyborem rodziny; „Dodaj inspirację” wraca na ścianę z zachowanym szkicem, „Dodaj własny projekt” dokłada pozycję → AC-11
- [ ] Model z koszyka zdjęty z katalogu (`status` na `draft` w bazie dev): pozycja ma dopisek „Ten model nie jest już w katalogu…” i grafikę zastępczą, wysyłka przechodzi → AC-12, AC-15
- [ ] Kontakt ostatni; zalogowany klient ma dane z konta; przy plikach wymagana zgoda „W plikach nie ma moich danych kontaktowych”; lista „Co stanie się po wysłaniu” z datą terminu 14 dni → AC-13
- [ ] Wysyłka: ekran „Wysyłamy zapytanie” z postępem plików, potem „Zapytanie wysłane” z pozycjami, liczbą sztuk i terminem; plik odrzucony wymieniony w ostrzeżeniu; koszyk pusty; w bazie 1 `project_request_group` i N `project_request` z kopią danych ogólnych i nadpisaniami pozycji → AC-13, AC-14
- [ ] E mail z 13 aktywnymi zapytaniami wysyła 3 pozycje → „Nie wysłaliśmy zapytania… jeszcze 2 pozycje”, formularz wypełniony, w bazie nic nowego → AC-17
- [ ] Panel, karta inwestycji: „Dodaj pozycję” (wyłączony przy 10 pozycjach) → ściana z koszykiem przypisanym do inwestycji → kreator „Nowe pozycje w inwestycji” bez informacji ogólnych i kontaktu (kontakt inwestycji do wglądu) → wysyłka dopisuje pozycje do tej grupy z własnym terminem; „Zamiast tego złóż nowe zapytanie” wraca do zwykłego kreatora → AC-26
- [ ] PostHog po zgodzie: `inspiration_added` / `inspiration_removed` z `family` i `source` (`card`, `product`, `link`), `request_wizard_step` z `step`; bez zgody nic → AC-27

### Komendy
- [ ] `npx vitest run lib/request-cart.test.ts components/klient/request-wizard/wizard-model.test.ts components/klient/ResultCard.test.tsx` → koszyk (limit 10, 30 dni, kontakt poza localStorage, praca bez pamięci przeglądarki, stałe id pozycji), kwartały, walidacja, dane wysyłki zgodne ze schematem serwera, przycisk „Dodaj” na karcie → AC-2, AC-3, AC-4, AC-9, AC-14
- [ ] E2E na serwerze bez maili: `PLAYWRIGHT_BASE_URL=http://localhost:3200 node --env-file=.env.local node_modules/@playwright/test/cli.js test e2e/kreator-0092.spec.ts` → „Co planujesz?”, zakładki, koszyk, odświeżenie, `?inspiration=`, kreator, 1 grupa i 4 zapytania z właściwymi rodzinami i standardami, limit 15 → AC-1, AC-2, AC-4, AC-5, AC-6, AC-8, AC-9, AC-11, AC-14, AC-17
- [ ] E2E przepisane na kreator: `e2e/strona-glowna.spec.ts`, `e2e/projekt-szczegoly.spec.ts`, `e2e/przetarg-cala-sciezka-0070.spec.ts`, `e2e/zalaczniki-0070.spec.ts` (dwa ostatnie na porcie 3000, bo ciasteczka sesji mają tam zapisany adres) → AC-28
- [ ] `npm run build`, `npm run test`, `npm run check:translations` → przechodzą → AC-28

Uwaga (2026-11-27): w `e2e/projekt-szczegoly.spec.ts` testy oparte na przykładowym projekcie `prj-modulor-family-90` padają na bazie dev (brak tego produktu), a `e2e/strona-glowna.spec.ts` sprawdza przezroczystość pływającego linku zamiast jego kontenera; oba problemy są starsze niż kawałek 2. `components/klient/SelectQuoteButton.test.tsx` pada też bez zmian z tego kawałka.
