# 0090. Przebieg strony publicznej pod inwestora

**Date**: 2026-11-23
**Status**: In Progress

## Summary

Strona publiczna przestaje prowadzić klienta indywidualnego do zakupu jednego domu i prowadzi każdego inwestora do jednego zapytania ModularProjects. Ten spec ustala, które ekrany zostają, które zmieniają rolę, a które znikają (przekierowania na stałe, kod zostaje do osobnego kroku porządkowego). Ceny producentów znikają ze strony, próg „od 3 domów” znika, a strona główna dostaje dwoje drzwi: „Mam projekt” i „Szukam pomysłu”. Koszyk zapytania, klasy cenowe i rodzaj obiektu to etap 3; do tego czasu przyciski prowadzą wprost do formularza `/project-request`.

## Requirements

Dokument nadrzędny: [docs/scope/kierunek-inwestycje.md](../../scope/kierunek-inwestycje.md). Ten spec realizuje jego etap 2.

**User stories**:
- Jako inwestor z gotowymi rysunkami chcę od razu ze strony głównej przejść do zapytania, żeby nie szukać drogi przez katalog.
- Jako inwestor bez gotowego projektu chcę zobaczyć inspiracje (zdjęcia, rodzaj, metraż), żeby opisać, jak ma wyglądać moja inwestycja.
- Jako inwestor z jedną willą chcę złożyć zapytanie tą samą drogą co duży projekt, bez progu liczby domów.
- Jako inwestor oglądający model chcę jednym przyciskiem przejść do zapytania z tym modelem wpisanym jako inspiracja.
- Jako ModularHub chcę, żeby strona nie pokazywała dokładnych cen producentów i nie obiecywała rzeczy, których nie robimy (za darmo, realizacja, ocena zgodności).

**Acceptance criteria**:

Strona główna
- **AC-1**: Hero strony głównej pokazuje dwoje drzwi zamiast karty wyszukiwania (`SearchCard`): „Mam projekt” prowadzi do `/{locale}/project-request`, „Szukam pomysłu” prowadzi do `/{locale}/results`. Zdjęcie tła i przezroczysty nagłówek ze spec 0025 zostają.
- **AC-2**: Sekcje strony głównej w tej kolejności: hero z drzwiami, `FeaturedProjectShowcase` (bez ceny, poza tym bez zmian), zapowiedź inspiracji (do czterech zdjęć opublikowanych produktów różnych rodzin, bez ceny i bez producenta, z linkiem do `/results`), „Jak działa ModularProjects” (cztery kroki: opisujesz inwestycję, zweryfikowani producenci składają oferty, dostajesz podsumowanie, łączymy Cię z wybranym producentem), liczby producentów bez nazw (liczba zweryfikowanych producentów, liczba opublikowanych modeli, liczba krajów rynku z `lib/countries.ts`), `ProducerInvite` (bez zmian), zamknięcie z tymi samymi dwojgiem drzwi, FAQ. Na stronie nie ma `ComplianceEngineShowcase`, `CompareHomesTeaser`, `HowItWorksExplainer`, `ProducerShowcase` ani `ClosingCta`.
- **AC-3**: Po przewinięciu hero pojawia się pływający przycisk „Zgłoś projekt” prowadzący do `/project-request` (zastępuje `FloatingSearchButton`).
- **AC-4**: Żaden tekst strony publicznej, metadanych SEO ani maila do inwestora (pl, en, de, nl) nie mówi o darmowej usłudze, nie obiecuje realizacji ani gwarancji budowy, nie pokazuje oceny zgodności i nie wspomina progu „od 3 domów” ani liczby dopasowanych producentów. Sprawdza to test na plikach `messages/*.json`.

Zapytanie
- **AC-5**: `/project-request` przyjmuje liczbę domów od 1. Ograniczenie w bazie `project_request_unit_count` (usunięte po nazwie i dodane na nowo) to `unit_count >= 1`. Formularz nie ma wskazówki dla 1 do 2 domów, a walidacja serwera (oba schematy w `lib/project-request-actions.ts`, `createRequestOnBehalf`, `reopenRequest`) przyjmuje 1. Żaden tekst w `messages/*.json` (formularz, panel inwestora, panel producenta, maile, metadane) nie mówi „od 3 domów”. Istniejące wiersze nie zmieniają się.
- **AC-6**: Adres `/project-request?inspiration=<ścieżka>` wpisuje do pola uwag linijkę „Inspiracja: <pełny adres>” po zamontowaniu formularza w przeglądarce (efekt po stronie klienta, ten sam wzorzec co `useCountryHint`, bez różnic przy hydracji), tylko gdy pole uwag jest puste. Tekst wpisany przez inwestora nigdy nie jest nadpisany. Inwestor może linijkę zmienić albo usunąć. Ścieżka spoza dozwolonych (strona produktu dowolnej rodziny w bieżącym języku albo `/commercial-displays`) jest ignorowana bez błędu.

