# 0095. Kreator wyceny producenta ze szkicem na serwerze

**Date**: 2026-12-01
**Status**: In Progress

## Summary

Formularz wyceny producenta przestaje być jedną długą kolumną w oknie (modalu). Staje się osobną stroną z kreatorem w pięciu krokach (Cena, Zakres, Logistyka, Warunki, Podsumowanie), z paskiem kroków, który cały czas pokazuje, co jest gotowe i czego brakuje, oraz z podsumowaniem zapytania obok. Wpisane dane zapisują się same jako szkic w nowej tabeli `project_quote_draft`, więc producent może wrócić i dokończyć później. Szkic nigdy nie jest ofertą: inwestor go nie widzi, nie liczy się do żadnych liczników ani przypomnień i znika po wysłaniu, odrzuceniu albo zamknięciu zapytania. Na starcie kreatora jest też szybka ścieżka „Wyślij sam PDF”. Producent, który ma gotową ofertę w PDF (a dziś wysyła ją mailem), wgrywa plik i gotowe. Taka oferta ma nowy rodzaj `pdf_only`, nie ma ceny w bazie, a inwestor po publikacji widzi ją jako „Szczegóły w PDF”. Pola, walidacja (`validateQuoteDraft`) i zasady wysyłki (`submitProjectQuote`) zostają te same, a do tego dochodzą ikonki ⓘ z krótką pomocą przy kluczowych polach.

## Requirements

Zmienia ekran składania oferty z [0070](../0070-przetarg-duze-zamowienia/index.md) (AC-11, wspólny format oferty), poprawianie wariantu z [0077](../0077-projekt-wlasny-modularhub/index.md) i wybór PDF z [0063](../0063-pdf-wyceny-na-tablicy-b2b/index.md) oraz [0085](../0085-bezposrednie-wgrywanie-plikow/index.md). Opiera się na `PRODUCER_VISIBLE_STATUSES` z [0094](../0094-bramka-akceptacji-zapytan/index.md). Decyzje Stanisława z 2026-11-30 i 2026-12-01 są zapisane w AC poniżej.

**User stories**:
- Jako producent chcę wypełniać wycenę krok po kroku i zawsze widzieć, czego jeszcze brakuje, żeby nie zgubić się w długim formularzu.
- Jako producent chcę przerwać wycenę i dokończyć ją później, także na innym urządzeniu, bez utraty wpisanych danych.
- Jako producent chcę przy trudnych polach (VAT, netto lub brutto, logistyka) przeczytać krótką podpowiedź, zamiast zgadywać.
- Jako producent poprawiający ofertę chcę zacząć od tego, co już wysłałem, a nie od pustego formularza.
- Jako producent, który ma gotową ofertę w PDF, chcę ją po prostu wgrać, zamiast przepisywać do formularza albo wysyłać mailem.
- Jako ModularHub chcę widzieć, że producent zaczął wycenę, i dostawać oferty PDF w panelu, a nie w skrzynce mailowej.
- Jako inwestor nigdy nie chcę widzieć niedokończonej wyceny.

**Acceptance criteria**:

Strona i nawigacja
- **AC-1**: Kreator to osobna strona: `/producer/panel/board/[id]/quote` (zapytanie ModularProjects, w tym projekt własny 0077) i `/producer/panel/product-inquiries/[id]/quote` (zapytanie o produkt). Parametr `?variant=<nazwa>` otwiera poprawkę istniejącego wariantu projektu własnego, `?variant=new` nowy wariant, a `?step=1..5` dany krok (odświeżenie strony zostaje na tym samym kroku). Przyciski „Złóż ofertę”, „Popraw ofertę”, „Dodaj wariant” i „Edytuj” przy wariancie stają się linkami do tej strony, a `QuoteFormModal` znika. Dostęp jest taki jak dziś przy wysyłce (sesja producenta, weryfikacja wolumenowa dla tablicy, dopasowanie do zapytania, produkt producenta dla zapytania o produkt). Producent bez dostępu dostaje 404. Gdy zapytanie nie przyjmuje ofert (status poza `PRODUCER_VISIBLE_STATUSES`, wybór, termin) albo oferta producenta jest już opublikowana inwestorowi i zablokowana (`ownPublishedQuoteSql`, ten sam komunikat co `PUBLISHED_LOCK_ERROR`), strona od razu pokazuje powód i link powrotny, bez formularza.
- **AC-2**: Kreator ma pięć kroków z tymi samymi polami co dzisiejszy `QuoteForm`: **1 Cena** (nazwa wariantu, gdy `requireVariant`, netto lub brutto, cena całkowita, cena za sztukę, VAT), **2 Zakres** (co jest w cenie, co jest poza ceną), **3 Logistyka** (transport, montaż, dźwig jako osobne karty z trybem kwota, widełki albo do późniejszej wyceny), **4 Warunki** (ważność oferty, czas realizacji, okno dostawy od i do, plan płatności, gwarancja), **5 Podsumowanie i wysyłka** (przegląd, notatka, PDF, wysyłka). Walidacja to nadal `validateQuoteDraft` i `QUOTE_FORM_FIELD_ORDER`, a każdy klucz pola ma przypisany krok w jednej mapie (`QUOTE_FIELD_STEP`). W poprawce istniejącego wariantu nazwa wariantu jest tylko do odczytu (zmiana nazwy tworzyłaby nowy wariant i zostawiała stary aktywny).
- **AC-3**: U góry strony stoi poziomy pasek pięciu kroków. Każdy krok pokazuje jeden ze stanów: bieżący, gotowy (✓, wszystkie wymagane pola poprawne) albo „brakuje N” (liczba wymaganych pól pustych lub źle wpisanych w tym kroku). Stan „brakuje” ma kolor informacyjny (bursztynowy), nie błędu. Czerwony zostaje tylko dla źle wpisanego formatu i pustego pola po wyjściu z niego, jak dziś. Krok bieżący ma `aria-current="step"`. Każdy krok można kliknąć. Pod paskiem stoi licznik „Wymagane: X z Y”. Na telefonie pasek zwija się do „Krok 2 z 5 · Zakres” z pięcioma kropkami w kolorach stanów.
- **AC-4**: Nawigacja jest swobodna: „Dalej”, „Wstecz” i klik w pasek przechodzą do każdego kroku niezależnie od braków. Na górze każdego kroku, w którym coś brakuje, stoi lista braków tego kroku, a klik w pozycję ustawia kursor w polu. Blokada dotyczy wyłącznie wysyłki. Przyklejona stopka (zawsze widoczna) ma „Zapisz i dokończ później”, „Wstecz”, „Dalej”, a w kroku 5 „Wyślij wycenę” zamiast „Dalej”. Obok stoi wskaźnik zapisu (AC-7).
- **AC-5**: Krok 5 pokazuje cztery karty (Cena, Zakres, Logistyka, Warunki) z wpisanymi wartościami w czytelnej formie (kwoty sformatowane, tryb logistyki słowami, daty lokalnie). Brakujące pola są oznaczone w karcie, a „Edytuj” przy karcie przenosi do jej kroku. Pod kartami jest notatka, wybór PDF i przycisk „Wyślij wycenę”, nieaktywny, gdy cokolwiek brakuje. Nad przyciskiem stoi pełna lista braków, a klik w pozycję przenosi do kroku i pola. Przy PDF stoi tekst „Plik nie jest zapisywany w szkicu, wybierz go tuż przed wysłaniem”.
- **AC-6**: Na komputerze prawa kolumna pokazuje zwięzłe podsumowanie zapytania: tytuł albo produkt, pozycje z liczbą sztuk, kraj dostawy, termin ofert, załączniki do pobrania (te same reguły dostępu co dziś) i link „Pełne zapytanie” otwierany w nowej karcie. Dane kontaktowe inwestora są zamaskowane jak na stronie zapytania. Na telefonie kolumna jest zwinięta w przycisk „Pokaż zapytanie” nad formularzem.

