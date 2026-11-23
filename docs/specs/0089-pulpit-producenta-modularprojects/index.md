# 0089. Pulpit producenta wokół ModularProjects: trzy najnowsze projekty i najważniejsze akcje

**Date**: 2026-11-23
**Status**: In Progress

## Summary

Producenci wyceniają dziś w praktyce tylko ModularProjects, a pulpit dalej mówi głównie o starych zapytaniach, których nic już nie tworzy. Pulpit dostaje sekcję z trzema najnowszymi projektami do wyceny (najpierw te, których ta osoba jeszcze nie otworzyła) i jedną listę najważniejszych akcji w stałej kolejności: wybrana oferta, termin mija w ciągu 3 dni, odrzucona oferta, stan profilu zdolności. Zapytania o produkt na pulpit nie trafiają wcale. Jedyna zmiana w bazie to kolumna na ofercie, która zapamiętuje, że firma zobaczyła decyzję klienta.

Zmienia spec [0074](../0074-redesign-panelu-producenta/index.md) AC-3 i AC-5 (blok reakcji i pierwszy kafelek). Prawa kolumna pulpitu (karta „Dokończ profil”, a po 0087 „Pierwsze kroki”), menu i jego liczniki (0088) zostają bez zmian.

## Rationale

Reasoning and options: see [rationale.md](rationale.md).

## Requirements

**User stories**:
- Jako producent wchodzę na pulpit i od razu widzę najnowsze projekty ModularProjects, które mogę wycenić, a te jeszcze nieotwarte są na górze.
- Jako producent widzę w jednym miejscu, co jest najpilniejsze: że klient wybrał moją ofertę, że termin oferty zaraz minie, że moja oferta przegrała, albo że profil zdolności blokuje mi zlecenia.
- Jako producent nie widzę na pulpicie rzeczy, na które i tak nie reaguję (stare zapytania sprzed przepływu doradczego, zapytania o produkt).

**Acceptance criteria** (kontrakt, każde kryterium można sprawdzić osobno):

*Zbiór projektów (wspólny dla sekcji, terminów i kafelka)*
- **AC-1**: „Projekt do wyceny” to `project_request` spełniający dokładnie warunki `getBoardWithoutQuoteCount`: status `open`, `quoted` albo `published`, `selected_quote_id IS NULL`, `deadline_at >= now()`, dopasowany regułą `producerMatchesProjectRequestSql(producerId)` (więc producent bez zatwierdzonej weryfikacji wolumenowej dostaje tylko projekty własne ModularHub, spec 0077 AC-9) i bez żadnej oferty (`project_quote`) tego producenta. `bulk_product_inquiry` nie pojawia się nigdzie na pulpicie: ani w sekcji, ani w akcjach, ani w kafelkach.

*Sekcja „ModularProjects”*
- **AC-2**: Pulpit pokazuje sekcję z nagłówkiem „ModularProjects” i najwyżej trzema projektami z AC-1. Kolejność: najpierw projekty bez wiersza `project_request_view` zalogowanego użytkownika (nieotwarte, ta sama definicja co etykieta „Nowe” i licznik menu z 0088), od najnowszego `created_at`; wolne miejsca dopełniają otwarte, też od najnowszego. Wybór i sortowanie robi jedno zapytanie SQL z `LIMIT 3`.
- **AC-3**: Karta projektu pokazuje: nazwę (tytuł dla projektu własnego ModularHub, w innym razie nazwę kraju, jak na tablicy), etykietę „Nowe” przy nieotwartym, liczbę domów i rodziny produktów (np. „28 domów · Dom, Sauna”) oraz termin ofert jako datę. Gdy do terminu zostały najwyżej 3 dni, termin ma wyróżnienie tekstem („za 2 dni”, „dziś”), nie samym kolorem. Cała karta jest jednym linkiem do `/producer/panel/board/[id]`. Karta nie pokazuje żadnych danych kontaktowych inwestora (te same kolumny co tablica, `BOARD_COLUMNS`).
- **AC-4**: Nagłówek sekcji ma link „Zobacz wszystkie (N)” do `/producer/panel/board`, gdzie N to liczba projektów z AC-1 (`getBoardWithoutQuoteCount`). Przy N równym 0 sekcja zostaje i mówi „Nie ma nowych projektów do wyceny” z linkiem do tablicy. Producent bez zatwierdzonej weryfikacji wolumenowej, który nie ma żadnego projektu, widzi zamiast tego zdanie, że po zatwierdzeniu profilu zdolności zobaczy tu projekty inwestorów, z linkiem do `/producer/panel/capacity`.
- **AC-5**: Sekcja stoi pod listą akcji i nad kafelkami w lewej kolumnie. Na wąskim ekranie kolejność to: akcje, projekty, kafelki, prawa kolumna. Układ działa od 320 px szerokości, w obu motywach.