Strony produktu (wszystkie rodziny: `/project/[slug]`, `/sauna/[slug]`, `/outdoor-kitchen/[slug]`, `/outdoor-tv/[slug]`)
- **AC-7**: Strona produktu nie pokazuje żadnej kwoty: ceny wariantu, „ceny od”, kwot w tabeli standardów, cen opcji ani sumy konfiguratora. Dane strukturalne (JSON-LD) nie mają `Offer` ani ceny. Tabela standardów pokazuje zakres każdego standardu. Konfigurator pokazuje grupy i opcje jako możliwe warianty, bez kwot; wybór wariantu układu i rzuty działają jak dziś.
- **AC-8**: Strona produktu nie ma przycisku ulubionych ani modala zapytania ilościowego (`BulkProductInquiryModal`). Ma przycisk „Zapytaj w ModularProjects”, który prowadzi do `/project-request?inspiration=<ścieżka tej strony>`. Ten sam przycisk zastępuje przycisk zapytania hurtowego w sekcji zastosowań komercyjnych (spec 0081).
- **AC-9**: Nazwa producenta, sekcja „Sposób współpracy” i realizacje producenta zostają, ale nazwa jest zwykłym tekstem, bez linku do `/producers/[id]`.

Ściana inspiracji i kategorie
- **AC-10**: `/results` ma własny tytuł, opis i canonical (adres kanoniczny) w czterech językach. Widok bez filtrów jest indeksowany, widok z dowolnym filtrem ma `noindex`.
- **AC-11**: Karta na `/results` pokazuje zdjęcie, nazwę modelu, rodzinę i metraż. Nie pokazuje ceny, producenta, przycisku ulubionych ani pola do porównania. Filtry to tylko rodzina produktu i metraż. Stare parametry adresu (cena, filtry techniczne, sortowanie, producent, wyszukiwanie, kraj) są ignorowane bez błędu.
- **AC-12**: `/sauna` i `/outdoor-kitchen` zostają pod tym samym adresem, z tym samym canonical i własnym tytułem. Treść to ściana inspiracji z ustaloną rodziną i krótkim wstępem dla inwestora. Nie ma porównania, filtra ceny ani filtra producenta; zostaje tylko filtr wielkości (sauna: liczba miejsc). Widok z filtrem ma `noindex`.
- **AC-13**: `/commercial-displays` zostaje stroną produktową, ale nie renderuje własnego formularza. Przycisk zapytania prowadzi do `/project-request?inspiration=/{locale}/commercial-displays`.

Wyłączona ścieżka
- **AC-14**: Te adresy przekierowują na stałe (308) we wszystkich czterech językach:

  | Stary adres | Dokąd |
  |---|---|
  | `/inquiry`, `/inquiry/*` poza `claim` | `/project-request` |
  | `/inquiry/claim/*`, `/fulfillment` | `/panel/quotes` |
  | `/compare`, `/verified-manufacturers` | `/results` |
  | `/producers`, `/producers/*`, `/plot` | `/` (strona główna języka) |
  | `/panel/inquiries`, `/panel/inquiries/*`, `/panel/favorites` | `/panel/quotes` |

  Reguła `/inquiry/claim/*` jest sprawdzana przed regułą `/inquiry`. Stare polskie adresy z `OLD_CUSTOMER_ROUTES` w `proxy.ts` (`klient/zapytanie`, `klient/dzialka`, `klient/realizacja`, `klient/panel/zapytania`, `klient/panel/ulubione`) przekierowują od razu na adres docelowy z tej tabeli, jednym skokiem. Parametry starego adresu są odrzucane. Każdy adres dostaje przekierowanie w tym samym kawałku, w którym znika ostatni link do niego (Build plan).