Szkic
- **AC-7**: Szkic powstaje przy pierwszej zmianie dowolnego pola, nie przy samym otwarciu strony. Później zapisuje się sam 3 sekundy po ostatniej zmianie, przy każdej zmianie kroku i po kliknięciu „Zapisz i dokończ później”. To ostatnie zapisuje i wraca na stronę zapytania z komunikatem „Szkic zapisany”. Wskaźnik w stopce pokazuje „Zapisywanie…”, „Zapisano 14:32” albo „Nie zapisano, ponawiam”. Przy nieudanym zapisie ponawia co 10 sekund i przy następnej zmianie. Szkic zapisuje wartości dokładnie tak, jak je wpisano (także niepoprawne kwoty), plus ostatni krok. Wysłanie albo odrzucenie szkicu najpierw anuluje oczekujące i ponawiane zapisy w przeglądarce.
- **AC-8**: Otwarcie kreatora z istniejącym szkicem przywraca wszystkie wartości i otwiera ostatni krok (chyba że adres ma `?step`). Działa na innym urządzeniu i u innego użytkownika tej samej firmy producenta.
- **AC-9**: Szkic jest kluczowany tak samo jak oferta w bazie, czyli przez parę (producent, zapytanie) i znormalizowaną nazwę wariantu (`variant_key`, to samo `coalesce(lower(btrim(variant_label)), '')` co indeks `project_quote_active_per_request_producer`). Wynikają z tego dwie zasady. Przy zapytaniu klienta i zapytaniu o produkt producent ma jeden szkic na zapytanie, niezależnie od tego, czy to pierwsza oferta, czy poprawka. Przy projekcie własnym 0077 ma jeden szkic na istniejący wariant (klucz ustalony przy tworzeniu szkicu) i jeden szkic nowego wariantu (`variant_key = ''`, nazwa wpisywana w kroku 1). Pilnują tego unikalne indeksy, a zapis to upsert (wstawienie albo nadpisanie) po tym kluczu.
- **AC-10**: Gdy istnieje aktywna oferta dla klucza szkicu i nie ma jeszcze szkicu, kreator startuje z jej danych (na tablicy, przy zapytaniu o produkt i przy wariancie). Wspólna funkcja budująca `QuoteFormInitialValues` z `lib/platform-quote-variants.ts` obsługuje wszystkie trzy ścieżki. Dla oferty `pdf_only` pola startują puste, nigdy z ceną 0 (dziś `toPlatformQuoteVariant` zamienia brak ceny na „0”, to trzeba poprawić).
- **AC-11**: Szkic pamięta, od której wersji oferty wystartował (`base_quote_id`, bez unikalności). Gdy przy otwarciu aktywna oferta dla klucza jest inna niż `base_quote_id` (np. z innej karty wysłano nową wersję), kreator pokazuje „Od rozpoczęcia szkicu oferta się zmieniła” z dwoma przyciskami: „Kontynuuj szkic” (`base_quote_id` przestawiane na aktualną wersję, a wysłanie ją zastąpi) i „Zacznij od aktualnej oferty” (szkic nadpisywany jej danymi). Gdy szkic miał `base_quote_id`, a aktywnej oferty już nie ma (wariant wycofany), szkic jest tylko do odczytu z przyciskiem „Odrzuć szkic”.
- **AC-12**: Wysłanie z kreatora woła `submitProjectQuote` z tymi samymi danymi co dziś i flagą `fromDraft`. Ta sama akcja w tym samym `db.batch` usuwa szkic o tym samym kluczu, ale tylko pod warunkiem, że oferta faktycznie powstała (`DELETE ... WHERE EXISTS (SELECT 1 FROM project_quote WHERE id = <nowe id>)`, bo dzisiejszy INSERT przy odrzuceniu nie przerywa batcha, tylko wstawia 0 wierszy). Gdy wysłanie się nie uda, szkic zostaje nietknięty. Po sukcesie strona pokazuje „Wycena wysłana”, krok wgrania PDF z ponowieniem (jak dziś `ProjectQuotePdfUploadStep`) i link powrotny do zapytania.
- **AC-13**: „Odrzuć szkic” (w kreatorze i w „Moich wycenach”) pyta o potwierdzenie i usuwa szkic. Złożona oferta, jeśli była, zostaje bez zmian.
- **AC-14**: Szkic znika od razu, gdy zapytanie przestaje przyjmować oferty przez zapis w bazie: status poza `open`, `quoted`, `published` albo ustawione `selected_quote_id`. Robią to triggery na `project_request` i `bulk_product_inquiry`, więc dotyczy to każdej ścieżki (zamknięcie przez admina lub klienta, wybór oferty, zakończenie wyboru w projekcie własnym, przyszłe ścieżki). Upływ terminu (`deadline_at`) nie jest zapisem, więc od tej chwili każde zapytanie odczytu (listy, kreator, widok admina) pomija szkic. Cron co 6 godzin (`/api/cron/large-orders-reminders`) usuwa fizycznie szkice, których termin minął ponad 7 dni temu. Gdy admin przedłuży termin (`extendDeadline`) w ciągu tych 7 dni, szkic wraca.
- **AC-15**: Gdy zapytanie przestaje przyjmować oferty w trakcie pracy w kreatorze, następny zapis zwraca `closed`, a kreator pokazuje „To zapytanie nie przyjmuje już ofert”, przełącza formularz w tryb tylko do odczytu i przestaje zapisywać.

