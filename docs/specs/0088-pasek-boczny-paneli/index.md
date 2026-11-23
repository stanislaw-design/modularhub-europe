# 0088. Pasek boczny paneli: menu konta, menu pomocy i liczniki tylko dla nowości

**Date**: 2026-11-21
**Status**: In Progress

## Summary

Dół paska bocznego w panelach producenta i inwestora to dziś pięć luźnych elementów bez hierarchii i nigdzie nie widać, kto jest zalogowany. Zastępujemy je jednym rzędem: przyciskiem konta (inicjał i nazwa, menu z ustawieniami, językiem, motywem i wylogowaniem) oraz przyciskiem „?” (Pomoc, zgłoszenie problemu, telefon do Stanisława). Nawigacja się kurczy: ustawienia, profil i weryfikacja przechodzą do menu konta, znikają nagłówki grup i zwijanie paska, a liczniki przy ModularProjects pokazują tylko rzeczy jeszcze nieotwarte. Panel admina dostaje ten sam przycisk konta, a resztę zachowuje.

## Rationale

Reasoning and options: see [rationale.md](rationale.md).

## Requirements

**User stories**:
- Jako producent przychodzę z maila o nowym zapytaniu ModularProjects, często na telefonie, i od razu widzę, co jest nowe, bez przekopywania się przez menu.
- Jako producent widzę na dole paska, na jakim koncie firmy jestem, a wszystko, co ustawiam raz (dane firmy, język, motyw), mam w jednym menu.
- Jako producent, któremu coś nie działa, jednym kliknięciem znajduję pomoc albo numer do konkretnej osoby.
- Jako inwestor widzę, że producent wycenił mój projekt, zanim otworzę listę wycen.
- Jako inwestor wiem, że muszę potwierdzić firmę, żeby korzystać z ModularProjects, i wiem, gdzie to zrobić.
- Jako administrator widzę, kto jest zalogowany, i zachowuję szeroki obszar na tabele.

**Acceptance criteria** (kontrakt, każde kryterium można sprawdzić osobno):

*Wspólny dolny rząd (producent i inwestor)*
- **AC-1**: Dół paska producenta i inwestora to jeden rząd: przycisk konta (kwadrat z inicjałem, nazwa, strzałka) i przycisk „?”. W pasku nie ma już osobnego linku Pomoc, linku Strona główna, przełącznika motywu, przełącznika języka ani przycisku Wyloguj.
- **AC-2**: Menu konta zawiera w tej kolejności: nagłówek (imię i nazwisko z `users.name`, pod spodem e-mail; gdy `users.name` jest puste, sam e-mail), pozycję ustawień właściwą dla panelu (AC-18, AC-27), Język (AC-4), Motyw (AC-3), Wyloguj. Menu otwiera się kliknięciem i klawiaturą, zamyka klawiszem Escape i kliknięciem poza nim, po zamknięciu fokus wraca na przycisk.
- **AC-3**: Motyw to jeden rząd trzech opcji: Systemowy, Jasny, Ciemny, z zaznaczoną bieżącą (`aria-checked`). Systemowy usuwa cookie motywu i panel podąża za preferencją systemu, także gdy ta zmieni się w trakcie. Jasny i Ciemny działają jak dziś (cookie, bez błysku złego motywu, wybór przetrwa nawigację i przeładowanie).
- **AC-4**: Język to jeden rząd z nazwą bieżącego języka, który rozwija w tym samym menu listę czterech języków (pl, en, de, nl). Wybór przenosi na ten sam adres w nowym języku, z zachowaną ścieżką i parametrami.
- **AC-5**: Menu „?” zawiera: „Pomoc i FAQ” (strona Pomocy panelu, z `from` jak dziś w `helpHref`), „Zgłoś problem” (strona Pomocy z kotwicą `#report` i bieżącą ścieżką w `from`), linię oddzielającą i pozycję „Stanisław · <numer>” jako link `tel:`. Imię i numer pochodzą z jednej stałej w kodzie (`lib/support-contact.ts`), pozycja jest zawsze widoczna. Kliknięcie telefonu wysyła zdarzenie PostHog `support_phone_clicked` z właściwością `panel` (`producer` albo `client`) przez `lib/observability`. Na stronie Pomocy przycisk „?” ma `aria-current="page"`.
- **AC-6**: Panel producenta i inwestora nie ma zwijania: nie ma przycisku zwijania, a pasek ma na `md` i szerzej stałą szerokość 17rem.
- **AC-7**: Nawigacja nie ma nagłówków grup. Grupy oddziela sama linia (element dekoracyjny, ukryty dla czytników ekranu).
- **AC-8**: Licznik to liczba w kółku, przy zerze znika i ma `aria-label` z pełnym opisem. Kropka (bez liczby) oznacza tylko stan, który wymaga działania, i też ma `aria-label`; nigdy nie przekazuje informacji samym kolorem.