*Lista „Najważniejsze akcje”*
- **AC-6**: Blok „Wymaga Twojej reakcji” z 0074 AC-3 zostaje zastąpiony blokiem „Najważniejsze akcje”. Nie ma w nim już wierszy „N zapytań czeka na ofertę”, „Klient podjął decyzję w sprawie Twojej oferty” (stare oferty `legacy_direct`) ani „N ogłoszeń czeka na Twoją wycenę”.
- **AC-7**: Blok składa się z wierszy w tej kolejności grup (w grupie kolejność podana przy każdej):
  1. **Wybrana oferta**: jeden wiersz na `project_request`, w którym producent ma ofertę o statusie `accepted` z `producer_decision_viewed_at IS NULL`. Tytuł „Klient wybrał Twoją ofertę”, dla projektu własnego ModularHub „ModularHub wybrał Twoją ofertę”. Kolejność: najnowsze `project_request.selected_at` najpierw.
  2. **Termin mija**: jeden wiersz na projekt z AC-1, którego `deadline_at` przypada w ciągu najbliższych 3 dni (`deadline_at <= now() + interval '3 days'`). Tytuł „Termin oferty mija za N dni” albo „Termin oferty mija dziś”. Kolejność: najbliższy termin najpierw.
  3. **Odrzucona oferta**: jeden wiersz na `project_request`, w którym producent ma ofertę `rejected` z `producer_decision_viewed_at IS NULL` i żadnej oferty `accepted`. Tytuł „Klient wybrał innego producenta”, dla projektu własnego „ModularHub wybrał inną ofertę”. Kolejność jak w grupie 1.
  4. **Profil zdolności**: wiersz z 0074 AC-4 (nie złożono, czeka, odrzucono), tylko dla producenta bez zatwierdzonej weryfikacji.

  Wiersze grup 1 do 3 mają linijkę szczegółu z nazwą projektu (jak w AC-3) i liczbą domów, a przycisk prowadzi do `/producer/panel/board/[id]`. Brane są tylko oferty z `project_request_id`, nigdy z `bulk_product_inquiry_id`. Znaczenie wiersza niesie tekst, kropka koloru jest tylko dodatkiem.
- **AC-8**: Widoczne są pierwsze trzy wiersze. Pozostałe są pod przyciskiem „Pokaż więcej (N)”, który rozwija je w tym samym bloku, działa z klawiatury i ma stan rozwinięcia dostępny dla czytnika ekranu. Przy trzech lub mniej wierszach przycisku nie ma. Bez żadnego wiersza blok mówi „Nic nie czeka na Twoją reakcję”.
- **AC-9**: Projekt może jednocześnie stać w sekcji (AC-2) i w grupie „Termin mija” (AC-7). To zamierzone, bo każde miejsce mówi o czymś innym.

*Zobaczenie decyzji*
- **AC-10**: Otwarcie `/producer/panel/board/[id]` przez dowolnego członka firmy ustawia `producer_decision_viewed_at = now()` na wszystkich ofertach tego producenta do tego `project_request` (także wariantach z 0077) o statusie `accepted` albo `rejected` z wartością `NULL`. Zapis robi istniejąca akcja `markProjectRequestViewed` (wołana z `MarkProjectRequestViewed` po zamontowaniu strony, nigdy w renderze ani prefetchu), z tą samą kontrolą dostępu co dziś. Wartość nigdy nie jest cofana. Błąd zapisu jest cichy dla użytkownika i trafia do `captureError`.
- **AC-11**: Po wdrożeniu migracji żadna decyzja podjęta przed wdrożeniem nie pokazuje się jako akcja: migracja wypełnia `producer_decision_viewed_at` istniejącym ofertom `accepted` i `rejected`.

*Kafelki*
- **AC-12**: Pierwszy kafelek z 0074 AC-5 („Otwarte zapytania”) zmienia się na „ModularProjects do wyceny”: wartość to N z AC-4, linijka „N nowych” (liczba z `getUnopenedBoardCount` dla zalogowanego użytkownika) pokazuje się, gdy jest większa od zera, link prowadzi do `/producer/panel/board`. Kafelki „Moje wyceny” i „Aktywne produkty” bez zmian.