- **AC-15**: Mapa strony (`app/sitemap.ts`) nie zawiera `/producers` ani `/verified-manufacturers`; produkty i pozostałe stałe strony zostają.
- **AC-16**: Nowych wierszy `bulk_product_inquiry` nie da się już utworzyć z żadnego ekranu: modal znika, a formularz admina „w imieniu klienta” oferuje tylko wolne zapytanie. Istniejące wiersze dalej są widoczne w panelu admina i panelu producenta bez zmian.
- **AC-17**: Kod starej ścieżki (sprawy doradcze 0048, gość 0066, `/inquiry`, ulubione, porównanie, `/plot`, `/fulfillment`, `bulk_product_inquiry`) nie jest usuwany w tym specu, ale żaden link w interfejsie do niego nie prowadzi. Test przeszukuje komponenty i strony części publicznej i panelu inwestora pod kątem linków do adresów już przekierowanych; uruchamiany na końcu każdego kawałka.

Ceny
- **AC-22**: Żadna strona publiczna nie pokazuje kwoty z danych producenta: karty (`ResultCard`, `PopularHomeCard`, zapowiedź inspiracji, `CategoryShowcase`), `FeaturedProjectShowcase`, strony produktu wszystkich rodzin, `/commercial-displays`, filtry ceny (`SaunaFilterBar`, `OutdoorKitchenFilterBar`) ani dane strukturalne (`HomeStructuredData`, JSON-LD produktów). Wpisy ModularProjects (`/modularprojects`) nie zawierają cen producentów, więc zostają bez zmian. Test renderuje po jednej stronie produktu każdej rodziny i `/commercial-displays` i nie znajduje kwoty w EUR ani `"offers"`.

Menu, stopka i panel
- **AC-18**: Główne menu: „Inspiracje” z podmenu (Domy `/results?family=dom`, Sauny `/sauna`, Kuchnie ogrodowe `/outdoor-kitchen`, Ekrany `/commercial-displays`), „Zgłoś projekt” (`/project-request`), „Realizacje” (`/modularprojects`), „Dla producentów” (`/producer`), „Kontakt”. Zalogowany inwestor ma w menu konta „Moje zapytania” (`/panel/quotes`) i ustawienia. Nigdzie nie ma „Ulubionych” (`SiteHeader` w wersji komputerowej i mobilnej, `SiteHeaderMenuNav`, strona `not-found`, liczniki ulubionych w kontekście konta). Stopka nie linkuje do żadnego adresu z AC-14.
- **AC-19**: Pasek boczny panelu inwestora (`ClientPanelSidebar`) nie ma pozycji „Zapytania” (sprawy doradcze) ani „Ulubione” i nie liczy już ich liczników; zostają „Moje zapytania” (`/panel/quotes`), ustawienia, weryfikacja i pomoc. Puste stany panelu nie odsyłają do spraw ani ulubionych.

Pomiar i regresja
- **AC-20**: Dwa nowe zdarzenia PostHog po stronie przeglądarki, tylko po zgodzie na analitykę (ten sam mechanizm co dzisiejsze odsłony): `entry_door_selected` z `door` (`project` albo `idea`) i `location` (`hero` albo `closing`), oraz `request_cta_clicked` z `source` (`product`, `commercial_displays`, `floating`, `menu`). Bez danych osobowych. Zdarzenie wychodzi przez `sendBeacon`, bo klik od razu przenosi na inną stronę; gdy PostHog jeszcze się nie załadował, zdarzenie jest pomijane, a nie wstrzymuje przejścia. Bez zgody nie wychodzi żadne wywołanie.
- **AC-21**: Strona producenta, panel producenta i proces ModularProjects (spec 0070) działają jak przed zmianą. `npm run build`, `npm run test` i `npm run check:translations` przechodzą po każdym kawałku. Testy e2e odwiedzające adres przekierowany w danym kawałku są w tym samym kawałku usuwane albo zamieniane na testy przekierowań.

## Decision

**Chosen option**: Option 1: wyłączyć starą ścieżkę i przebudować przebieg w pięciu kawałkach, bez flagi funkcji, kod usunąć osobnym krokiem po etapie 3.

Przebieg strony zmieniamy na miejscu (te same adresy tam, gdzie mają wartość SEO), starą ścieżkę wyłączamy przekierowaniami 308 i usuwamy jej kod dopiero w osobnym specu porządkowym.