Widoczność
- **AC-16**: „Moje wyceny” (`/producer/panel/board-quotes`) pokazuje szkice jako wiersze ze statusem „Szkic” (albo „Szkic poprawki”, gdy istnieje aktywna oferta dla klucza), datą ostatniej zmiany, linkiem „Dokończ” i akcją „Odrzuć”. Strona zapytania zamiast „Złóż ofertę” albo „Popraw ofertę” pokazuje „Dokończ szkic” z „Zapisano 28 lis”. Panel wariantów (0077) pokazuje „Dokończ poprawkę” przy wariancie, który ma szkic, i „Dokończ nowy wariant”, gdy jest szkic nowego wariantu.
- **AC-17**: Szczegół zapytania w adminie (`/internal/large-orders/[id]`) pokazuje blok „W trakcie wyceny” z nazwą firmy producenta i datą ostatniej zmiany każdego szkicu, bez jego treści. Brak szkiców oznacza brak bloku.
- **AC-18**: Szkic nie jest ofertą nigdzie poza AC-16 i AC-17. Inwestor go nie widzi, a szkic nie zmienia statusu zapytania (`quoted`). Nie liczy się do liczników ofert, licznika tablicy „bez wyceny”, pulpitu producenta, przypomnień o terminie ani maili. Żaden odczyt `project_quote` nie zaczyna czytać szkiców.

Pomoc ⓘ
- **AC-19**: Nowy komponent `InfoTip` w `components/ui` to przycisk ⓘ z dostępną nazwą „Więcej informacji: {pole}”.
  - Przy urządzeniu z myszką (`@media (hover: hover) and (pointer: fine)`) dymek pokazuje się po najechaniu i po fokusie klawiatury. Na dotyku otwiera się i zamyka stuknięciem.
  - Esc i klik poza dymkiem zamykają go, a fokus wraca na przycisk. Tekst jest powiązany przez `aria-describedby`.
  - Dymek nie zasłania pola, którego dotyczy (pozycjonowanie z odbiciem od krawędzi ekranu).
  - Dymki stoją przy dziewięciu miejscach: nazwa wariantu, netto lub brutto, cena całkowita i cena za sztukę (jeden dymek), VAT, co jest w cenie, tryby logistyki, ważność oferty, czas realizacji i okno dostawy (jeden dymek), PDF.
  - Teksty (sekcja „Teksty dymków”) są krótkie, bez linków, w pl, en, de i nl.

Odporność
- **AC-20**: Wyjście ze strony (zamknięcie karty, odświeżenie, link w panelu), gdy jest niezapisana zmiana albo zapis się nie udał, pokazuje ostrzeżenie przeglądarki. Bez niezapisanych zmian ostrzeżenia nie ma.
- **AC-21**: Szkic ma licznik wersji `revision` (liczba całkowita, +1 przy każdym zapisie), a zapis wysyła znany numer. Gdy w bazie jest wyższy numer (ta sama oferta otwarta w dwóch kartach albo u dwóch osób z firmy), zapis odmawia (`conflict`), a kreator pokazuje „Szkic zmieniono w innym oknie” z przyciskiem „Wczytaj najnowszy”. Gdy przeglądarka zna numer, a szkicu już nie ma (wysłany albo odrzucony w innej karcie), zapis odmawia (`gone`) i nie tworzy szkicu na nowo. Kreator pokazuje „Ten szkic został wysłany albo odrzucony”. Nic nie jest nadpisywane ani wskrzeszane po cichu.

Szybka ścieżka „sam PDF” (decyzja Stanisława z 2026-12-01: „póki co wszystko ręcznie przeglądamy, a producenci wolą wysyłać PDF mailem”)
- **AC-22**: Nowa oferta (i poprawka oferty `pdf_only`) zaczyna się od ekranu wyboru z dwiema dużymi kartami: „Wyślij sam PDF (najszybciej)” i „Wypełnij formularz krok po kroku”. Ekranu wyboru nie ma w dwóch sytuacjach: gdy istnieje szkic formularza (kreator otwiera się od razu w kroku, AC-8) i przy poprawce oferty z formularza (od razu krok 1, a PDF można podmienić w kroku 5). Link „Wolę wysłać sam PDF” w stopce kroku 1 wraca do ekranu wyboru, a istniejący szkic zostaje.
- **AC-23**: Ścieżka „sam PDF” to jeden ekran: wybór pliku (PDF, do 20 MB, te same reguły co dziś w 0063 i 0085), opcjonalna notatka, a przy projekcie własnym 0077 nazwa wariantu (obowiązkowa dla nowego wariantu, tylko do odczytu przy poprawce). Przycisk „Wyślij ofertę PDF” jest aktywny, gdy plik jest wybrany. Jedno kliknięcie wgrywa plik (z paskiem postępu) i od razu wysyła ofertę, więc nie ma stanu „plik wgrany, oferta niewysłana”. Nie ma tu szkicu ani autozapisu.
- **AC-24**: Oferta PDF i jej plik powstają razem albo wcale. Kolejność wygląda tak:
  - Nowy cel wgrania `project_quote_pdf_only` w `upload_intent` jest przypięty do zapytania, nie do oferty.
  - Bezpośrednie wgranie do R2 działa jak w 0085.
  - `submitPdfOnlyQuote(intentId, …)` sprawdza, że wgranie należy do tego producenta, do tego zapytania, nie jest zużyte ani przeterminowane. Potem robi te same kroki co `confirmProjectQuotePdfUpload` (sprawdzenie pliku, `validateDocumentPdf`, kopia do `quote-pdfs/<uuid>.pdf`).
  - Na końcu jeden `db.batch`: blokada doradcza, zastąpienie poprzedniej aktywnej oferty według tej samej zasady nazwy wariantu co w `submitProjectQuote`, INSERT oferty `pdf_only` z identyfikatorem wygenerowanym w kodzie, `INSERT document ... WHERE EXISTS (oferta)`, `UPDATE upload_intent SET consumed_at ... WHERE consumed_at IS NULL AND EXISTS (oferta)` i usunięcie szkicu z tym samym warunkiem.
  - Gdy oferta nie powstała (zamknięte, termin, blokada publikacji), kopia pliku jest usuwana (`discardIntentObject`), a producent dostaje czytelny powód (`explainRejectedQuote`). Przy błędzie wgrania widzi „Nie udało się wgrać pliku” i może spróbować jeszcze raz.