*Telefon i wąski ekran (producent i inwestor)*
- **AC-9**: Poniżej `md` górna belka ma: logo (cel jak logo w pasku, AC-20 i AC-23), tytuł bieżącej pozycji menu (na podstronach tytuł pozycji nadrzędnej, na przykład szczegół ogłoszenia pokazuje „ModularProjects”) i przycisk menu. Na przycisku menu świeci kropka, gdy którykolwiek licznik jest większy od zera albo świeci którakolwiek kropka stanu, a jego `aria-label` mówi wtedy, że w menu są nowości.
- **AC-10**: Szuflada na telefonie ma tę samą zawartość co pasek na desktopie: nawigację z licznikami u góry, a na dole ten sam rząd konto i „?”, z menu otwierającymi się w górę i mieszczącymi się na ekranie 320px. Nie ma dolnego paska nawigacji.

*Producent*
- **AC-11**: Nawigacja producenta ma kolejno: Pulpit, ModularProjects, Zapytania, linia, Produkty, Moce produkcyjne. Pozycji „Ustawienia firmy” nie ma w nawigacji. Podświetlanie pozycji aktywnej działa jak dziś (ModularProjects także na `/board/[id]` i `/board-quotes`, Zapytania także na `/inquiries/[id]` i `/product-inquiries/[id]`).
- **AC-12**: Pozycja menu i nagłówek strony `/producer/panel/capacity` nazywają się „Moce produkcyjne” (z prawdziwym tłumaczeniem w en, de, nl). Pozostałe teksty, które dziś mówią „profil zdolności” (pulpit, onboarding, maile), też używają nowej nazwy.
- **AC-13**: Przy „Moce produkcyjne” świeci kropka, gdy status weryfikacji wolumenowej to `not_submitted` albo `rejected`. Przy `pending` i `approved` kropki nie ma.
- **AC-14**: Licznik przy ModularProjects w menu to liczba ogłoszeń, które spełniają dzisiejsze warunki licznika (otwarte, dopasowane do producenta według reguły dopasowania, przed terminem, bez wybranej wyceny) i dla których zalogowany użytkownik nie ma wiersza w `project_request_view`. Zastępuje to część 0074 AC-2 o tablicy. Liczba w zakładce „Dostępne ogłoszenia” (0074 AC-9) zostaje bez zmian.
- **AC-15**: Wejście na `/producer/panel/board/[id]` zapisuje wiersz `project_request_view` dla zalogowanego użytkownika i tego ogłoszenia, raz (kolejne wejścia niczego nie zmieniają). Zapis wywołuje komponent kliencki po zamontowaniu strony (wzór `MarkOfferViewed`), więc prefetch linku niczego nie zapisuje. Zapis następuje tylko wtedy, gdy użytkownik ma prawo zobaczyć to ogłoszenie.
- **AC-16**: Lista `/producer/panel/board` pokazuje etykietę „Nowe” przy każdym ogłoszeniu bez wiersza `project_request_view` zalogowanego użytkownika. Etykieta nie przekazuje informacji samym kolorem (to tekst).
- **AC-17**: Licznik przy „Zapytania” liczy jak dziś (0074 AC-2: czekające na ofertę plus nieobejrzane decyzje klienta).
- **AC-18**: Przycisk konta producenta pokazuje inicjał i nazwę firmy (`producer.name`, obciętą wielokropkiem, pełna nazwa w `title`). Bez profilu producenta pokazuje e-mail. Pozycja ustawień w menu to „Ustawienia firmy” (`/producer/panel/settings`), z `aria-current="page"` na tej stronie.
- **AC-19**: Wybór języka u producenta najpierw zapisuje `producer.communication_locale` (istniejąca akcja `setProducerCommunicationLocale`), a potem przenosi na adres w nowym języku. Pod listą języków jest dopisek „Maile do firmy też będą w tym języku”. Gdy zapis się nie uda, menu zostaje otwarte z komunikatem błędu, a język się nie zmienia. Formularz `CommunicationLocaleForm` znika ze strony Ustawień firmy.
- **AC-20**: Logo producenta w pasku i w belce mobilnej prowadzi na `/producer/panel` (Pulpit).
- **AC-21**: Szczegół ogłoszenia `/producer/panel/board/[id]` ma link „Wróć do ModularProjects” widoczny bez przewijania na ekranie 375px.