*Ogólne*
- **AC-13**: `producerId` pochodzi z sesji (`requirePanelProducerSession` i `getProducerIdForUser`), a „nieotwarte” liczy się dla `session.user.id`. Nic na pulpicie nie bierze identyfikatora producenta ani użytkownika z przeglądarki.
- **AC-14**: Nowe teksty są w `messages/pl.json`, `en.json`, `de.json` i `nl.json` (przestrzeń `ProducerPanelPage`) z prawdziwym tłumaczeniem. Nazwa ModularProjects nie jest tłumaczona (0076 AC-5). Klucze usuniętych wierszy (AC-6) i starego kafelka znikają ze wszystkich czterech plików.
- **AC-15**: Menu panelu i jego liczniki, lista „Zapytania”, tablica, szczegół zapytania o produkt i prawa kolumna pulpitu działają jak przed zmianą.

## Decision

**Chosen option**: Option 2: pulpit wokół ModularProjects, jedna lista akcji z priorytetem i jedna kolumna „widziane” na ofercie.

Pulpit pokazuje tylko to, co producent dziś naprawdę wycenia (projekty z tablicy), a lista akcji zastępuje blok reakcji z 0074. Decyzję uznajemy za zobaczoną przez firmę po otwarciu szczegółu projektu.

**Implementation skills**: `drizzle` (`bobmatnyc/claude-mpm-skills`, `.agents/skills/drizzle/`) · `nextjs-app-router-patterns` (`wshobson/agents`, `.agents/skills/nextjs-app-router-patterns/`) · `vitest` (`antfu/skills`, `.agents/skills/vitest/`) · `playwright-cli` (`microsoft/playwright-cli`, `.agents/skills/playwright-cli/`)

## Feature design

**Data model**:

| Tabela | Zmiana | Typ | Reguły |
|---|---|---|---|
| `project_quote` | nowa kolumna `producer_decision_viewed_at` | `timestamptz`, nullable, bez domyślnej | ustawiana tylko z `NULL` na `now()` (AC-10), nigdy cofana; znaczenie ma tylko przy statusie `accepted` albo `rejected` |
| migracja | wypełnienie w tym samym pliku | | `UPDATE project_quote SET producer_decision_viewed_at = now() WHERE status IN ('accepted','rejected') AND producer_decision_viewed_at IS NULL` (AC-11) |
| `project_request_view` | bez zmian | | definicja „nieotwarte” z 0088 |

Bez nowego indeksu: liczba ofert jednego producenta jest mała, a filtr idzie po `producer_id`, który już ma klucz obcy. Dodać indeks dopiero, gdy pomiar pokaże problem.

**Odczyty (nowe funkcje w `lib/producer-panel-summary.ts`, wszystkie `async`, `producerId` z sesji)**:

| Funkcja | Wejście | Wynik | Uwagi |
|---|---|---|---|
| `getDashboardModularProjects(producerId, userId)` | id z sesji | do 3 elementów: `id`, `isPlatformOwned`, `title`, `countryName`, `unitCount`, `families`, `deadlineAt`, `unopened` | warunki AC-1, sortowanie AC-2 (`ORDER BY unopened DESC, created_at DESC LIMIT 3`), kolumny z `BOARD_COLUMNS` |
| `getDeadlineSoonRequests(producerId)` | id z sesji | lista jak wyżej bez `unopened` | warunki AC-1 plus `deadline_at <= now() + interval '3 days'`, `ORDER BY deadline_at` |
| `getUnseenQuoteDecisions(producerId)` | id z sesji | lista `{ requestId, outcome: 'accepted' \| 'rejected', isPlatformOwned, title, countryName, unitCount, selectedAt }` | grupuje oferty po `project_request_id`; `accepted` wygrywa nad `rejected`; tylko `project_request_id IS NOT NULL` |

Istniejące `getBoardWithoutQuoteCount` i `getUnopenedBoardCount` zasilają AC-4 i AC-12. Wspólne warunki AC-1 wydzielić do jednego fragmentu SQL używanego przez wszystkie cztery funkcje, żeby definicja nie rozjechała się między sekcją, terminem, kafelkiem a licznikiem menu.

**Zapis**:

| Akcja | Gdzie | Zmiana |
|---|---|---|
| `markProjectRequestViewed(requestId)` (`lib/panel-seen-actions.ts`, istniejąca) | `/board/[id]` po zamontowaniu | po wstawieniu `project_request_view` dodatkowo `UPDATE project_quote SET producer_decision_viewed_at = now() WHERE project_request_id = $1 AND producer_id = actor.producerId AND status IN ('accepted','rejected') AND producer_decision_viewed_at IS NULL`; oba zapisy w jednym `db.batch` |

**UI**:
- `ProducerReactionList` dostaje limit widocznych wierszy i rozwijanie (AC-8) oraz ton `info` dla odrzuconej oferty. Rozwijanie to natywne `<details>`/`<summary>` (działa bez JavaScriptu i z klawiatury, czytnik ekranu dostaje stan rozwinięcia).
- Nowy komponent serwerowy `ProducerDashboardProjects` w `components/producent/` renderuje sekcję (AC-2 do AC-4). Odmiana „za N dni” liczona funkcją `ageInDays` w odwrotnym kierunku albo nową, małą funkcją obok niej, z testem granic (0, 1, 3 dni).
- `app/[locale]/producer/panel/page.tsx` składa wiersze akcji w kolejności AC-7 i przestaje wołać `getNeedsOfferSummary`, `getUnreadDecisionInquiryIds` i `getSentOffersCount` (zostają w użyciu w menu i na liście zapytań).

**Key invariants**:
- Jedna definicja „projektu do wyceny” (AC-1) dla sekcji, terminów, kafelka i licznika menu.
- Pulpit nigdy nie czyta `bulk_product_inquiry` ani ofert z `bulk_product_inquiry_id`.
- `producer_decision_viewed_at` zmienia się tylko z `NULL` na wartość.
- Żadna kolumna kontaktowa inwestora nie trafia do odczytów pulpitu.

**Security model**: tylko zalogowany użytkownik z rolą producenta (`requirePanelProducerSession`). Każdy odczyt filtruje po `producerId` z sesji; zapis „widziane” przechodzi przez `requireProducerActor` i tę samą kontrolę dostępu co dziś (dopasowanie i weryfikacja wolumenowa albo projekt własny). Obce albo niepoprawne `requestId` to cichy no-op. Bez nowych danych osobowych.

**Configuration required**: brak.

**Critical test scenarios**:
- Sortowanie: producent z pięcioma projektami, dwa nieotwarte starsze i trzy otwarte nowsze, widzi dwa nieotwarte, potem najnowszy otwarty; drugi członek firmy, który nic nie otwierał, widzi trzy najnowsze. Weryfikuje **AC-1**, **AC-2**.
- Wykluczenia: projekt z własną ofertą, po terminie, z wybraną ofertą albo niedopasowany nie pojawia się w sekcji ani w terminach; zapytanie o produkt z terminem jutro nie pojawia się nigdzie. Weryfikuje **AC-1**, **AC-6**, **AC-7**.
- Decyzje: oferta `accepted` daje wiersz „wybrał Twoją ofertę” na górze; po wejściu na `/board/[id]` wiersz znika dla wszystkich członków firmy; warianty 0077 z jednym `accepted` i jednym `rejected` dają jeden wiersz „wybrana”. Weryfikuje **AC-7**, **AC-10**.
- Migracja: po zastosowaniu na kopii danych dev żaden producent nie ma wierszy grup 1 i 3. Weryfikuje **AC-11**.
- Limit: pięć wierszy pokazuje trzy i „Pokaż więcej (2)”, który rozwija się klawiszem Enter. Weryfikuje **AC-8**.
- Producent niezatwierdzony bez projektów własnych: sekcja z tekstem o profilu zdolności i wiersz profilu w akcjach. Weryfikuje **AC-4**, **AC-7**.
- Dostęp: `markProjectRequestViewed` z id projektu innego producenta nie zmienia żadnej oferty. Weryfikuje **AC-10**, **AC-13**.

## Build plan

Kolejność: cienki przekrój przez wszystkie warstwy (migracja, odczyty, pulpit), potem zagęszczanie. Domyślne podejście projektu w `AGENTS.md` to Facade, ale dotyczy epiki Prototyp; ta zmiana, jak 0074 i 0088, działa na prawdziwych danych.