- **AC-25**: Oferta `pdf_only` ma w bazie `kind = 'pdf_only'` i puste pola ceny, zakresu, logistyki i warunków. Dla `kind = 'form'` wszystko zostaje jak dziś: cena łączna jest obowiązkowa i większa od zera, a pilnuje tego CHECK w bazie. Oferta PDF liczy się jak każda wysłana oferta: zmienia status zapytania na `quoted`, znika z licznika „bez wyceny” i wysyła ten sam mail do zespołu (z „Oferta w PDF” zamiast kwoty).
- **AC-26**: Każdy widok oferty sprawdza `kind`. Dla `pdf_only` w miejscu kwoty stoi „Cena w PDF” z przyciskiem pobrania pliku. Pola z wartością domyślną w bazie (`price_tax_mode = net`, `logistics = {}`) nie są pokazywane jako „netto” ani „do późniejszej wyceny”. Dotyczy to:
  - widoku inwestora i tabeli porównania,
  - panelu admina (lista, szczegół, porównanie wariantów 0077),
  - „Moich wycen” i panelu wariantów producenta,
  - maila do zespołu.

  Brak ceny nigdzie nie jest pokazany ani liczony jako zero. Admin publikuje ofertę `pdf_only` tak samo jak każdą inną (bez przepisywania pól), a inwestor po publikacji widzi „Szczegóły w PDF” i plik. Jeśli wiersz `document` takiej oferty zniknie (miękkie usunięcie), widok pokazuje „Plik niedostępny, skontaktuj się z ModularHub” zamiast pustej oferty.
- **AC-27**: Poprawka oferty `pdf_only` pozwala wybrać ponownie: nowy PDF (zastępuje wersję) albo formularz krok po kroku. Gdy producent wyśle pełną wersję z formularza, zastępuje ona wersję PDF jak każda poprawka. PDF przechodzi do nowej wersji jako kopia obiektu R2 pod nowym kluczem (`copyPrivateObject`, nigdy wspólny klucz dla dwóch wierszy `document`), chyba że producent w kroku 5 wybierze inny plik albo go usunie. Przekazywana oferta musi należeć do tego producenta i tego zapytania.

Analityka i regresja
- **AC-28**: Zdarzenia PostHog przez `lib/observability`:
  - `quote_wizard_started`: pierwsze otwarcie kreatora bez szkicu.
  - `quote_draft_saved`: tylko zapis, który utworzył szkic (`saveQuoteDraft` zwraca `created: true`).
  - `quote_wizard_step_viewed`: pole `step` 1..5.
  - istniejące `project_quote_submitted` z nowymi polami `fromDraft` i `kind` (`form` | `pdf_only`).

  Każde zdarzenie ma pola `source` (`project_request` | `bulk_product_inquiry`) i `isRevision`. Bez kwot, treści i danych osobowych.
- **AC-29**: Oferta z formularza wygląda w bazie tak samo jak przed zmianą (te same kolumny, ta sama walidacja serwera, to samo zastępowanie wersji i wariantów). Istniejące testy `submitProjectQuote`, `validateQuoteDraft` i e2e oferty (`e2e/przetarg-cala-sciezka-0070.spec.ts`) przechodzą po przepisaniu kroków UI. `npm run build`, `npm run test`, `npm run lint` i `npm run check:translations` przechodzą, a wszystkie nowe teksty są w pl, en, de, nl.

## Decision

**Chosen option**: Option 1: osobna strona kreatora, osobna tabela szkiców `project_quote_draft` z danymi formularza w `jsonb`, oferta `pdf_only` wysyłana jednym kliknięciem.

`project_quote` zostaje tabelą wyłącznie wysłanych ofert, a szkic żyje obok, kluczowany tą samą nazwą wariantu co oferta. Usuwają go: akcja wysyłki (w tym samym batchu, tylko gdy oferta powstała), triggery przy zamknięciu zapytania i cron tydzień po terminie. Oferta dostaje rodzaj (`kind`: `form` albo `pdf_only`). Dla `pdf_only` cena jest pusta, a plik powstaje w tym samym batchu co oferta. UI jest budowany z komponentów `components/ui` i tokenów marki panelu (źródło wyglądu: obecny design system, bez osobnej makiety).

**Implementation skills**: `nextjs-app-router-patterns` (`wshobson/agents`, `.agents/skills/nextjs-app-router-patterns/`) · `drizzle` (`bobmatnyc/claude-mpm-skills`, `.agents/skills/drizzle/`) · `zod` (`pproenca/dot-skills`, `.agents/skills/zod/`) · `headlessui` (`bobmatnyc/claude-mpm-skills`, `.agents/skills/headlessui/`) · `lucide-icons` (`aksuharun/skills`, `.agents/skills/lucide-icons/`) · `aws-sdk-js-v3-usage` (`aws/agent-toolkit-for-aws`, `.agents/skills/aws-sdk-js-v3-usage/`) · `posthog-instrumentation` (`posthog/posthog-for-claude`, `.agents/skills/posthog-instrumentation/`) · `vitest` (`antfu/skills`, `.agents/skills/vitest/`) · `playwright-cli` (`microsoft/playwright-cli`, `.agents/skills/playwright-cli/`)

## Rationale

Reasoning and options: see [rationale.md](rationale.md).

## Feature design

**Data model sketch** (migracja `drizzle/0084_quote_draft_and_pdf_only.sql`, numerowana po `0082` i `0083` ze spec 0094, które muszą być w repo wcześniej):

| Kolumna `project_quote_draft` | Typ | Reguła |
|---|---|---|
| `id` | uuid PK, `defaultRandom()` | |
| `producer_id` | uuid NOT NULL, FK `producer.id` ON DELETE CASCADE | właściciel |
| `project_request_id` | uuid NULL, FK `project_request.id` ON DELETE CASCADE | dokładnie jedno z dwóch |
| `bulk_product_inquiry_id` | uuid NULL, FK `bulk_product_inquiry.id` ON DELETE CASCADE | |
| `variant_key` | text NOT NULL default `''` | `coalesce(lower(btrim(variant_label)), '')` istniejącego wariantu, ustalone przy tworzeniu, niezmienne; `''` dla zapytań klientów, zapytań o produkt i nowego wariantu |
| `base_quote_id` | uuid NULL, FK `project_quote.id` ON DELETE SET NULL | aktywna oferta w chwili startu szkicu (AC-11), bez unikalności |
| `payload` | jsonb NOT NULL | Zod `quoteDraftPayloadSchema`, do 64 KB |
| `payload_version` | smallint NOT NULL default 1 | |
| `last_step` | smallint NOT NULL default 1 | CHECK 1..5 |
| `revision` | integer NOT NULL default 1 | +1 przy każdym zapisie (AC-21) |
| `updated_by_user_id` | text NULL, FK `users.id` ON DELETE SET NULL | |
| `created_at`, `updated_at` | timestamptz NOT NULL default now() | `updated_at` tylko do wyświetlania, nigdy do porównań |