**Implementation skills**: `nextjs-app-router-patterns` (`wshobson/agents`, `.agents/skills/nextjs-app-router-patterns/`) · `drizzle` (`bobmatnyc/claude-mpm-skills`, `.agents/skills/drizzle/`) · `zod` (`pproenca/dot-skills`, `.agents/skills/zod/`) · `posthog-instrumentation` (`posthog/posthog-for-claude`, `.agents/skills/posthog-instrumentation/`) · `vitest` (`antfu/skills`, `.agents/skills/vitest/`) · `playwright-cli` (`microsoft/playwright-cli`, `.agents/skills/playwright-cli/`)

## Rationale

Reasoning and options: see [rationale.md](rationale.md).

## Feature design

**Inwentarz ekranów** (los każdego ekranu publicznego):

| Ekran | Los |
|---|---|
| `/` strona główna | zmienia rolę (AC-1 do AC-3) |
| `/results` | zmienia rolę: ściana inspiracji (AC-10, AC-11) |
| `/sauna`, `/outdoor-kitchen` | zmieniają rolę: ściana z ustaloną rodziną (AC-12) |
| `/project/[slug]` i inne strony produktu | zmieniają rolę: szczegół inspiracji (AC-7 do AC-9) |
| `/project-request` | zostaje, jedyne zapytanie (AC-5, AC-6) |
| `/commercial-displays` | zostaje, zapytanie przez ModularProjects (AC-13) |
| `/modularprojects`, `/producer`, `/contact`, `/help`, `/privacy`, `/login`, `/registration` | bez zmian |
| `/inquiry`, `/inquiry/claim`, `/compare`, `/plot`, `/fulfillment`, `/producers`, `/verified-manufacturers` | znikają (AC-14) |
| panel: `/panel/quotes`, ustawienia, weryfikacja, pomoc | zostają (AC-19) |
| panel: `/panel/inquiries`, `/panel/favorites` | znikają (AC-14) |

**Data model sketch**:
- Bez nowych tabel i kolumn.
- `project_request`: ograniczenie `project_request_unit_count` zmienia się z `unit_count >= 1 AND (is_platform_owned OR unit_count >= 3)` na `unit_count >= 1`. `is_platform_owned` zostaje (spec 0077).
- `bulk_product_inquiry`: bez zmian w schemacie, przestaje dostawać nowe wiersze. Ograniczenie `>= 3` zostaje do kroku porządkowego.
- Limit trzech nierozstrzygniętych zapytań na jeden e mail (0070 AC-38) bez zmian.

**API surface** (akcje serwera i parametry adresu, bez nowych akcji):

| Element | Zmiana | Wejście | Błędy |
|---|---|---|---|
| `submitProjectRequest` | `unitCount` od 1 | jak dziś | `email_limit` jak dziś |
| `createRequestOnBehalf` (admin) | tylko wolne zapytanie, `unitCount` od 1 | jak dziś bez rodzaju „produkt” | jak dziś |
| `reopenRequest` | walidacja liczby od 1 | jak dziś | jak dziś |
| `submitBulkProductInquiry`, akcja formularza ekranów | bez zmian w kodzie, żaden ekran ich nie woła | | |
| `/project-request?inspiration=` | nowy parametr, czytany w przeglądarce | ścieżka strony produktu albo `/{locale}/commercial-displays` | niedozwolona ścieżka: ignorowana |