1. [x] Migracja: kolumna `project_quote.producer_decision_viewed_at` plus wypełnienie, w `lib/db/schema.ts` i nowym pliku `drizzle/`; zastosować na dev (produkcja osobnym, jawnym krokiem), satisfies **AC-11**
2. [x] Wspólny fragment warunków AC-1 i przepięcie na niego `getBoardWithoutQuoteCount` i `getUnopenedBoardCount` bez zmiany ich wyników; test DB, że liczby się nie zmieniły, satisfies **AC-1**, **AC-15**
3. [x] `getDashboardModularProjects` z testem DB sortowania i wykluczeń, satisfies **AC-1**, **AC-2**
4. [x] Sekcja `ProducerDashboardProjects` na pulpicie z kartą, linkiem „Zobacz wszystkie (N)” i stanami pustymi, plus teksty w czterech językach, satisfies **AC-2**, **AC-3**, **AC-4**, **AC-5**, **AC-13**, **AC-14**
5. [x] `getDeadlineSoonRequests` i `getUnseenQuoteDecisions` z testami DB (granica 3 dni, warianty 0077, oferty z `bulk_product_inquiry_id` pominięte), satisfies **AC-7**
6. [x] Lista „Najważniejsze akcje”: składanie grup w kolejności AC-7, usunięcie starych wierszy, limit i rozwijanie w `ProducerReactionList`, test komponentu, satisfies **AC-6**, **AC-7**, **AC-8**, **AC-9**, **AC-14**
7. [x] Rozszerzenie `markProjectRequestViewed` o zapis `producer_decision_viewed_at` w jednym `db.batch`, test DB z obcym producentem, satisfies **AC-10**, **AC-13**
8. [x] Kafelek „ModularProjects do wyceny” i usunięcie starych kluczy tekstów, satisfies **AC-12**, **AC-14**
9. [x] Aktualizacja `e2e/panel-producenta-0074.spec.ts` (blok akcji, kafelek) i nowy scenariusz E2E: nieotwarty projekt na górze, wejście w szczegół, powrót, etykieta „Nowe” znika; decyzja znika po otwarciu, satisfies **AC-2**, **AC-8**, **AC-10**, **AC-15**
10. [x] Dopisek przy 0074 AC-3 i AC-5 odsyłający do tego specu (jak przy 0088), satisfies **AC-6**, **AC-12**

## Consequences

**Positive**:
- Pulpit mówi o tym, co producent naprawdę robi, a najpilniejsze rzeczy (wybrana oferta, mijający termin) są na górze.
- Producent dowiaduje się o wyniku przetargu w panelu, nie tylko z maila.
- Jedna definicja „projektu do wyceny” w czterech miejscach usuwa ryzyko rozjechanych liczb.

**Negative / tradeoffs**:
- Producent, który ma jeszcze otwarte stare zapytanie `legacy_direct` albo zapytanie o produkt, nie dostaje o nim przypomnienia na pulpicie; widzi je tylko w „Zapytaniach” i w liczniku menu.
- „Widziane” jest per firma: gdy jeden członek otworzy projekt, drugi nie zobaczy już akcji o decyzji (inaczej niż etykieta „Nowe”, która jest per osoba).
- Projekt może się powtórzyć w sekcji i w terminach, co zajmuje miejsce na małym ekranie.
- Pulpit robi trzy dodatkowe zapytania do bazy przy każdym wejściu.

**Neutral**:
- Migracja na produkcji jest osobnym krokiem, jak przy 0088; do tego czasu kod na produkcji nie może czytać nowej kolumny.
- Teksty `needsOfferTitle`, `decisionTitle`, `boardTitle` i kafelka znikają z `ProducerPanelPage`.

## Migration plan

**Strategy**: jedna migracja addytywna, potem kod.
**Phases**:
1. [x] Migracja (kolumna nullable plus wypełnienie) na dev, potem na produkcji, przed wdrożeniem kodu, który ją czyta.
2. Wdrożenie kodu pulpitu.
**Rollback**: cofnięcie commita z kodem przywraca stary pulpit; kolumna nullable nikomu nie przeszkadza i może zostać.
**Risks**: wdrożenie kodu przed migracją na produkcji kończy się błędem pulpitu (kolumna nie istnieje). Kolejność kroków jest obowiązkowa.

## Follow-up

- [ ] Pozycja „Zapytania” w menu i jej licznik dalej liczą stare zapytania i zapytania o produkt. Osobna decyzja: czy zapytania o produkt dołączyć do ModularProjects, a „Zapytania” schować (needs a decision, `/architect`).
- [ ] Gdy 0087 („Pierwsze kroki”) zastąpi kartę „Dokończ profil”, sprawdzić, czy wiersz profilu zdolności w akcjach nie dubluje kroku 2 i 5 przewodnika.