Ograniczenia i indeksy:
- CHECK `project_quote_draft_exactly_one_link` (wzorzec `project_quote_exactly_one_link`).
- CHECK `project_quote_draft_product_inquiry_no_variant`: `bulk_product_inquiry_id IS NULL OR variant_key = ''`.
- CHECK `last_step BETWEEN 1 AND 5`.
- Unikalny częściowy indeks `project_quote_draft_per_request` na `(producer_id, project_request_id, variant_key) WHERE project_request_id IS NOT NULL` i `project_quote_draft_per_product_inquiry` na `(producer_id, bulk_product_inquiry_id) WHERE bulk_product_inquiry_id IS NOT NULL`. Upsert podaje predykat indeksu jawnie (`targetWhere` w Drizzle).
- Indeks `project_quote_draft_producer_idx` na `(producer_id, updated_at DESC)` pod listę „Moje wyceny”.
- Triggery `delete_quote_drafts_on_request_close` (AFTER UPDATE OF `status`, `selected_quote_id` ON `project_request`) i `delete_quote_drafts_on_product_inquiry_close` (to samo na `bulk_product_inquiry`) usuwają szkice tego zapytania, gdy `NEW.status NOT IN ('open','quoted','published') OR NEW.selected_quote_id IS NOT NULL`. Komentarz w SQL wskazuje `PRODUCER_VISIBLE_STATUSES` z `lib/project-request-statuses.ts`, a test porównuje obie listy. `platform_marked_quote_id` (tymczasowe oznaczenie admina) celowo nie uruchamia triggera.

Zmiany w istniejących tabelach (ta sama migracja):
- `project_quote.kind`: nowy enum `project_quote_kind` (`form`, `pdf_only`), NOT NULL default `form`. Istniejące wiersze dostają `form` z defaultu.
- Nowy CHECK `project_quote_form_has_price`: `kind = 'pdf_only' OR total_price_cents IS NOT NULL`, dodany przed zdjęciem NOT NULL z `total_price_cents`, więc w żadnej chwili oferta z formularza nie może zostać bez ceny. Istniejący CHECK `total_price_cents > 0` zostaje bez zmian (przepuszcza NULL).
- `upload_intent`: CHECK `upload_intent_purpose` dostaje wartość `project_quote_pdf_only`, a CHECK `upload_intent_target` dostaje gałąź: `purpose = 'project_quote_pdf_only' AND (project_request_id IS NOT NULL)::int + (bulk_product_inquiry_id IS NOT NULL)::int = 1 AND project_quote_id IS NULL AND project_request_group_id IS NULL AND support_ticket_id IS NULL AND actor_kind = 'producer'`. To tekstowa kolumna z CHECK, nie enum. Nowy enum `project_quote_kind` nie jest używany w predykatach tej migracji, więc pułapka z `lib/db/AGENTS.md` („nowa wartość enuma w tej samej transakcji”) nie występuje.
- Wiersz `document` oferty PDF ma ten sam `purpose = 'project_quote_pdf'` co dziś (spec 0063) i jest przypięty do `project_quote_id`, więc pobieranie (`getProjectQuotePdfUrl`) i indeks `document_one_quote_pdf_per_quote` działają bez zmian.

`payload` (Zod `quoteDraftPayloadSchema`, `lib/quote-draft.ts`): obiekt z polami tekstowymi formularza dokładnie jak w `QuoteForm` (`variantLabel` tylko dla nowego wariantu, `priceTaxMode`, `vatRatePercent`, `totalPriceEur`, `unitPriceEur`, `scopeIncluded`, `scopeExcluded`, `logistics` z trzema pozycjami `{ mode, amountEur, maxAmountEur, note }`, `paymentPlan`, `validUntil`, `warrantyNote`, `proposedLeadTimeWeeks`, `deliveryWindowFrom`, `deliveryWindowTo`, `notes`). Każde pole jest opcjonalnym stringiem z tymi samymi limitami długości co formularz (60, 500, 5000), bez walidacji formatu, bo szkic może być niepoprawny.

**State transitions** (szkic):
brak → istnieje (pierwsza zmiana pola, `revision = 1`) → nadpisany (autozapis, `revision + 1`) → usunięty (wysłanie | odrzucenie | trigger zamknięcia | cron 7 dni po terminie). Między upływem terminu a usunięciem szkic istnieje, ale każdy odczyt go pomija (`deadline_at >= now()`), a przedłużenie terminu go przywraca.

**API surface** (akcje serwera `"use server"` w `lib/quote-draft-actions.ts`, odczyty w `lib/db/queries.ts`):

| Akcja albo odczyt | Wejście | Wyjście | Dostęp | Błędy |
|---|---|---|---|---|
| `saveQuoteDraft` | link (`projectRequestId` albo `bulkProductInquiryId`), `variantKey`, `payload`, `lastStep`, `knownRevision?` | `{ ok: true, revision, created }` | sesja producenta, te same warunki co `submitProjectQuote` (weryfikacja, dopasowanie, zapytanie przyjmuje oferty, brak blokady publikacji), `variantKey` niepusty musi odpowiadać aktywnemu wariantowi tego producenta w tym zapytaniu | `closed`, `locked`, `no_access`, `conflict`, `gone`, `invalid` |
| `discardQuoteDraft` | link, `variantKey` | `{ ok: true }` | właściciel szkicu | `no_access` |
| `rebaseQuoteDraft` | link, `variantKey`, `mode: "continue" \| "restart"` | `{ ok, revision }` | właściciel | `no_active_version` |
| `submitProjectQuote` (zmiana) | dzisiejsze wejście plus `fromDraft?: boolean`, `keepPdfFromQuoteId?` | bez zmian | bez zmian; `keepPdfFromQuoteId` musi należeć do tego producenta i zapytania | bez zmian; w batchu `DELETE` szkicu i (dla PDF) INSERT `document` z warunkiem `EXISTS (nowa oferta)` |
| `requestPdfOnlyQuoteUpload` | link, `filename`, `sizeBytes` | `{ ok, intentId, uploadUrl }` | jak `saveQuoteDraft` | `closed`, `locked`, `no_access`, `too_large`, `invalid_type`, limity z 0085 |
| `submitPdfOnlyQuote` | link, `intentId`, `notes?`, `variantLabel?` | `{ ok, quoteId }` | jak `submitProjectQuote`; wgranie tego producenta i tego zapytania | `not_uploaded`, `file_rejected`, `expired`, błędy `submitProjectQuote` |
| `getQuoteDraft` | `producerId`, link, `variantKey` | szkic albo `null` (pomija zapytania po terminie i zamknięte) | tylko z serwera | |
| `getQuoteDraftsForProducer` | `producerId` | lista z tytułem zapytania, `variantKey`, `updatedAt`, czy jest aktywna oferta | | |
| `getQuoteDraftActivityForRequest` | `kind`, `id` | `[{ producerName, updatedAt }]` | tylko admin | |
| `purgeExpiredQuoteDrafts` | brak | liczba usuniętych | z crona `large-orders-reminders` | |