*Inwestor*
- **AC-22**: Nawigacja inwestora ma kolejno: ModularProjects, Zapytania, Ulubione, linia, „Przeglądaj katalog” (ikona wyjścia, prowadzi na `/{locale}/results` w tej samej karcie). Pozycji „Profil” i „Zweryfikuj konto” nie ma w nawigacji.
- **AC-23**: Wejście na `/panel` przekierowuje na `/panel/quotes`. Logo inwestora w pasku i w belce mobilnej prowadzi na `/panel/quotes`.
- **AC-24**: Licznik przy ModularProjects to liczba wycen opublikowanych temu klientowi (`published_to_client_at` nie jest puste) z pustym `client_viewed_at`. Licznik przy „Zapytania” to liczba zapytań z nieprzeczytaną ofertą (dzisiejsze `getUnreadOfferInquiryIds`), pokazana jako liczba zamiast dzisiejszej kropki.
- **AC-25**: Wyświetlenie `/panel/quotes` ustawia `client_viewed_at` na teraz dla opublikowanych, jeszcze nieobejrzanych wycen tego klienta, tylko jego własnych, po zamontowaniu strony (wzór `MarkOfferViewed`, idempotentnie). Przy tym wyświetleniu te wyceny mają etykietę „Nowa”, przy następnym już nie.
- **AC-26**: Strona `/panel/settings` („Ustawienia konta”) ma dwie sekcje: „Ty” (dzisiejszy `ProfileForm`) i „Firma” (kotwica `#firma`, dzisiejszy `ClientB2bDetailsForm` ze statusem). `/panel/profile` przekierowuje na `/panel/settings`, a `/panel/verification` na `/panel/settings#firma`. Linki w kodzie, które dziś wskazują stare adresy (stopka, menu strony, lista zapytań, zapytania w `lib/db/queries.ts`), wskazują nowe.
- **AC-27**: Przycisk konta inwestora pokazuje inicjał i `client.companyName`, a gdy jej brak, `users.name`, a gdy i tego brak, e-mail. Pozycja ustawień w menu to „Ustawienia konta”. Na przycisku konta świeci kropka, gdy `b2bVerificationStatus` to `not_submitted` albo `rejected` (`aria-label` mówi, czego brakuje).
- **AC-28**: Na `/panel/quotes`, gdy status weryfikacji firmy nie jest `approved`, nad listą jest komunikat z linkiem do `/panel/settings#firma`, z inną treścią dla `not_submitted` (potwierdź firmę, żeby korzystać z ModularProjects), `pending` (czekamy na weryfikację) i `rejected` (popraw dane).
- **AC-29**: Wybór języka u inwestora zmienia tylko język panelu, bez dopisku o mailach. Maile o zapytaniu dalej idą w języku zapytania (`contact_locale`).