**Rozstrzygnięcia szczegółów (RECOMMEND)**:
- Przekierowania w `proxy.ts`, w nowej tablicy obok `OLD_CUSTOMER_ROUTES`, zawsze 308 i z zachowaniem języka; parametry starego adresu są odrzucane, bo żaden z nich nie ma sensu w nowym miejscu. Lepsze niż `next.config.ts` `redirects`, bo cała obsługa języka i starych tras już żyje w `proxy.ts`. Drugi wybór: `redirects` w konfiguracji.
- Parametr `inspiration` czytany w przeglądarce (strona `/project-request` jest statyczna, ten sam wzorzec co `useCountryHint`). Dozwolona ścieżka zaczyna się od `/{locale}/project/`, `/{locale}/sauna/`, `/{locale}/outdoor-kitchen/`, `/{locale}/outdoor-tv/` (z jednym segmentem sluga ze znaków `a-z0-9-`) albo jest równa `/{locale}/commercial-displays`. Pełny adres składany z `window.location.origin`. Drugi wybór: przekazywać slug i czytać nazwę z bazy na serwerze, co psuje statyczne renderowanie.
- Liczby producentów (AC-2) czytane serwerowo z bazy przez nową funkcję w `lib/data/` (zweryfikowani producenci, opublikowane produkty), w tej samej pamięci podręcznej co dzisiejsza sekcja producentów, z `Promise.allSettled` jak reszta strony głównej (spec 0073): przy błędzie sekcja się nie renderuje.
- Zapowiedź inspiracji używa tych samych danych co dzisiejsze `PopularHomes`, dobiera do czterech produktów z różnych rodzin (najpierw różne rodziny, potem kolejne domy), tylko ze zdjęciem.
- Zdarzenia przeglądarki dochodzą jako nowa funkcja w `lib/observability/analytics-client.ts` (ta sama zgoda co `trackPageview`); nowe nazwy dochodzą do typów zdarzeń. Drugi wybór: zdarzenia serwerowe, ale klik w link nie przechodzi przez serwer.
- Teksty robocze w czterech językach piszemy przy budowie, w tonie kierunku (krótko, z liczbami, „łączymy i porównujemy”); etap 4 je dopracowuje. Klucze dawnych sekcji zostają do kroku porządkowego, jeśli usunięcie psuje testy innych ekranów.
- Bez flagi funkcji: zmiany to głównie usunięcia i nowe linki, każdy kawałek cofa jeden revert albo cofnięcie wdrożenia na Vercel.

**Key invariants**:
- Na stronie publicznej nie ma żadnej kwoty z danych producenta (karty, strona produktu, JSON-LD).
- Każdy przycisk zapytania na stronie publicznej prowadzi do `/project-request`.
- Żaden link w interfejsie nie prowadzi do adresu z AC-14.
- Kraj nadal tylko wypełnia formularz (spec 0082), nie filtruje.

**Security model**:
- Bez nowych akcji i bez zmian uprawnień. Parametr `inspiration` trafia tylko do pola tekstowego, które serwer i tak waliduje jak każdą uwagę; lista dozwolonych ścieżek blokuje wstawianie obcych linków.
- Przekierowanie `/inquiry/claim/*` nie loguje nikogo: `/panel/quotes` wymaga sesji jak dziś.
- Dane osobowe: zdarzenia AC-20 nie niosą danych osobowych.

**Configuration required**: brak nowych zmiennych.

**Critical test scenarios**:
- Happy path: strona główna, klik „Mam projekt”, formularz, zapytanie o 1 dom zapisane, verifies **AC-1**, **AC-5**.
- Happy path: strona produktu, „Zapytaj w ModularProjects”, uwagi zawierają adres produktu, verifies **AC-8**, **AC-6**.
- Edge: `?inspiration=https://obca.strona` albo `/pl/results`: pole uwag puste, bez błędu, verifies **AC-6**.
- Edge: pole uwag z wpisanym tekstem nie jest nadpisane przy powrocie na stronę, verifies **AC-6**.
- Brak cen: po jednej stronie produktu każdej rodziny (dom z wariantami, opcjami płatnymi i tabelą standardów, sauna, kuchnia ogrodowa, outdoor tv) i `/commercial-displays`: w HTML nie ma kwoty w EUR ani `"offers"` w JSON-LD, verifies **AC-7**, **AC-22**.
- Przekierowania: każdy wiersz tabeli AC-14 w `pl` i `de` zwraca 308 na właściwy adres; `/pl/inquiry`, `/pl/inquiry/claim/x` i stare `/pl/klient/zapytanie` trafiają na cel jednym skokiem, verifies **AC-14**.
- Linki: test nie znajduje w części publicznej i panelu inwestora linku do adresu przekierowanego w zakończonych kawałkach, verifies **AC-17**.
- Analityka: bez zgody klik w drzwi nie wywołuje PostHog; ze zgodą wychodzi jedno zdarzenie z właściwymi polami, verifies **AC-20**.
- Stare parametry: `/results?priceMax=100000&sort=price&producer=x` renderuje się bez błędu i z `noindex`, verifies **AC-10**, **AC-11**.
- Baza: wstawienie `project_request` z `unit_count = 1` przechodzi, z `0` odpada, verifies **AC-5**.
- Teksty: test na `messages/*.json` nie znajduje fraz zakazanych w AC-4 w czterech językach, verifies **AC-4**.
- Regresja: panel producenta otwiera ogłoszenie ModularProjects i składa ofertę jak dziś, verifies **AC-21**.

## Build plan