Wspólny filtr odczytu szkiców (`openDraftParentSql`) korzysta z `PRODUCER_VISIBLE_STATUSES_SQL_LIST`, `selected_quote_id IS NULL` i `deadline_at >= now()`. Autozapis nie ma osobnego limitu częstotliwości: wystarczają debounce 3 sekundy, limit 64 KB i sesja producenta.

**Teksty dymków** (pl; /develop tłumaczy na en, de, nl, a Stanisław przegląda przed wdrożeniem):
- Nazwa wariantu: „Wariant to osobna oferta w tym samym projekcie, np. stan surowy i pod klucz. Możesz złożyć do pięciu wariantów.”
- Netto lub brutto: „Zaznacz, czy podane kwoty zawierają VAT. Nic nie przeliczamy za Ciebie, inwestor zobaczy cenę z tą informacją.”
- Cena całkowita i za sztukę: „Cena całkowita obejmuje całe zapytanie, wszystkie sztuki razem. Cenę za sztukę podaj, jeśli każda sztuka kosztuje tyle samo.”
- VAT: „Stawka VAT dla tej oferty. Przy sprzedaży firmie z innego kraju UE stawka może wynosić 0%, sprawdź to ze swoją księgowością.”
- Co jest w cenie: „Wypisz konkretnie, np. moduły w stanie deweloperskim, instalacja elektryczna i wodna, okna trzyszybowe. Im dokładniej, tym łatwiej porównać oferty.”
- Tryby logistyki: „Kwota: znasz koszt. Widełki: znasz przedział. Do późniejszej wyceny: koszt nieznany, inwestor zobaczy, że nie jest wliczony, nigdy jako zero.”
- Ważność oferty: „Do tego dnia obowiązuje podana cena. Ustaw datę, której możesz dotrzymać przy obecnych cenach materiałów.”
- Czas realizacji i okno dostawy: „Czas realizacji to liczba tygodni od podpisania umowy. Okno dostawy to konkretne daty, w których możesz dostarczyć, jeśli już je znasz.”
- PDF: „Twój dokument oferty, np. z rysunkami. Inwestor zobaczy go dopiero po opublikowaniu oferty przez ModularHub. Szkic nie przechowuje pliku.”

**Key invariants**:
- Wiersz `project_quote` istnieje tylko dla wysłanej oferty. Szkic nigdy nie trafia do `project_quote` ani nie zmienia statusu zapytania.
- Szkic i oferta mają ten sam klucz (producent, zapytanie, znormalizowana nazwa wariantu). Wysłanie szkicu zastępuje dokładnie tę ofertę, którą wskazuje klucz, w obu ścieżkach wysyłki.
- Każdy krok batcha, który zależy od powstania oferty (usunięcie szkicu, INSERT `document`, zużycie wgrania), ma warunek `EXISTS (nowa oferta)`. Odrzucona oferta nie zmienia niczego innego.
- Szkic jest widoczny tylko dla zapytania, które przyjmuje oferty. `saveQuoteDraft` odmawia przy zamkniętym albo zablokowanym zapytaniu, trigger usuwa szkic przy zamknięciu, a każdy odczyt pomija szkic po terminie.
- Usunięty szkic nie wraca przez spóźniony autozapis (`gone`).
- Oferta `form` zawsze ma cenę większą od zera (CHECK). Oferta `pdf_only` dostaje dokładnie jeden PDF w batchu, który ją tworzy. Tego nie da się wyrazić CHECK między tabelami, więc odczyt obsługuje brak pliku (AC-26).
- Brak ceny nigdy nie jest pokazywany ani liczony jako zero. Każdy widok rozgałęzia się po `kind`.
- Dwa wiersze `document` nigdy nie wskazują tego samego obiektu R2.
- Źródłem prawdy o kompletności jest `validateQuoteDraft` po obu stronach. Stan kroków w pasku jest wyliczany z tej samej funkcji.

**Security model**:
- Szkic czyta i zapisuje wyłącznie firma producenta, do której należy (`producer_id` z sesji przez `getProducerIdForUser`, nigdy z przeglądarki). Każdy użytkownik tej firmy ma ten sam dostęp.
- `saveQuoteDraft` i `requestPdfOnlyQuoteUpload` sprawdzają te same warunki co wysyłka, więc producent, który nie widzi zapytania (status `pending_review` ze spec 0094, brak dopasowania, brak weryfikacji), nie może też założyć szkicu ani wgrać pliku.
- `submitPdfOnlyQuote` przyjmuje tylko wgranie z `actor_kind = 'producer'`, `actor_user_id` tej samej firmy i tym samym zapytaniem. `keepPdfFromQuoteId` musi należeć do tego producenta i zapytania.
- Admin widzi tylko fakt istnienia szkicu i datę (AC-17), nigdy treści. Inwestor nie ma żadnego odczytu szkiców.
- Szkic nie zawiera danych osobowych inwestora, a jego retencja jest krótka (do zamknięcia zapytania albo tydzień po terminie).

**Configuration required**: brak nowych zmiennych środowiskowych.