*Admin*
- **AC-30**: Dół paska admina to sam przycisk konta (inicjał, `users.name` albo e-mail, podpis „Admin”). Jego menu ma nagłówek, Motyw (AC-3) i Wyloguj. Nie ma „?”, języka ani linku Strona główna. Nawigacja admina i jej zwijanie zostają bez zmian. W stanie zwiniętym przycisk konta to sam inicjał z `title`, a menu otwiera się w całości widoczne obok paska.

*Dane i jakość*
- **AC-31**: Migracja tworzy `project_request_view`, dodaje `project_quote.client_viewed_at` i wypełnia oba: wiersz widoku dla każdego użytkownika firmy (właściciel i członkowie z `producer_member`) przy każdym ogłoszeniu, które ta firma wyceniła, oraz `client_viewed_at = published_to_client_at` dla wycen już opublikowanych. Tuż po migracji licznik ModularProjects każdego producenta jest równy dzisiejszemu, a żaden inwestor nie ma licznika nowych wycen.
- **AC-32**: Nowe elementy spełniają WCAG 2.2 AA w jasnym i ciemnym motywie każdego panelu (`theme-producer`, `theme-klient`, admin): przyciski menu mają `aria-haspopup` i `aria-expanded`, cel dotyku ma co najmniej 44px, każdy element interaktywny ma `.focus-ring`, a kontrast tekstu, liczników i kropek wynosi co najmniej AA.

## Decision

**Chosen option**: Option 2: Wspólne menu konta i pomocy w nowym folderze, liczniki z zapisem „otwarte” na osobę.

Jeden zestaw komponentów (`components/panel/`) buduje dolny rząd wszystkich trzech paneli. Producent zapisuje otwarcie ogłoszenia w nowej tabeli na osobę, inwestor obejrzenie wyceny w nowej kolumnie na wycenie, a nawigacja każdego panelu kurczy się do pozycji używanych na co dzień.

**Implementation skills**: `headlessui` (`bobmatnyc/claude-mpm-skills`, `.agents/skills/headlessui/`) · `lucide-icons` (`aksuharun/skills`, `.agents/skills/lucide-icons/`) · `drizzle` (`bobmatnyc/claude-mpm-skills`, `.agents/skills/drizzle/`) · `posthog-instrumentation` (`posthog/posthog-for-claude`, `.agents/skills/posthog-instrumentation/`) · `vitest` (`antfu/skills`, `.agents/skills/vitest/`)

## Feature design

**Data model sketch**:

| Encja | Kolumny | Klucze | Relacje |
|---|---|---|---|
| `project_request_view` (nowa) | `project_request_id` uuid NOT NULL · `user_id` text NOT NULL · `viewed_at` timestamptz NOT NULL default `now()` | PK (`project_request_id`, `user_id`) | N:1 `project_request`, N:1 `users` |
| `project_quote` (zmiana) | + `client_viewed_at` timestamptz NULL | | bez zmian |

Bez nowej kolumny języka dla klienta. `producer.communication_locale` bez zmian w schemacie (zmienia się tylko miejsce, z którego producent go ustawia).

**Komponenty** (nowy folder `components/panel/`, bo menu konta zna sesję i wylogowanie, więc nie pasuje do `components/ui/`, które jest bez domeny):
- `PanelAccountMenu`: Headless UI `Popover` (treść miesza linki, grupy radio i formularz wylogowania, czego `Menu` nie obsługuje dobrze). Właściwości: `surface` (`producer` | `client` | `internal`, mapuje tokeny kolorów, jak dziś `LanguageSwitcher surface="v5"`), `label`, `initial`, `personName`, `email`, `settingsHref`, `settingsLabel`, `showLanguage`, `languageNote`, `onLanguageChange` (zapis przed zmianą adresu), `attention` (kropka i jej `aria-label`), `collapsed`.
- `PanelHelpMenu`: Headless UI `Menu` (same linki). Właściwości: `surface`, `panel` (`producer` | `client`), `locale`.
- `PanelMobileBar`: belka z logo, tytułem i przyciskiem menu z kropką; tytuł pochodzi z pozycji nawigacji pasującej do adresu (ta sama funkcja co podświetlanie aktywnej pozycji).
- `ThemeChoice` (wewnątrz menu konta): trzy opcje; `ThemeProvider` dostaje obsługę wartości `system` (usunięcie cookie, powrót do `matchMedia`).
- `MarkProjectRequestViewed`, `MarkProjectQuotesViewed`: komponenty klienckie bez widoku, wołają akcję serwera w `useEffect`.