Pięć kawałków w kolejności wdrożenia; każdy kawałek idzie na produkcję osobno i jest sprawdzany przed następnym. Zasada: adres dostaje przekierowanie w tym samym kawałku, w którym znika ostatni link do niego, więc między wdrożeniami żaden przycisk nie odbija inwestora w przypadkowe miejsce. Na końcu każdego kawałka: build, testy, `check:translations` i test linków z AC-17.

**Kawałek 1: jedna ścieżka**
1. Migracja: usunięcie ograniczenia `project_request_unit_count` po nazwie i dodanie go jako `unit_count >= 1` (`lib/db/schema.ts`, `npm run db:generate`); walidacja od 1 w obu schematach `lib/project-request-actions.ts`, w `createRequestOnBehalf` i `reopenRequest`; usunięcie wskazówki dla 1 do 2 domów i wszystkich tekstów „od 3 domów” w `messages/*.json` (formularz, panel inwestora, panel producenta, maile, metadane `/project-request`); poprawione testy, które dziś sprawdzają odrzucenie poniżej 3, satisfies **AC-5**
2. Parametr `inspiration` w `ProjectRequestFlow` (efekt po zamontowaniu, lista dozwolonych ścieżek) z testami, satisfies **AC-6**
3. Wszystkie wejścia do zapytania prowadzą do `/project-request?inspiration=`: przycisk „Zapytaj w ModularProjects” na stronach produktu każdej rodziny zamiast przycisku zapytania i `BulkProductInquiryModal` (także w sekcji zastosowań 0081), `/commercial-displays` bez własnego formularza, formularz admina „w imieniu klienta” tylko z wolnym zapytaniem, satisfies **AC-8**, **AC-13**, **AC-16**
4. Przekierowania `/inquiry` i `/inquiry/*` poza `claim` (razem ze starym `klient/zapytanie`) w `proxy.ts`, e2e odwiedzające `/inquiry` usunięte albo zamienione na testy przekierowań, test linków z AC-17, satisfies **AC-14**, **AC-17**, **AC-21**

**Kawałek 2: ceny, ulubione i porównanie**
5. Usunięcie wszystkich kwot z AC-22 naraz (strony produktu: wariant, cena od, tabela standardów jako zakres, konfigurator bez kwot i sumy, JSON-LD bez `Offer`; karty, `FeaturedProjectShowcase`, `CategoryShowcase`, filtry ceny), satisfies **AC-7**, **AC-22**
6. Usunięcie ulubionych, porównania i paska shortlisty wszędzie (karty, strony produktu, `SiteHeader` w obu wersjach, `SiteHeaderMenuNav`, `not-found`, liczniki w kontekście konta, pozycja „Ulubione” w pasku panelu), nazwa producenta bez linku, przekierowania `/compare` i `/panel/favorites` (razem ze starym `klient/panel/ulubione`), satisfies **AC-8**, **AC-9**, **AC-14**, **AC-18**, **AC-19**

**Kawałek 3: ściana inspiracji i kategorie**
7. `/results`: metadane w czterech językach, `noindex` dla filtrów, karta ze zdjęciem, nazwą, rodziną i metrażem, filtry tylko rodzina i metraż, stare parametry ignorowane, satisfies **AC-10**, **AC-11**
8. `/sauna` i `/outdoor-kitchen` jako ściana z ustaloną rodziną, wstęp, tylko filtr wielkości, satisfies **AC-12**

**Kawałek 4: strona główna, menu, stopka**
9. Hero z dwojgiem drzwi, nowa kolejność sekcji, zapowiedź inspiracji, „Jak działa ModularProjects”, liczby producentów, zamknięcie z drzwiami, pływający „Zgłoś projekt”, satisfies **AC-1**, **AC-2**, **AC-3**
10. Menu i stopka według AC-18; przekierowania `/producers`, `/producers/*` i `/verified-manufacturers`, usunięcie ich z mapy strony, satisfies **AC-14**, **AC-15**, **AC-18**
11. Zdarzenia `entry_door_selected` i `request_cta_clicked` z testami zgody, satisfies **AC-20**