**Critical test scenarios**:
- Happy path: producent otwiera kreator, wypełnia krok 1, przechodzi do kroku 3, zamyka kartę, wraca na innym urządzeniu, ląduje w kroku 3 z danymi, kończy i wysyła. Oferta w bazie jest taka jak z dzisiejszego formularza, a szkic jest usunięty. Weryfikuje **AC-2**, **AC-7**, **AC-8**, **AC-12**, **AC-29**.
- Odrzucona wysyłka: termin mija między otwarciem a wysłaniem, `submitProjectQuote` zwraca błąd, a szkic dalej istnieje. Weryfikuje **AC-12**.
- Pasek kroków: pusty formularz pokazuje „brakuje” w krokach 1, 2 i 4 oraz „gotowy” w kroku 3 (logistyka ma domyślnie „do późniejszej wyceny”). Wpisanie ceny zmienia stan kroku 1. Weryfikuje **AC-3**, **AC-4**.
- Zamknięcie i termin: admin zamyka zapytanie i szkic znika (trigger). Inwestor wybiera ofertę innego producenta i szkic znika. Termin mija: szkic znika z list od razu, a po przedłużeniu terminu w ciągu 7 dni wraca. Zapytanie zamyka się przy otwartym kreatorze: następny zapis zwraca `closed`, a formularz jest tylko do odczytu. Weryfikuje **AC-14**, **AC-15**.
- Warianty: poprawka wariantu „Pod klucz” ma nazwę tylko do odczytu, a wysłanie zastępuje tylko ten wariant. Szkic nowego wariantu i szkic poprawki innego wariantu istnieją obok siebie. Weryfikuje **AC-2**, **AC-9**.
- Konflikty: dwie karty z tą samą poprawką. Wysłanie w karcie A powoduje, że spóźniony autozapis w karcie B dostaje `gone` i nie wskrzesza szkicu. Dwa równoczesne zapisy: drugi dostaje `conflict`. Nowa wersja oferty wysłana z innej karty: otwarcie szkicu pokazuje ostrzeżenie i dwa wyjścia. Weryfikuje **AC-11**, **AC-21**.
- Dostęp: producent B nie wczyta szkicu producenta A ani nie zapisze szkicu do zapytania, do którego nie jest dopasowany (404, `no_access`). Oferta opublikowana i zablokowana pokazuje blokadę od razu, a zapis zwraca `locked`. Inwestor nie ma żadnej ścieżki do szkiców. Weryfikuje **AC-1**, **AC-18**.
- Niewidoczność: zapytanie ze szkicem i bez oferty nadal liczy się jako „bez wyceny”, nie zmienia statusu na `quoted` i dostaje przypomnienia o terminie. Weryfikuje **AC-18**.
- Sam PDF: producent wybiera „Wyślij sam PDF”, wybiera plik i jednym kliknięciem wysyła. W bazie jest oferta `pdf_only` z jednym `document` pod kluczem `quote-pdfs/…`, wgranie jest zużyte, a zapytanie ma status `quoted`. Inwestor po publikacji widzi „Szczegóły w PDF” i pobiera plik. Wysyłka po terminie nie tworzy oferty i usuwa kopię pliku. Wgranie cudzego `intentId` jest odrzucone. Weryfikuje **AC-22**, **AC-23**, **AC-24**, **AC-25**, **AC-26**.
- Bez ceny: porównanie inwestora z jedną ofertą `form` i jedną `pdf_only` nigdzie nie pokazuje „0 EUR”, „netto” ani „do późniejszej wyceny” przy ofercie PDF. Próba wstawienia oferty `form` bez ceny kończy się błędem CHECK. Poprawka `pdf_only` przez formularz startuje z pustą ceną. Weryfikuje **AC-10**, **AC-25**, **AC-26**.
- Z PDF na formularz: poprawka oferty `pdf_only` przez formularz zastępuje wersję, a nowa wersja ma własną kopię PDF pod innym kluczem. Weryfikuje **AC-27**.
- Dymki: Tab do ⓘ pokazuje dymek, Esc go zamyka i fokus wraca na przycisk. Na emulacji dotyku stuknięcie otwiera i zamyka. Weryfikuje **AC-19**.

## Build plan

Tracer Bullet (z epiki Produkcja): najpierw cienki wątek przez wszystkie warstwy na tablicy ModularProjects (baza, akcja, strona, wysyłka), potem pogrubianie postępu, poprawek, drugiej ścieżki, pomocy, PDF i list.

1. Migracja `0084` (tabela szkiców, CHECK, indeksy, dwa triggery, `project_quote.kind`, CHECK ceny, zdjęcie NOT NULL, gałąź `upload_intent`), `projectQuoteDraft` i `kind` w `lib/db/schema.ts`, `quoteDraftPayloadSchema`, `QUOTE_FIELD_STEP` i `openDraftParentSql` w `lib/quote-draft.ts`. Testy triggerów na dev Neon (zamknięcie, wybór, zakończenie wyboru w projekcie własnym, oznaczenie admina bez efektu) i test zgodności listy statusów z `PRODUCER_VISIBLE_STATUSES`. Migracja na prod przed wdrożeniem kodu. Spełnia **AC-9**, **AC-14**, **AC-18**, **AC-25**.
2. Cienki wątek na tablicy: strona `/producer/panel/board/[id]/quote` z pięcioma krokami jako prostymi sekcjami (pola wydzielone z `QuoteForm` do komponentów kroków w `components/producent/quote-wizard/`), `saveQuoteDraft` z `revision`, autozapisem i przyciskiem, `getQuoteDraft` przy otwarciu, `submitProjectQuote` z `fromDraft` i warunkowym usunięciem szkicu w batchu, przycisk na stronie zapytania jako link. Spełnia **AC-1**, **AC-2**, **AC-7**, **AC-8**, **AC-12**, **AC-29**.
3. Postęp i układ: poziomy pasek kroków ze stanami i licznikiem, lista braków na kroku, przyklejona stopka ze wskaźnikiem zapisu, `?step` w adresie, krok 5 z kartami i „Edytuj”, wariant mobilny paska. Spełnia **AC-3**, **AC-4**, **AC-5**.
4. Boczna kolumna z podsumowaniem zapytania (desktop) i przycisk „Pokaż zapytanie” (telefon), z istniejących odczytów strony zapytania. Spełnia **AC-6**.
5. Poprawki i odporność: start z aktualnej oferty dla wszystkich ścieżek (`QuoteFormInitialValues` wspólne), `base_quote_id` z ostrzeżeniem i `rebaseQuoteDraft`, `discardQuoteDraft` z potwierdzeniem, `conflict` i `gone` z anulowaniem zapisów w przeglądarce, `closed` i `locked` w trakcie pracy, ostrzeżenie przy wyjściu ze strony. Spełnia **AC-10**, **AC-11**, **AC-13**, **AC-15**, **AC-20**, **AC-21**.
6. Druga ścieżka i warianty: strona `/producer/panel/product-inquiries/[id]/quote`, `?variant=` z nazwą tylko do odczytu przy poprawce, `PlatformVariantsPanel` z linkami „Edytuj”, „Dodaj wariant”, „Dokończ poprawkę” i „Dokończ nowy wariant”. Spełnia **AC-1**, **AC-2**, **AC-9**, **AC-16**.
7. `InfoTip` w `components/ui` (z testem dostępności), dziewięć dymków i ich teksty w pl, en, de, nl. Spełnia **AC-19**.
8. Listy i admin: szkice w „Moich wycenach” (`getQuoteDraftsForProducer`), „Dokończ szkic” na stronach zapytań, blok „W trakcie wyceny” w adminie (`getQuoteDraftActivityForRequest`), `purgeExpiredQuoteDrafts` w cronie. Spełnia **AC-14**, **AC-16**, **AC-17**.
9. Oferta bez ceny w odczytach: `totalPriceCents: number | null` i `kind` w typach, rozgałęzienie po `kind` z „Cena w PDF” i obsługą brakującego pliku w każdym miejscu odczytu (około 12: `lib/db/queries.ts`, `lib/notifications/large-order-team.ts`, `app/[locale]/internal/large-orders/[id]/page.tsx`, `board-quotes/page.tsx`, `PlatformQuoteComparison`, `QuoteComparisonTable`, `PlatformVariantsPanel`, `lib/platform-quote-variants.ts`; lista do potwierdzenia przez `tsc`). Spełnia **AC-10**, **AC-25**, **AC-26**.
10. Ścieżka „sam PDF”: ekran wyboru na starcie, `requestPdfOnlyQuoteUpload` i `submitPdfOnlyQuote` (sprawdzenie wgrania, kopia do `quote-pdfs/`, batch z warunkami `EXISTS`, sprzątanie kopii przy odrzuceniu), poprawka `pdf_only` (nowy PDF albo formularz z `keepPdfFromQuoteId` i kopią obiektu). Spełnia **AC-22**, **AC-23**, **AC-24**, **AC-27**.
11. Analityka: trzy nowe zdarzenia oraz pola `fromDraft` i `kind` w `lib/observability/types.ts` i miejscach wywołań. Spełnia **AC-28**.
12. Sprzątanie i regresja: usunięcie `QuoteFormModal` i nieużywanych kluczy `QuoteForm.open`/`close`, przepisanie e2e oferty (0070, 0094) na kreator, nowy e2e szkicu (zapis, powrót, wysłanie) i e2e „sam PDF”, pełny `build`, `test`, `lint`, `check:translations`. Spełnia **AC-29**.