**Akcje serwera i zapytania**:

| Nazwa | Rodzaj | Wejście | Wynik | Kto może | Błędy |
|---|---|---|---|---|---|
| `markProjectRequestViewed` | akcja | `requestId` | brak | rola `producer`, ogłoszenie dopasowane do firmy użytkownika (ta sama kontrola co strona szczegółu) | brak dostępu: cichy no-op; błąd bazy: `captureError`, bez komunikatu |
| `markProjectQuotesViewedByClient` | akcja | brak | brak | rola `client`, tylko wyceny zapytań tego klienta | jak wyżej |
| `setProducerCommunicationLocale` | akcja (istnieje) | `locale` | ok albo błąd | rola `producer` | błąd: menu pokazuje komunikat, język bez zmian |
| `getUnopenedBoardCount(producerId, userId)` | zapytanie | | liczba | layout panelu | błąd: jak dziś liczniki w layoucie |
| `getUnseenPublishedQuotesCount(clientId)` | zapytanie | | liczba | layout panelu klienta | jak wyżej |
| `getUnopenedRequestIds(userId, requestIds)` | zapytanie | | zbiór id | strona listy ogłoszeń | jak wyżej |

**Key invariants**:
- Wiersz `project_request_view` powstaje najwyżej raz na parę (ogłoszenie, użytkownik) (`ON CONFLICT DO NOTHING`), `viewed_at` się nie zmienia.
- `client_viewed_at` ustawia się tylko z pustego na wartość i tylko dla wycen z niepustym `published_to_client_at`.
- Żaden zapis „otwarte” nie zachodzi przy renderowaniu na serwerze ani przy prefetchu, tylko z komponentu klienckiego po zamontowaniu.
- Licznik w menu i etykieta „Nowe” na liście używają tej samej definicji „nieotwarte”.

**Security model**: Akcje sprawdzają rolę z sesji i własność (producent: dopasowanie ogłoszenia do firmy użytkownika, klient: wyceny jego zapytań); obce id kończy się cichym no-op. Nowe dane to tylko znaczniki czasu, bez nowych danych osobowych. Numer telefonu w menu „?” widzi każdy zalogowany użytkownik panelu, świadomie.

**Configuration required**: brak (imię i numer to stała w `lib/support-contact.ts`).

**Critical test scenarios**:
- Producent z dwoma nowymi ogłoszeniami widzi „2” przy ModularProjects i kropkę na przycisku menu na telefonie; po wejściu w jedno widzi „1”, a na liście etykieta „Nowe” zostaje tylko przy drugim. Weryfikuje **AC-9**, **AC-14**, **AC-15**, **AC-16**.
- Członek tej samej firmy dalej widzi „2”. Weryfikuje **AC-14**.
- Prefetch linku do szczegółu (najechanie na link na liście) nie zmienia licznika. Weryfikuje **AC-15**.
- Producent próbujący oznaczyć ogłoszenie niedopasowane do firmy: brak wiersza w bazie. Weryfikuje **AC-15**.
- Migracja na kopii danych: licznik każdego producenta przed i po jest równy, a inwestorzy mają 0. Weryfikuje **AC-31**.
- Zmiana języka producenta na `de`: adres zmienia się na `/de/...`, `communication_locale` = `de`; przy błędzie akcji menu pokazuje komunikat, a adres zostaje. Weryfikuje **AC-4**, **AC-19**.
- Motyw Systemowy: brak cookie, zmiana preferencji systemu przełącza panel. Weryfikuje **AC-3**.
- Inwestor z jedną nową opublikowaną wyceną widzi „1”, wchodzi na listę i widzi etykietę „Nowa”, odświeża i nie widzi ani etykiety, ani licznika. Weryfikuje **AC-24**, **AC-25**.
- `/panel/verification` trafia na `/panel/settings#firma`; inwestor `not_submitted` ma kropkę na przycisku konta i komunikat na `/panel/quotes`. Weryfikuje **AC-26**, **AC-27**, **AC-28**.
- Panel admina zwinięty: przycisk konta to inicjał, menu otwiera się widoczne w całości. Weryfikuje **AC-30**.
- Klawiatura: Tab do przycisku konta, Enter otwiera, Escape zamyka, fokus wraca; ekran 320px mieści oba menu w szufladzie. Weryfikuje **AC-2**, **AC-10**, **AC-32**.