**Kawałek 5: panel, teksty i SEO**
12. Sprawdzenie na produkcji przed wdrożeniem: liczba otwartych spraw doradczych, nieodebranych linków gościa i otwartych zapytań z shortlisty; wynik zapisany w tym specu. Gdy którakolwiek liczba jest większa od zera, stop i decyzja Stanisława, co z nimi zrobić, satisfies **AC-14**
13. Pasek panelu bez pozycji „Zapytania” i jej licznika, puste stany panelu; przekierowania `/panel/inquiries`, `/panel/inquiries/*`, `/inquiry/claim/*`, `/fulfillment`, `/plot` (razem ze starymi `klient/panel/zapytania`, `klient/realizacja`, `klient/dzialka`), satisfies **AC-14**, **AC-19**
14. Teksty robocze w czterech językach (FAQ, metadane strony głównej, kategorii i `/results`), test fraz zakazanych na `messages/*.json`, satisfies **AC-4**
15. Przegląd regresji: build, testy jednostkowe, e2e procesu ModularProjects i panelu producenta, test linków, satisfies **AC-17**, **AC-21**

## Migration plan

**Strategy**: strangler (nowy przebieg na tych samych adresach, stara ścieżka wyłączona przekierowaniami, kod usuwany później).
**Phases**: pięć kawałków z Build plan, każdy osobne wdrożenie.
**Rollback**: revert commita kawałka albo cofnięcie wdrożenia na Vercel. Migracja z kawałka 1 tylko luzuje ograniczenie, więc stary kod dalej z nią działa; cofnięcie samej migracji jest możliwe tylko, gdy nie ma jeszcze zapytań o 1 lub 2 domy (inaczej ograniczenie zostaje luźne, a kod waliduje próg sam).
**Risks**: przekierowania mogą złapać za szeroki prefiks albo tworzyć łańcuch z tablicą starych polskich adresów (test każdego wiersza AC-14 i starych adresów); linki z dawnych maili (sprawy, gość) trafiają na `/panel/quotes` bez kontekstu, dlatego krok 12 liczy je na produkcji przed kawałkiem 5; przez kilka dni Google widzi 308 i nowe tytuły, co może chwilowo zmienić pozycje; usunięcie cen zostawia inwestora bez orientacji cenowej do etapu 3.

## Consequences

**Positive**:
- Jedna droga do zapytania dla każdego inwestora, także z jedną willą.
- Strona przestaje pokazywać ceny producentów i obiecywać rzeczy spoza naszej roli.
- Strony z wartością SEO (`/results`, kategorie, produkty) zostają pod swoimi adresami.

**Negative / tradeoffs**:
- Do etapu 3 inwestor nie widzi żadnej orientacji cenowej.
- Nazwa producenta na stronie produktu zostaje, więc ochrona przed omijaniem platformy jest tylko częściowa (decyzja z rozmowy, do przeglądu).
- Martwy kod starej ścieżki żyje w repozytorium do kroku porządkowego i trzeba go nie ruszać.
- Teksty robocze będą pisane dwa razy (teraz i w etapie 4).

**Neutral**:
- Status speców: 0014, 0015, 0025, 0034, 0035, 0073, 0081, 0083 częściowo zastąpione przez ten spec; 0060 zastąpiona w całości (karta wyszukiwania z podkategoriami znika z hero). Spec 0029 dotyczy sekcji, której już nie ma na stronie głównej.
- Dawne zdarzenia (`product_favorited`, `query_sent`, `bulk_product_inquiry_submitted`) przestają się pojawiać.

## Follow-up

- [ ] Spec porządkowy po etapie 3: usunięcie kodu, testów, tras i tabel starej ścieżki (sprawy doradcze, gość, `/inquiry`, ulubione, porównanie, `/plot`, `/fulfillment`, `bulk_product_inquiry`, formularz ekranów 0083, klucze tłumaczeń usuniętych sekcji, ekrany spraw w adminie).
- [ ] Etap 3 zastępuje pływający „Zgłoś projekt” paskiem „Twoje zapytanie”, a przycisk „Zapytaj w ModularProjects” przyciskiem „Dodaj do zapytania”; parametr `inspiration` staje się wtedy zbędny.
- [ ] Wrócić do decyzji o nazwie producenta na stronie produktu (dziś zostaje).
- [ ] SEO: indeksowane strony docelowe pod rodzaje obiektu (np. domki wypoczynkowe, zakwaterowanie pracowników), gdy etap 3 doda pole rodzaju obiektu.
- [ ] Etap 4: ostateczne teksty w czterech językach w miejsce roboczych.
- [ ] Sprawdzić w Google Search Console po kawałku 3 i 5, czy przekierowane adresy wypadają z indeksu, a `/results` i kategorie się utrzymują.