## Migration plan

**Strategy**: bezpośrednia zamiana w jednym wdrożeniu, migracja wcześniej.
**Phases**:
1. `0084` na dev, potem na prod, po `0082` i `0083` ze spec 0094. Migracja przed kodem jest bezpieczna z trzech powodów. Nowa tabela i triggery usuwają tylko z niej. `kind` ma default `form`. A zdjęcie NOT NULL z ceny nie zmienia niczego, co zapisuje stary kod, bo nowy CHECK dalej wymaga ceny dla `form`.
2. Wdrożenie kodu z kreatorem, ścieżką PDF i bez `QuoteFormModal`.

**Rollback**: revert commitu przywraca modal. Tabela `project_quote_draft` zostaje nieużywana i nieszkodliwa. Jeśli po wdrożeniu powstały oferty `pdf_only`, stary kod nie umie ich pokazać (pusta cena), więc przed revertem trzeba je przejrzeć ręcznie i ustawić jako `superseded` albo zostawić kod odczytu z kroku 9.
**Risks**: rozjazd listy statusów w triggerze z `PRODUCER_VISIBLE_STATUSES` przy przyszłej zmianie (pilnuje test z kroku 1). E2e oferty z 0070 i 0094 klikają dziś modal i muszą być przepisane w tym samym wdrożeniu. Spec 0094 nie jest jeszcze w commicie, a jej migracje `0082` i `0083` zajmują wcześniejsze numery.

## Consequences

**Positive**:
- Producent widzi swój postęp i braki przez cały czas, a nie dopiero na dole długiego formularza.
- Przerwana wycena nie ginie. Działa między urządzeniami i osobami w firmie.
- Poprawka oferty na tablicy przestaje startować od pustego formularza.
- Oferty z maili trafiają do panelu przy zapytaniu, gotowe do publikacji.
- ModularHub widzi, kto zaczął wycenę, co ułatwia przypominanie.
- `project_quote` i jego odczyty nie zaczynają widzieć szkiców, więc szkic nie może wyciec do inwestora ani do liczników.

**Negative / tradeoffs**:
- Nowa tabela, dwa triggery, sześć akcji i dwie strony to więcej kodu do utrzymania niż sam modal.
- PDF trzeba wybrać przy każdym wysłaniu z formularza, nie da się go przygotować w szkicu.
- Lista statusów „przyjmuje oferty” żyje też w SQL triggera, obok TypeScript (pilnuje tego test).
- Autozapis co kilka sekund to więcej zapisów do Neon w czasie pisania (pomijalne przy obecnym ruchu, ale nie zero).
- Usunięcie szkicu przy zamknięciu jest nieodwracalne: producent, któremu zapytanie wznowiono (`reopenRequest`), zaczyna od zera.
- Oferty `pdf_only` są dla inwestora trudniejsze do porównania (brak ceny w tabeli). Świadomie przyjęte „na razie”, bo ModularHub i tak przegląda każdą ofertę. Gdy ofert PDF będzie dużo, wrócimy do przepisywania pól przez admina albo do wymagania samej ceny.
- Ścieżka „sam PDF” może przyciągnąć producentów, którzy wypełniliby formularz. Pole `kind` w analityce (AC-28) pokaże, czy tak się dzieje.
- `total_price_cents` przestaje być w bazie gwarantowane dla wszystkich ofert. Każdy przyszły odczyt (raporty, prowizja, sortowanie) musi sprawdzić `kind`.
- Poprawka PDF na formularz kopiuje obiekt w R2 (dwie kopie tego samego pliku zamiast współdzielenia).

**Neutral**:
- Strona zapytania traci modal, więc producent przechodzi na inny adres i wraca linkiem.
- Krok 3 (logistyka) jest „gotowy” od startu, bo „do późniejszej wyceny” to poprawna wartość domyślna. Pasek pokazuje to wprost.
- Cron usuwa szkice tydzień po terminie, a nie od razu (decyzja „usuwaj od razu” dotyczy zamknięcia zapytania). Dla producenta szkic znika natychmiast, bo odczyty go pomijają, a tydzień zapasu pozwala przywrócić szkic po przedłużeniu terminu.

## Follow-up

- [ ] Stanisław przegląda teksty dziewięciu dymków (szczególnie VAT i PDF) przed wdrożeniem.
- [ ] Sprawdzić przy budowie, kto dokładnie widzi PDF oferty (0063, 0070) i dopasować tekst dymka PDF, jeśli różni się od „inwestor po publikacji”.
- [ ] Poradnik w Pomocy (spec 0091) „Jak złożyć wycenę” warto zaktualizować o kroki, szkic i ścieżkę PDF.
- [ ] Do rozważenia później: przypomnienie mailem „Masz niedokończoną wycenę” przed terminem (dziś poza zakresem).
- [ ] Do decyzji później: czy admin ma móc przepisać dane z PDF do pól oferty (np. dla porównania cen), gdy ofert `pdf_only` będzie dużo.