## Build plan

Kolejność według podejścia Tracer Bullet: najpierw dane, potem jeden panel (producent) przez wszystkie warstwy, potem pozostałe.

1. Migracja Drizzle: tabela `project_request_view`, kolumna `project_quote.client_viewed_at`, oba kroki wypełnienia w tej samej migracji; schemat w `lib/db/schema.ts`. Satisfies **AC-31**.
2. Wspólne klocki: `components/panel/PanelAccountMenu.tsx`, `PanelHelpMenu.tsx`, `PanelMobileBar.tsx`, `lib/support-contact.ts`, obsługa `system` w `components/ui/ThemeProvider.tsx` i nowy wybór motywu, zdarzenie `support_phone_clicked` w `lib/observability`, klucze tłumaczeń w `messages/{pl,en,de,nl}.json`. Satisfies **AC-2**, **AC-3**, **AC-4**, **AC-5**, **AC-8**, **AC-32**.
3. Producent, pasek i layout: przebudowa `components/producent/ProducerPanelSidebar.tsx` (kolejność, linia zamiast nagłówków, bez zwijania, dolny rząd, logo na Pulpit, belka mobilna, kropka na przycisku menu, szuflada); `app/[locale]/producer/panel/layout.tsx` przekazuje nazwę firmy, osobę, e-mail i status weryfikacji wolumenowej; nazwa „Moce produkcyjne” w tłumaczeniach; język z zapisem `communication_locale`; usunięcie `CommunicationLocaleForm` ze strony ustawień. Satisfies **AC-1**, **AC-6**, **AC-7**, **AC-9**, **AC-10**, **AC-11**, **AC-12**, **AC-13**, **AC-17**, **AC-18**, **AC-19**, **AC-20**.
4. Producent, „otwarte”: `markProjectRequestViewed` plus `MarkProjectRequestViewed` na `board/[id]/page.tsx`; `getUnopenedBoardCount` w `lib/producer-panel-summary.ts` jako źródło licznika w menu (zakładka zostaje przy `getBoardWithoutQuoteCount`); etykieta „Nowe” na liście `board/page.tsx`; sprawdzenie linku powrotnego na 375px. Satisfies **AC-14**, **AC-15**, **AC-16**, **AC-21**.
5. Inwestor, pasek i ustawienia: przebudowa `components/klient/ClientPanelSidebar.tsx` (nawigacja, „Przeglądaj katalog”, dolny rząd, belka mobilna); `app/[locale]/panel/page.tsx` przekierowuje na `/panel/quotes`; nowa `app/[locale]/panel/settings/page.tsx`, przekierowania z `profile` i `verification`, poprawione linki; layout przekazuje nazwę firmy, osobę, e-mail i status weryfikacji B2B; komunikat weryfikacji na `/panel/quotes`. Satisfies **AC-1**, **AC-6**, **AC-7**, **AC-9**, **AC-10**, **AC-22**, **AC-23**, **AC-26**, **AC-27**, **AC-28**, **AC-29**.
6. Inwestor, „obejrzane”: `markProjectQuotesViewedByClient` plus `MarkProjectQuotesViewed` na `/panel/quotes`; `getUnseenPublishedQuotesCount` w layoucie; etykieta „Nowa” w `QuoteComparisonTable`; licznik Zapytania jako liczba. Satisfies **AC-24**, **AC-25**.
7. Admin: dolny rząd `components/internal/InternalSidebar.tsx` przez `PanelAccountMenu surface="internal"`, z obsługą stanu zwiniętego. Satisfies **AC-30**.
8. Testy: przepisanie `ProducerPanelSidebar.test.tsx` i `ClientPanelSidebar.test.tsx`, testy komponentów `components/panel/*`, testy akcji (własność, idempotencja) i zapytań liczników, poprawa testów E2E, które klikają stare elementy dołu paska. Satisfies **AC-1** do **AC-32** (scenariusze z Feature design).

## Consequences

**Positive**:
- Dół paska ma jedną, czytelną hierarchię, a zalogowane konto widać zawsze.
- Liczniki przestają pokazywać rzeczy, które producent już widział, więc znów coś znaczą.
- Inwestor po raz pierwszy dostaje sygnał o nowej wycenie ModularProjects.
- Jeden komponent dla trzech paneli: kolejna zmiana menu konta to jedna zmiana, nie trzy.
- Usunięcie zwijania upraszcza oba paski (każdy element ma jedną wersję zamiast dwóch).

**Negative / tradeoffs**:
- Nowa tabela rośnie z liczbą producentów razy ogłoszeń; przy dzisiejszej skali to setki wierszy, ale bez czyszczenia rośnie zawsze.
- Motyw i język są o jedno kliknięcie dalej niż dziś.
- Kropka weryfikacji świeci u każdego nowego inwestora od pierwszego logowania (świadoma decyzja właściciela produktu, wbrew rekomendacji); jeśli zacznie być ignorowana, to pierwszy kandydat do zmiany.
- Język producenta jest wspólny dla całej firmy: zmiana przez jednego członka zmienia maile wszystkim.
- Numer telefonu w kodzie: zmiana osoby lub numeru wymaga commita i wdrożenia.
- Zakładki `/board` i licznik w menu liczą teraz różne rzeczy (wszystkie bez wyceny i tylko nieotwarte); trzeba to pamiętać przy czytaniu liczb.

**Neutral**:
- Zmienia 0074 AC-1 (układ menu) i część AC-2 (licznik tablicy) oraz 0087 AC-14 (miejsce Pomocy); tamte specy dostają dopisek.
- Stare adresy `/panel/profile` i `/panel/verification` zostają jako przekierowania.
- Nowy folder `components/panel/` potrzebuje wpisu w `AGENTS.md` (robi to /sync).

## Migration plan

**Strategy**: no migration needed beyond one additive migration (nowa tabela, nowa kolumna nullable, wypełnienie w tej samej migracji; nic nie jest usuwane ani zmieniane).
**Phases**:
1. Migracja na dev, sprawdzenie liczników przed i po (AC-31), potem prod przez `npm run db:migrate` w CI.
2. Wdrożenie kodu po migracji (kod czyta nową tabelę i kolumnę).

**Rollback**: wycofanie commita z kodem przywraca stary pasek; tabela i kolumna mogą zostać (nikt ich wtedy nie czyta).
**Risks**: migracja bez kroku wypełnienia sprawiłaby, że liczniki producentów skoczą, a każdy inwestor dostanie kropkę.

## Follow-up

- [ ] Na stronie ModularProjects producenta linijka „Dopasowanie według: X domów na miesiąc, … · aktualne na DD.MM · Zmień” (osobny spec), bo ludzie aktualizują moce produkcyjne, gdy widzą skutek.
- [ ] Dolny pasek nawigacji na telefonie: wrócić, jeśli PostHog pokaże, że ponad połowa wizyt w panelu to telefon i ludzie przechodzą tam między działami.
- [ ] „Zobacz swoją stronę publiczną” w menu konta producenta, gdy producent będzie miał własną stronę publiczną.
- [ ] Gdy firmy producentów zaczną mieć członków mówiących różnymi językami, przenieść język maili na osobę.
- [x] Dopisać do 0074 AC-1 i AC-2 oraz 0087 AC-14, że zmienia je 0088.
