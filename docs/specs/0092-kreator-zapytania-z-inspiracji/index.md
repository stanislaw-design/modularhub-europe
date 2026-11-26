# 0092. Kreator zapytania z inspiracji (koszyk, grupy zapytań)

**Date**: 2026-11-24
**Status**: In Progress

## Summary

Ściana inspiracji przestaje być luźnym katalogiem i staje się początkiem kreatora zapytania. Inwestor jednym kliknięciem dodaje modele do koszyka (stały pasek na dole pokazuje, ile ich wybrał). Potem w krótkim kreatorze raz podaje informacje ogólne, przy każdej inspiracji dodaje albo nadpisuje szczegóły i własne obrazy, a na końcu podaje kontakt. Każda inspiracja staje się osobnym zapytaniem ModularProjects (spec 0070) z własnymi ofertami, a wszystkie z jednego przejścia łączy grupa („inwestycja”), więc proces przetargu zostaje bez przebudowy. Budżet, klasy cenowe i szacunek idą w następnym specu.

## Requirements

Dokument nadrzędny: [docs/scope/kierunek-inwestycje.md](../../scope/kierunek-inwestycje.md) (etap 3). Ten spec realizuje Follow-up specu 0090 („pasek Twoje zapytanie” i „Dodaj do zapytania”). Decyzje produktowe Stanisława z 2026-11-23 i 2026-11-24 są zapisane w AC poniżej.

**User stories**:
- Jako inwestor bez gotowego projektu chcę zaznaczać modele, które mi się podobają, i widzieć, ile ich wybrałem, żeby potem jednym zapytaniem poprosić o oferty na wszystkie.
- Jako inwestor z jednym terenem chcę podać teren, terminy i kontakt raz, a przy każdym modelu tylko to, co się różni, żeby nie przechodzić procesu kilka razy (np. domy i sauna).
- Jako inwestor chcę porównać wygląd: zapytać o ten sam teren w wariancie dom A i dom B, każdy wyceniony osobno.
- Jako inwestor chcę dołączyć do konkretnej wizualizacji własne obrazy z dopiskiem („taka bryła, takie wnętrze”), żeby producent wiedział, czego chcę.
- Jako producent saun chcę dostać tylko zapytanie o sauny i wycenić je samodzielnie, bez zastanawiania się nad domami.
- Jako inwestor chcę widzieć w panelu całą inwestycję z pozycjami i móc dorzucić wspólny plik, anulować pozycję albo całość i dodać nową pozycję.
- Jako ModularHub chcę widzieć w adminie, które zapytania należą do jednej inwestycji, i dostać jeden mail o nowej inwestycji, a nie kilka.

**Acceptance criteria**:

Wejście i koszyk
- **AC-1**: „Szukam pomysłu” (hero i zamknięcie strony głównej) prowadzi do `/{locale}/project-request?door=idea`. Gdy koszyk jest pusty, kreator pokazuje jeden ekran „Co planujesz?” z kafelkami rodzin z `lib/product-family-groups.ts` (wybór kilku). „Pokaż inspiracje” zapisuje wybór w koszyku i otwiera `/results` na pierwszej wybranej rodzinie. Na ścianie widać zakładki tylko wybranych rodzin i link „pokaż wszystkie”. Gdy koszyk nie jest pusty, `?door=idea` otwiera od razu kreator.
- **AC-2**: Karta na ścianie (`ResultCard`) i strona produktu każdej rodziny (`/project/[slug]`, `/sauna/[slug]`, `/outdoor-kitchen/[slug]`, `/outdoor-tv/[slug]`) mają przycisk „Dodaj do zapytania”. Kliknięcie dodaje model do koszyka bez przejścia na inną stronę, a przycisk zmienia się na „W zapytaniu ✓”. Ponowne kliknięcie usuwa model. Ten model jest w koszyku najwyżej raz. Przycisk „Zapytaj w ModularProjects” (spec 0090 AC-8) znika. `/commercial-displays` dostaje ten sam przycisk dla swojego produktu.
- **AC-3**: Koszyk ma najwyżej 10 pozycji. Próba dodania jedenastej nie dodaje jej i pokazuje komunikat z linkiem do kreatora.
- **AC-4**: Koszyk i wpisane w kreatorze pola informacji ogólnych i pozycji żyją w pamięci przeglądarki (`localStorage`) przez 30 dni od ostatniej zmiany: przetrwają odświeżenie, zmianę strony i powrót następnego dnia. Dane kontaktowe (imię, e mail, telefon) nie są zapisywane w `localStorage`, tylko w `sessionStorage` (do zamknięcia karty). Po wysłaniu koszyk jest czyszczony. Gdy pamięć przeglądarki jest niedostępna (tryb prywatny, blokada), koszyk działa do zamknięcia karty, a strona nie pokazuje błędu.
- **AC-5**: Od pierwszej inspiracji na stronie publicznej (ściana, kategorie, strony produktu, strona główna, `/modularprojects`) widać stały pasek na dole: miniatury, „Twoje zapytanie: N inspiracji” i „Dalej” do kreatora. Paska nie ma w kreatorze, panelach i adminie. Na ścianie pasek łączy się z dzisiejszym przypiętym przyciskiem filtrów (`ResultsFilterBar`) w jeden pasek, nigdy dwa jeden nad drugim. Na stronie głównej pasek zastępuje pływający „Zgłoś projekt” (`FloatingRequestButton`). Przy pustym koszyku jest jak dziś.
- **AC-6**: Wejście na `/project-request?inspiration=<ścieżka>` z dozwoloną ścieżką (lista z `useInspirationHint`) dodaje ten model do koszyka (o ile się mieści) i otwiera kreator. Linijka „Inspiracja: …” nie trafia już do uwag. Ścieżka niedozwolona jest ignorowana bez błędu.

Kreator
- **AC-7**: Kreator na `/project-request` ma kroki: 1 „Informacje ogólne”, 2 „Pozycje”, 3 „Kontakt i wysyłka”. Na górze widać postęp, a „Wstecz” nie gubi wpisanych danych. Wybory robi się kafelkami i gotowymi wartościami tam, gdzie się da (liczba sztuk: 1, 5, 10, 20 albo własna; standard: trzy kafelki). Dzisiejszy wygląd i tokeny marki (`components/ui`, brand v5).
- **AC-8**: Informacje ogólne: kraj (wymagany, z podpowiedzią `useCountryHint`), miejsce, rodzaj inwestycji (`project_type`, wymagany), okna startu i dostawy, planowane użytkowanie, domyślny metraż od do i domyślny standard (oba opcjonalne), uwagi ogólne, pliki wspólne.
- **AC-9**: Pozycje: każda inspiracja to karta ze zdjęciem i nazwą modelu. Liczba sztuk jest wymagana na każdej pozycji. Metraż, standard i okna startu i dostawy dziedziczą z informacji ogólnych (widać wartość odziedziczoną) i można je nadpisać na pozycji. Kraj, miejsce, rodzaj inwestycji i użytkowanie są wspólne i na pozycji ich nie ma. Pozycja ma własne uwagi i własne pliki. „Jak poprzednia” kopiuje nadpisania z poprzedniej karty. „Powiel” tworzy kolejną pozycję z tym samym modelem (liczy się do limitu 10). Pozycję można usunąć.
- **AC-10**: Każdy plik pozycji i plik wspólny ma opcjonalną etykietę (wnętrze, elewacja, układ, materiały, teren, inne) i opcjonalny dopisek do 200 znaków. Limity: 10 plików na pozycję i 10 plików wspólnych, rozmiar i typy jak dziś (spec 0063, 0085).
- **AC-11**: „Mam projekt” (`/project-request` bez koszyka i bez `door=idea`) otwiera kreator z jedną pozycją „Własny projekt”: zamiast modelu inwestor wybiera kafelkiem rodzinę (dom, sauna, kuchnia…), dołącza pliki i opis. W kroku pozycji zawsze są przyciski „Dodaj inspirację” (powrót na ścianę z zachowanym kreatorem) i „Dodaj własny projekt”, więc własne projekty i inspiracje łączą się w jednym przejściu.
- **AC-12**: Gdy model z koszyka nie jest już opublikowany, karta pozycji pokazuje dopisek „Ten model nie jest już w katalogu. Wyślemy go jako inspirację.” Pozycja idzie dalej z zapisaną nazwą i zdjęciem, dopasowanie działa po rodzinie.
- **AC-13**: Kontakt (imię, e mail, telefon, zgody jak dziś) jest ostatnim krokiem. Zalogowany inwestor ma dane wpisane z konta, jak dziś. Wysyłka tworzy grupę i wszystkie zapytania naraz albo nic (jedno atomowe wywołanie `db.batch`).

Grupa i zapytania
- **AC-14**: Wysłanie kreatora z N pozycjami (1 do 10) tworzy jeden wiersz `project_request_group` i N wierszy `project_request` atomowo (wszystko albo nic). Każde zapytanie dostaje kopię informacji ogólnych z nadpisaniami swojej pozycji w dzisiejszych kolumnach, `group_id`, `position_index`, `families` z rodziny modelu (albo wybranej przy własnym projekcie) i swój termin 14 dni liczony od tej samej chwili. Dopasowanie producentów, termin, oferty, podsumowanie, wybór, przypomnienia i zamykanie działają dla każdego zapytania osobno, tak jak w 0070.
- **AC-15**: Zapytanie z inspiracji ma `inspiration_product_id` oraz zapisane przy wysyłce `inspiration_name` i `inspiration_image_url` (okładka produktu). Nazwę i zdjęcie serwer czyta z bazy po `inspiration_product_id`, nie z przeglądarki. Gdy produktu nie ma już w bazie, zapisuje nazwę z przeglądarki (do 120 znaków) i bez zdjęcia. Zapisany adres zdjęcia może później przestać działać (produkt i jego pliki usunięte z R2); wtedy każdy widok pokazuje zastępczą grafikę zamiast pękniętego obrazka.
- **AC-16**: Limit nierozstrzygniętych zapytań na jeden e mail (0070 AC-38, wyzwalacz `enforce_bulk_request_email_limit`) wynosi 15 aktywnych zapytań (status `open`, `quoted`, `published`), liczonych per zapytanie, łącznie z `bulk_product_inquiry`.
- **AC-17**: Gdy wysłanie przekroczyłoby limit (albo zawiedzie z innego powodu), nie powstaje ani grupa, ani żadne zapytanie. Kreator zostaje wypełniony i pokazuje: „Możesz teraz wysłać jeszcze K pozycji. Usuń nadmiarowe albo zamknij starsze zapytania w panelu.” (K = 15 minus aktywne, nie mniej niż 0), z linkiem do panelu.
- **AC-18**: Plik wspólny ma link do grupy (`project_request_group_id`) i jest widoczny w każdym zapytaniu z grupy: u producenta jako „Pliki wspólne inwestycji”, u inwestora i w adminie. Ukrycie albo usunięcie pliku wspólnego działa raz dla całej grupy. Dodać plik wspólny można, dopóki co najmniej jedno zapytanie z grupy przyjmuje pliki według reguł 0070. Każda zmiana pliku wspólnego (wgranie, ukrycie, przywrócenie, usunięcie) ustawia `attachments_changed_at` we wszystkich zapytaniach grupy, więc producent widzi „zmienione pliki” jak dziś (0070 AC-33). Trwałe usunięcie plików wspólnych z R2 następuje według reguł 0070 dopiero wtedy, gdy zamknięte jest ostatnie zapytanie grupy.

Maile
- **AC-19**: Inwestor dostaje jeden mail potwierdzenia na grupę (lista pozycji: miniatura, nazwa, liczba sztuk; jeden link do panelu) w języku strony. Maile późniejsze (podsumowanie ofert, połączenie) przychodzą per zapytanie jak dziś.
- **AC-20**: Zespół ModularHub dostaje jeden mail na grupę, z listą pozycji i liczbą dopasowanych producentów przy każdej.
- **AC-21**: Producent dopasowany do kilku pozycji jednej grupy dostaje jeden mail z listą swoich zapytań (zdjęcie modelu, nazwa, liczba sztuk, link). Producent nie dostaje informacji o pozycjach, do których nie jest dopasowany.

Producent i admin
- **AC-22**: Producent w zapytaniu widzi zdjęcie i nazwę inspiracji z linkiem do strony produktu (gdy jest opublikowana), uwagi ogólne, uwagi pozycji, pliki pozycji i pliki wspólne z etykietą i dopiskiem. Nie widzi, że zapytanie należy do grupy, ani innych pozycji. Formularz oferty bez zmian.
- **AC-23**: Lista dużych zamówień w adminie (`/internal/large-orders`) pokazuje przy zapytaniu z grupy znacznik „Inwestycja: N pozycji”, a szczegół zapytania ma linki do pozostałych pozycji grupy. Zapytania „w imieniu klienta” (admin) dalej powstają bez grupy.

Panel inwestora
- **AC-24**: `/panel/quotes` pokazuje grupę jako jedną kartę „Inwestycja” (kraj, miejsce, data) z wierszami pozycji: zdjęcie, nazwa, liczba sztuk, stan zapytania jak dziś. Wiersz prowadzi do dzisiejszego widoku zapytania. Zapytania bez grupy wyglądają jak dziś.
- **AC-25**: Na karcie inwestycji inwestor może: anulować pojedynczą pozycję (dzisiejsze `cancelRequest`), anulować całą inwestycję (po potwierdzeniu zamyka każde aktywne zapytanie grupy tą samą ścieżką co pojedyncze anulowanie, czyli `closeLargeOrder` ze swoimi warunkami i zdarzeniami; zapytania już zamknięte albo rozstrzygnięte są pomijane, a ekran mówi „zamknięto X, pominięto Y”; zespół dostaje jeden zbiorczy mail zamiast X), dodać plik wspólny (AC-18) oraz dodać nową pozycję.
- **AC-26**: „Dodaj pozycję” przenosi na ścianę z koszykiem przypisanym do tej inwestycji. Kreator pomija wtedy informacje ogólne i kontakt (pokazuje je tylko do wglądu) i tworzy nowe zapytanie w istniejącej grupie z kopią jej danych i własnym terminem 14 dni. Grupa ma najwyżej 10 pozycji łącznie (z zamkniętymi). Limit z AC-16 obowiązuje.

Pomiar i regresja
- **AC-27**: Zdarzenia PostHog w przeglądarce, tylko po zgodzie (ten sam mechanizm co `request_cta_clicked`): `inspiration_added` i `inspiration_removed` z `family` i `source` (`card`, `product`, `link`), `request_wizard_step` z `step` (`plan`, `general`, `positions`, `contact`). Po stronie serwera `project_request_group_submitted` z `positionCount`, `families`, `countryCode`, `hasOwnProject`. `project_request_submitted` dalej wychodzi per zapytanie. Bez danych osobowych.
- **AC-28**: Stare zapytania (bez grupy), proces 0070 u producenta (ogłoszenie, oferta, wybór), zapytania admina „w imieniu klienta” i projekty własne (0077) działają jak przed zmianą. `npm run build`, `npm run test` i `npm run check:translations` przechodzą po każdym kawałku, wszystkie nowe teksty są w pl, en, de, nl.

## Decision

**Chosen option**: Option 1: grupa jako cienka warstwa nad niezmienionymi zapytaniami 0070, koszyk w pamięci przeglądarki, kopia danych ogólnych w każdym zapytaniu.

Jedno przejście kreatora tworzy wiersz grupy i N zwykłych zapytań `project_request`, każde z pełną kopią danych, a grupa służy tylko do pokazania całości (panel, admin, maile) i do wspólnych plików.

**Implementation skills**: `nextjs-app-router-patterns` (`wshobson/agents`, `.agents/skills/nextjs-app-router-patterns/`) · `drizzle` (`bobmatnyc/claude-mpm-skills`, `.agents/skills/drizzle/`) · `zod` (`pproenca/dot-skills`, `.agents/skills/zod/`) · `posthog-instrumentation` (`posthog/posthog-for-claude`, `.agents/skills/posthog-instrumentation/`) · `aws-sdk-js-v3-usage` (`aws/agent-toolkit-for-aws`, `.agents/skills/aws-sdk-js-v3-usage/`) · `vitest` (`antfu/skills`, `.agents/skills/vitest/`) · `playwright-cli` (`microsoft/playwright-cli`, `.agents/skills/playwright-cli/`)

## Rationale

Reasoning and options: see [rationale.md](rationale.md).

## Feature design

**Przebieg**:

```
Strona główna
  ├─ „Mam projekt”     → /project-request            (kreator z pozycją „Własny projekt”)
  └─ „Szukam pomysłu”  → /project-request?door=idea  → „Co planujesz?” → /results (zakładki wybranych rodzin)

Ściana / strona produktu: „Dodaj do zapytania” → koszyk (localStorage) → pasek „Twoje zapytanie: N” → „Dalej”

/project-request (kreator):  1 Informacje ogólne → 2 Pozycje → 3 Kontakt i wysyłka
                                                          │
                          submitProjectRequestGroup: 1 grupa + N × project_request (jeden db.batch, wszystko albo nic)
                                                          │
                     każde zapytanie: dopasowanie, termin 14 dni, oferty, podsumowanie, wybór (0070 bez zmian)
```

**Data model sketch** (zatwierdzony 2026-11-24):

Nowa tabela `project_request_group`:

| Pole | Typ | Wymagane | Uwagi |
|---|---|---|---|
| `id` | uuid, klucz | tak | nadawany w kodzie przed zapisem (patrz wysyłka) |
| `contact_name` | text | tak | |
| `contact_email` | text, znormalizowany | tak | indeks |
| `contact_phone` | text | nie | |
| `contact_locale` | text (`pl`, `en`, `de`, `nl`) | tak | |
| `country_code` | text → `country.code` | tak | |
| `location_detail` | text | nie | |
| `project_type` | `project_type` | tak | |
| `start_window_from/to`, `delivery_window_from/to` | date | nie | te same warunki kolejności co w `project_request` |
| `intended_use`, `intended_use_months` | jak w `project_request` | nie | ten sam warunek |
| `floor_area_m2_min/max` | real | nie | domyślne dla pozycji |
| `completion_standard` | `completion_standard` | nie | domyślny dla pozycji |
| `extras_note` | text | nie | uwagi ogólne |
| `created_at`, `updated_at` | timestamptz | tak | |

Grupa nie ma własnego stanu ani właściciela: stan wynika ze stanów jej zapytań, a właścicielem jest klient przypisany do jej zapytań (`project_request.client_id`, uzupełniany przy logowaniu jak dziś przez `linkRequestsToClientOnLogin`). Dzięki temu nie ma drugiego źródła prawdy ani drugiego uzupełniania przy logowaniu. Grupa dostaje ten sam wyzwalacz audytu co `project_request`, jeśli ta tabela go ma.

`project_request`, nowe kolumny (wszystkie puste dla istniejących wierszy, bez wypełniania wstecz):

| Pole | Typ | Uwagi |
|---|---|---|
| `group_id` | uuid → `project_request_group.id` | indeks |
| `position_index` | smallint 1 do 10 | nadawany przez wyzwalacz w bazie (patrz niżej), nigdy przez kod; unikalny indeks `(group_id, position_index)` gdzie `group_id` nie jest puste; warunek: oba puste albo oba ustawione |
| `inspiration_product_id` | uuid → `product.id`, `ON DELETE SET NULL` | puste przy własnym projekcie |
| `inspiration_name` | text | kopia przy wysyłce |
| `inspiration_image_url` | text | kopia okładki przy wysyłce |
| `position_note` | text | uwagi pozycji, osobno od ogólnych `extras_note` |

`inquiry_attachment`, zmiany:

| Pole | Typ | Uwagi |
|---|---|---|
| `project_request_group_id` | uuid → `project_request_group.id` | warunek `inquiry_attachment_exactly_one_link` obejmuje trzy linki; nowy indeks częściowy jak dla dwóch pozostałych |
| `label` | nowy enum `attachment_label`: `interior`, `facade`, `layout`, `materials`, `site`, `other` | nie wymagane |
| `caption` | text, do 200 znaków (warunek) | nie wymagane |

Wyzwalacze (pisane ręcznie, wzór `drizzle/0056` i `drizzle/0059`):
- `enforce_bulk_request_email_limit`: próg `>= 3` zmienia się na `>= 15`. Blokada doradcza i statusy bez zmian.
- Nowy wyzwalacz `BEFORE INSERT` na `project_request` dla wierszy z `group_id`: bierze `pg_advisory_xact_lock` na `group_id`, liczy wszystkie zapytania grupy (z zamkniętymi), rzuca `project_request_group_full` (P0001) przy 10, inaczej ustawia `position_index` na największy plus 1. Kolejność w jednym `db.batch` jest kolejnością pozycji. To usuwa wyścig dwóch równoczesnych „dodaj pozycję”, bo `neon-http` nie daje transakcji z blokadą po stronie kodu.
- Wyzwalacz plików z 0059: dziś liczy pliki przez `COALESCE(project_request_id, bulk_product_inquiry_id)` i zna tylko dwa rodzaje rodzica, więc plik grupy liczyłby się jako 0 i omijał limity. Dostaje osobną gałąź dla `project_request_group_id`: blokada doradcza na id grupy, licznik 10 plików i limit bajtów liczone tylko z plików grupy, „otwartość” jako jedno `EXISTS` po zapytaniach grupy spełniających dzisiejszy warunek przyjmowania plików (nie dotyczy `staff`). Gałęzie dla dwóch dzisiejszych rodziców bez zmian.
- Zmiana pliku wspólnego ustawia `attachments_changed_at` we wszystkich zapytaniach grupy w tym samym zapisie (AC-18).

**Koszyk w przeglądarce** (klucz `mh.requestCart.v1` w `localStorage`, jeden moduł `lib/request-cart.ts` z bezpiecznym odczytem i zapisem w `try/catch`):

```ts
type RequestCart = {
  version: 1;
  updatedAt: string;                 // ISO; po 30 dniach koszyk jest pusty
  plannedFamilies: FamilyFilterValue[];
  targetGroupId?: string;            // AC-26: dodawanie pozycji do istniejącej inwestycji
  items: Array<{ key: string; productId?: string; path?: string; family: string; name: string; imageUrl?: string }>;
  draft: { general: GeneralDraft; positions: PositionDraft[] };   // kontakt osobno, w sessionStorage
};
```

Stan współdzielony między komponentami przez jeden hook `useRequestCart` (React `useSyncExternalStore` nad `localStorage`). Cztery zasady, bez których strony statyczne się psują:
1. `getServerSnapshot` zwraca stały pusty koszyk, więc HTML z serwera i pierwszy render w przeglądarce są zgodne (bez błędu hydracji).
2. `getSnapshot` zwraca zapamiętany obiekt, parsowany ponownie tylko po zmianie surowego tekstu; parsowanie przy każdym wywołaniu daje nieskończoną pętlę renderów.
3. Zdarzenie `storage` działa tylko między kartami, więc każdy zapis w tej samej karcie wysyła własne zdarzenie (`mh:request-cart`), na które hook też nasłuchuje.
4. Przycisk „Dodaj do zapytania” i pasek do chwili zamontowania renderują się w stanie neutralnym (przycisk bez znacznika, pasek ukryty), żeby „W zapytaniu ✓” nie mignęło w złym stanie.
Dane kontaktowe kreatora żyją osobno w `sessionStorage` (AC-4). Pliki nie trafiają do koszyka: przed wysłaniem są tylko w pamięci strony kreatora (obiekty `File`), a wgrywane po utworzeniu zapytań, tak jak dziś (0085). Po odświeżeniu kreatora karta pozycji pokazuje „dodaj pliki ponownie” przy pozycjach, które je miały.

**API surface** (akcje serwera w `lib/project-request-actions.ts` i nowym `lib/project-request-group-actions.ts`):

| Akcja | Wejście | Wynik | Uprawnienia | Błędy |
|---|---|---|---|---|
| `submitProjectRequestGroup` | `general` (pola AC-8), `positions[1..10]` (`inspirationProductId` albo `ownProjectFamily`, `fallbackName`, `unitCount`, nadpisania, `note`), `contact`, `locale` | `groupId`, `requests[{ id, positionIndex }]`, `groupUploadToken`, `uploadTokens[positionIndex]` | publiczna (gość albo zalogowany), jak `submitProjectRequest` | `validation`, `email_limit` z `remaining`, `generic` |
| `addPositionToGroup` | `groupId`, jedna pozycja | `requestId`, `uploadToken` | sesja klienta, który jest `client_id` co najmniej jednego zapytania grupy; nowe zapytanie dostaje ten `client_id` | `not_found`, `group_full` (z wyzwalacza), `email_limit`, `validation` |
| `cancelGroup` | `groupId` | `closed`, `skipped` | jak wyżej | `not_found` |
| `hideGroupAttachment`, `restoreGroupAttachment` (admin) | id pliku wspólnego | jak dzisiejsze ukrywanie plików 0070 | sesja admina | jak dziś |
| wgrywanie pliku wspólnego | jak dzisiejszy przepływ 0085, nowy rodzaj tokenu `group` (`InquiryKind`, `createUploadToken`, `verifyUploadToken`); sprawdzenie gościa rozwiązuje grupę, nie zapytanie | jak dziś | token grupy albo sesja właściciela | jak dziś plus `inquiry_attachment_closed` dla grupy |
| `submitProjectRequest` | bez zmian | | | stary formularz znika z interfejsu w kawałku 2; akcja zostaje dla zgodności do kroku porządkowego |
| `/project-request?inspiration=` | ścieżka produktu | dodaje do koszyka (AC-6) | | ścieżka niedozwolona: ignorowana |
| `/project-request?door=idea` | | ekran „Co planujesz?” przy pustym koszyku (AC-1) | | |

Maile (w `lib/notifications/`): nowe `notifyClientOfGroupReceived`, `notifyTeamOfNewGroup`, `notifyProducersOfNewGroup` (jeden mail na producenta z listą jego zapytań z grupy). `submitProjectRequestGroup` woła je zamiast trzech maili per zapytanie, dopiero po udanym zapisie, każdy w osobnym `try/catch` z `captureError`: błąd maila nigdy nie cofa zapytań ani nie zmienia wyniku dla inwestora. `addPositionToGroup` woła dzisiejsze maile pojedynczego zapytania. Klucze tekstów trzech nowych maili w pl, en, de, nl.

**Rozstrzygnięcia szczegółów (RECOMMEND)**:
- Koszyk w `localStorage`, nie w adresie. Reguła z `AGENTS.md` o stanie w adresie dotyczy filtrów i wyborów, które mają dać się udostępnić linkiem. Koszyk to prywatny szkic inwestora, który musi przeżyć każdą nawigację i odświeżenie, więc adres się do tego nie nadaje (każdy link w menu musiałby go nieść). Drugi wybór: szkic w bazie, odrzucony przez Stanisława (nowa tabela, sprzątanie, dane osób, które nic nie wysłały). Dodać tę regułę do `AGENTS.md` przez `/sync`.
- „Co planujesz?” jako pierwszy ekran kreatora na `/project-request?door=idea`, a nie osobna trasa. Całe prowadzenie inwestora żyje w jednym miejscu, `/results` zostaje stroną SEO bez warunkowego ekranu. Drugi wybór: panel na górze `/results`.
- Ograniczenie zakładek ściany do wybranych rodzin robione w przeglądarce (strona `/results` zostaje bez zmian po stronie serwera). Link „pokaż wszystkie” czyści `plannedFamilies`.
- Kopia danych ogólnych w każdym zapytaniu (zatwierdzone) oznacza, że zmiana danych ogólnych po wysłaniu nie istnieje w tym specu. Inwestor zmienia je jak dziś: przez kontakt z ModularHub.
- Nazwa i zdjęcie inspiracji czytane na serwerze po `inspiration_product_id` (zaufane źródło), nazwa z przeglądarki tylko awaryjnie i bez zdjęcia (AC-15). Adres zdjęcia to ten sam adres okładki, którego używa `ResultCard`, więc działa bez zmian w `next.config.ts`.
- Pola wspólne przy nadpisaniach: okna startu i dostawy pozycji zastępują wspólne w całości (oba końce naraz), nie częściowo, żeby nie powstało okno z końcem przed początkiem.
- Wysyłka atomowa przez `db.batch`, nie `db.transaction`: klient bazy to `drizzle-orm/neon-http`, który transakcji interaktywnych nie ma, a repo już tak robi (`lib/cases/create.ts`). Id grupy i id zapytań nadawane w kodzie (`crypto.randomUUID()`), potem jeden `db.batch` z wstawieniem grupy i N zapytań w kolejności pozycji. Neon wykonuje batch jako jedną transakcję, więc błąd wyzwalacza limitu w dowolnym wierszu cofa całość (AC-17). Błąd rozpoznajemy dzisiejszym `isBulkRequestEmailLimitError` na błędzie batcha; `remaining` liczone osobnym zapytaniem po błędzie, tylko do komunikatu. Drugi wybór: przejście na sterownik WebSocket z transakcjami, zbędne przy tym kształcie zapisu.
- Tokeny wgrywania: jeden dla grupy i po jednym na zapytanie, ten sam mechanizm `createUploadToken` z nowym rodzajem `group`. Kreator po wysłaniu wgrywa pliki wspólne, potem pliki pozycji, i pokazuje postęp. Do 110 plików wgrywanych kolejno może trwać długo, więc token jest sprawdzany przy wydaniu adresu wgrania każdego pliku, a gdy `UPLOAD_TOKEN_TTL_MS` jest krótszy niż 60 minut, token grupy i tokeny pozycji z tej wysyłki dostają 60 minut. Błąd wgrania jednego pliku nie cofa zapytań (jak dziś), ekran potwierdzenia mówi, które pliki nie weszły, i odsyła do panelu.
- Mail producenta zbiorczy (AC-21): `notifyProducersOfNewGroup` liczy dopasowanie per zapytanie tą samą funkcją co dziś i grupuje wynik po producencie.
- Pasek koszyka jako jeden komponent `RequestCartBar` w layoutcie części publicznej `(customer)`, który ukrywa się na `/project-request`, w panelu i adminie. Połączenie z filtrami przez kontekst `BottomBarSlot` dostarczany w tym samym layoutcie: `ResultsFilterBar` (komponent strony) nie rysuje już własnego przypiętego przycisku, tylko rejestruje go w slocie (`useBottomBarSlot(node)`, wyrejestrowanie przy odmontowaniu), a `RequestCartBar` rysuje jeden pasek: przycisk filtrów po lewej, koszyk po prawej. Przy pustym koszyku i zarejestrowanym przycisku pasek pokazuje sam przycisk filtrów, wyglądający jak dziś. Test sprawdza, że na `/results` z niepustym koszykiem na dole jest dokładnie jeden przypięty element.
- Animacja dodania (miniatura „wlatuje” do paska) tylko przy `prefers-reduced-motion: no-preference`, inaczej sama zmiana licznika. Licznik paska ogłaszany przez `aria-live="polite"`.
- `/project-request` zostaje indeksowane z dzisiejszymi metadanymi; canonical zawsze wskazuje `/project-request` bez parametrów (więc `?door=idea` i `?inspiration=` nie tworzą nowych adresów w indeksie), a mapa strony bez zmian.
- Zegar i zgoda wstrzykiwane: `lib/request-cart.ts` przyjmuje `now` (domyślnie `Date.now`), żeby wygasanie po 30 dniach dało się przetestować; zdarzenia przeglądarki idą przez dzisiejszą bramkę zgody z `analytics-client.ts`, którą testy już podmieniają.

**Key invariants**:
- Jedna pozycja kreatora = jedno zapytanie `project_request`. Nigdy kilka pozycji w jednym zapytaniu.
- Każde zapytanie z grupy jest pełne bez grupy: wszystkie dane potrzebne 0070 są w jego kolumnach.
- Grupa ma od 1 do 10 zapytań. `position_index` jest unikalny w grupie.
- Producent widzi tylko swoje zapytanie i pliki wspólne, nigdy listy pozycji grupy.
- Na stronie publicznej dalej nie ma kwot z danych producenta (0090 AC-22).
- Kraj dalej tylko wypełnia formularz (0082).

**Security model**:
- Wysyłka grupy jest publiczna jak dziś. Walidacja Zod na serwerze dla całej grupy (liczba pozycji, liczby sztuk, daty, długości tekstów, etykiety plików), limit na e mail w bazie.
- `addPositionToGroup`, `cancelGroup` i wgrywanie pliku wspólnego z panelu wymagają sesji klienta, który jest `client_id` co najmniej jednego zapytania grupy (właściciel liczony z zapytań, grupa nie ma własnego `client_id`). Gość korzysta z linku logowania z maila potwierdzenia, jak dziś (0070).
- Producent dostaje pliki wspólne tylko w kontekście zapytania, do którego jest dopasowany. Zapytanie o pliki grupy zawsze przechodzi przez zapytanie producenta, nigdy bezpośrednio po `group_id`.
- Dane osobowe: kontakt w grupie i w każdym zapytaniu (kopia), te same zasady przechowywania co dziś. Zdarzenia AC-27 bez danych osobowych. Koszyk w przeglądarce trzyma wpisane dane kontaktowe tylko na urządzeniu inwestora i jest czyszczony po wysłaniu.

**Configuration required**: brak nowych zmiennych.

**Critical test scenarios**:
- Happy path: strona główna, „Szukam pomysłu”, wybór domów i saun, dodanie dwóch domów i sauny, pasek pokazuje 3, kreator, wysyłka; w bazie 1 grupa i 3 zapytania z właściwymi rodzinami i kopią danych; inwestor dostaje jeden mail, verifies **AC-1**, **AC-2**, **AC-5**, **AC-14**, **AC-19**
- Nadpisania: dane ogólne 50 do 80 m², standard deweloperski; pozycja 2 nadpisuje standard i okno dostawy; zapytanie 2 ma nadpisane wartości, zapytanie 1 ogólne, verifies **AC-9**, **AC-14**
- Limit: e mail z 12 aktywnymi zapytaniami wysyła 5 pozycji; brak nowej grupy i zapytań, komunikat „jeszcze 3”, kreator wypełniony; z 10 aktywnymi 5 pozycji przechodzi, verifies **AC-16**, **AC-17**
- Koszyk: dodanie, odświeżenie, powrót (koszyk jest); 11. dodanie odrzucone; po 31 dniach (wstrzyknięty zegar) pusty; `localStorage` rzuca wyjątek, strona działa; kontakt nie trafia do `localStorage`; strona statyczna z niepustym koszykiem renderuje się bez ostrzeżenia hydracji, verifies **AC-3**, **AC-4**
- Wyścig: dwa równoczesne `addPositionToGroup` przy 9 pozycjach; jedno przechodzi z `position_index` 10, drugie dostaje `group_full`, verifies **AC-26**
- Pliki grupy w wyzwalaczu: 10 plików wspólnych przechodzi, jedenasty odrzucony; pliki zwykłego zapytania i `bulk_product_inquiry` liczą się jak dziś, verifies **AC-10**, **AC-18**, **AC-28**
- Błąd maila: wysyłka maila rzuca wyjątek, zapytania zostają, inwestor widzi sukces, verifies **AC-14**, **AC-19**
- Stary link: `/pl/project-request?inspiration=/pl/sauna/x` dodaje saunę do koszyka; `?inspiration=https://obca.strona` nic nie dodaje, verifies **AC-6**
- Zdjęty model: produkt z koszyka odpublikowany; pozycja z dopiskiem, zapytanie z zapisaną nazwą i zdjęciem; produkt usunięty: nazwa z przeglądarki, bez zdjęcia, verifies **AC-12**, **AC-15**
- Producent: producent domów dopasowany do pozycji 1 i 2 dostaje jeden mail z dwiema pozycjami; producent saun jeden mail z jedną; w zapytaniu producent saun widzi pliki wspólne, a nie widzi domów, verifies **AC-18**, **AC-21**, **AC-22**
- Pliki: plik wspólny z etykietą „teren” widoczny w trzech zapytaniach; ukrycie przez admina znika ze wszystkich; jedenasty plik wspólny odrzucony, verifies **AC-10**, **AC-18**
- Panel: karta inwestycji z trzema pozycjami; anulowanie całości zamyka trzy zapytania; dodanie pozycji tworzy czwarte zapytanie w tej grupie z własnym terminem; obcy klient dostaje `not_found`, verifies **AC-24**, **AC-25**, **AC-26**
- Własny projekt: „Mam projekt”, pozycja „Własny projekt” z rodziną sauna i plikami, plus inspiracja domu; dwa zapytania z właściwymi rodzinami, verifies **AC-11**
- Admin: znacznik „Inwestycja: 3 pozycje” i linki; zapytanie „w imieniu klienta” bez grupy, verifies **AC-23**
- Analityka: bez zgody brak zdarzeń; ze zgodą `inspiration_added` z `source: card`, verifies **AC-27**
- Regresja: istniejące zapytanie bez grupy w panelu inwestora i producenta, oferta i wybór jak dziś, verifies **AC-28**

## Build plan

Projektowe podejście z `AGENTS.md` to Facade (etap prototypu), ale ten spec zmienia działający proces na produkcji, więc plan idzie wzorem specu 0090: kawałki, z których każdy jest osobnym, sprawdzonym wdrożeniem, a pierwszy przeprowadza cienką nitkę przez wszystkie warstwy (baza, akcja, maile), zanim powstanie interfejs. Na końcu każdego kawałka: build, testy, `check:translations`.

**Kawałek 1: baza i serwer grupy** (niewidoczny dla inwestora)
1. Migracja: tabela `project_request_group` (z wyzwalaczem audytu, jeśli `project_request` go ma), nowe kolumny `project_request` i `inquiry_attachment`, enum `attachment_label`, warunki i indeksy; ręczna część: próg limitu 15 w `enforce_bulk_request_email_limit`, wyzwalacz `position_index` z blokadą i `project_request_group_full`, osobna gałąź rodzica grupy w wyzwalaczu plików z 0059 (z testami trzech rodzajów rodzica). Sprawdzona na gałęzi Neon dev przed produkcją, satisfies **AC-14**, **AC-15**, **AC-16**, **AC-18**, **AC-26**
2. `submitProjectRequestGroup` (schemat Zod, id nadawane w kodzie, jeden `db.batch`, kopia z nadpisaniami, odczyt inspiracji z bazy, błąd limitu z `remaining`), testy, satisfies **AC-13**, **AC-14**, **AC-15**, **AC-17**
3. Rodzaj tokenu `group` w `InquiryKind`, `createUploadToken` i `verifyUploadToken`, sprawdzenie gościa po grupie w akcji wgrywania, czas ważności 60 minut dla tokenów z wysyłki grupy, testy, satisfies **AC-10**, **AC-18**
4. Maile grupowe (`notifyClientOfGroupReceived`, `notifyTeamOfNewGroup`, `notifyProducersOfNewGroup`) w czterech językach, wywoływane po zapisie bez wpływu na wynik, z testami grupowania po producencie, satisfies **AC-19**, **AC-20**, **AC-21**
5. Zdarzenie serwerowe `project_request_group_submitted`, satisfies **AC-27**

**Kawałek 2: koszyk i kreator** (jedno wdrożenie, bo pasek bez kreatora prowadziłby donikąd)
6. `lib/request-cart.ts` i `useRequestCart` (zapis, wygasanie po 30 dniach z wstrzykniętym zegarem, limit 10, odporność na brak `localStorage`, kontakt w `sessionStorage`, cztery zasady hydracji), testy, satisfies **AC-3**, **AC-4**
7. Przycisk „Dodaj do zapytania” na `ResultCard`, stronach produktu wszystkich rodzin i `/commercial-displays` w miejsce „Zapytaj w ModularProjects”; kontekst `BottomBarSlot` i `RequestCartBar` w layoutcie `(customer)`, `ResultsFilterBar` rejestruje przycisk filtrów w slocie; pasek w miejsce `FloatingRequestButton` przy niepustym koszyku; grafika zastępcza dla pękniętego zdjęcia inspiracji, satisfies **AC-2**, **AC-5**, **AC-15**
8. Kreator na `/project-request` w miejsce `ProjectRequestFlow`: ekran „Co planujesz?” (`door=idea`), krok informacji ogólnych, karty pozycji (dziedziczenie, nadpisania, „jak poprzednia”, „powiel”, usuwanie, własny projekt, dopisek o zdjętym modelu), pliki z etykietą i dopiskiem, kontakt, wysyłka, wgrywanie plików po wysłaniu, ekran potwierdzenia; `?inspiration=` dodaje do koszyka; zakładki ściany ograniczone do wybranych rodzin; drzwi na stronie głównej prowadzą do nowych adresów, satisfies **AC-1**, **AC-6**, **AC-7**, **AC-8**, **AC-9**, **AC-10**, **AC-11**, **AC-12**, **AC-13**, **AC-17**
9. Zdarzenia przeglądarki `inspiration_added`, `inspiration_removed`, `request_wizard_step`, satisfies **AC-27**
10. E2E: pełny przebieg z dwiema rodzinami, limit, stary link `?inspiration=`; dzisiejsze e2e formularza `/project-request` przepisane na kreator, satisfies **AC-1**, **AC-14**, **AC-17**, **AC-28**

**Kawałek 3: producent i admin**
11. Widok zapytania u producenta: zdjęcie i nazwa inspiracji z linkiem, uwagi pozycji, pliki wspólne z etykietą i dopiskiem, bez informacji o grupie; zmiana pliku wspólnego ustawia `attachments_changed_at` we wszystkich zapytaniach grupy; trwałe usuwanie plików wspólnych po zamknięciu ostatniego zapytania grupy, satisfies **AC-18**, **AC-22**
12. Admin: znacznik „Inwestycja: N pozycji” na liście dużych zamówień, linki do pozycji grupy w szczególe, pliki wspólne i akcje `hideGroupAttachment`, `restoreGroupAttachment`, satisfies **AC-18**, **AC-23**

**Kawałek 4: panel inwestora**
13. `/panel/quotes`: karta inwestycji z pozycjami (właściciel liczony z `client_id` zapytań), zapytania bez grupy jak dziś, satisfies **AC-24**
14. `cancelGroup` (pętla po `closeLargeOrder`, wynik `closed` i `skipped`, jeden zbiorczy mail do zespołu), dodawanie pliku wspólnego z panelu, `addPositionToGroup` z koszykiem przypisanym do grupy (`targetGroupId`) i kreatorem bez kroku ogólnego i kontaktu, satisfies **AC-25**, **AC-26**
15. Regresja: e2e procesu 0070 u producenta i admina na zapytaniu z grupy i bez grupy, projekty własne 0077, satisfies **AC-28**

## Migration plan

**Strategy**: strangler (nowe kolumny i tabela obok istniejących, stare zapytania bez grupy działają jak dziś).
**Phases**:
1. Kawałek 1: migracja tylko dodaje (tabela, kolumny dopuszczające puste, enum, trzeci link pliku) i podnosi limit. Stary formularz dalej działa, nikt jeszcze nie tworzy grup.
2. Kawałek 2: interfejs zaczyna tworzyć grupy; stary `ProjectRequestFlow` znika z ekranu, `submitProjectRequest` zostaje w kodzie.
3. Kawałki 3 i 4: odczyt grup u producenta, w adminie i w panelu.
**Rollback**: revert commita kawałka albo cofnięcie wdrożenia na Vercel. Migracja z kawałka 1 jest wyłącznie dodająca, więc stary kod działa z nią dalej. Cofnięcie kawałka 2 przywraca stary formularz; grupy już utworzone zostają i są pełnymi zapytaniami 0070, więc producenci i admin dalej je obsługują.
**Risks**: wyzwalacz plików z 0059 jest ręcznie pisany i łatwo w nim złamać obecne zachowanie dla zwykłych zapytań (testy na wszystkich trzech rodzajach rodzica przed produkcją); `db.batch` z wyzwalaczem rzucającym błąd musi cofać cały batch (sprawdzić testem na gałęzi Neon, zanim kreator trafi na produkcję); podniesienie limitu do 15 zwiększa ryzyko spamu z jednego adresu (zostaje limit w bazie i ręczne publikowanie przez admina); migracja na prod przed wdrożeniem kawałka 1, jak przy 0090.

## Consequences

**Positive**:
- Inwestor wybiera kilka inspiracji i wysyła je jednym przejściem; informacje ogólne wpisuje raz.
- Proces przetargu 0070 (dopasowanie, oferty, podsumowanie, wybór, przypomnienia) zostaje bez przebudowy, bo każda pozycja to zwykłe zapytanie.
- Producent wycenia tylko swoją część, bez wpływu pozostałych pozycji.
- Jeden mail do inwestora, zespołu i producenta na inwestycję zamiast lawiny maili.

**Negative / tradeoffs**:
- Dane ogólne są skopiowane w N zapytaniach; zmiana po wysłaniu nie ma jednego miejsca (dziś i tak jej nie ma w interfejsie).
- Koszyk nie przechodzi między urządzeniami ani przeglądarkami; pliki trzeba dodać ponownie po odświeżeniu kreatora, a dane kontaktowe po zamknięciu karty.
- Trzy ręcznie pisane wyzwalacze w bazie (limit, numer pozycji, pliki grupy) to logika poza kodem TypeScript, trudniejsza do czytania i testowania.
- Producent wyceniający dom A i dom B osobno nie wie, że inwestor może chcieć obu, więc nie da rabatu za łączną liczbę; inwestor może to dopisać w uwagach ogólnych.
- Limit 15 aktywnych zapytań na e mail jest dużo luźniejszy niż 3; jedna osoba może zająć więcej pracy admina.
- Więcej zapytań na inwestora oznacza więcej podsumowań do przygotowania przez admina (per pozycja).

**Neutral**:
- Spec 0090: AC-6 (linijka „Inspiracja” w uwagach) i AC-8 (przycisk „Zapytaj w ModularProjects”) zastąpione przez AC-2 i AC-6 tego specu; AC-3 (pływający „Zgłoś projekt”) zostaje przy pustym koszyku. Spec 0070 AC-38 (limit 3) zastąpione przez AC-16.
- `ProjectRequestFlow` i `useInspirationHint` (w części poza listą dozwolonych ścieżek) przestają być używane; usunięcie w kroku porządkowym po etapie 3.
- Nowe zdarzenia PostHog trafiają do typów w `lib/observability/types.ts`.

## Follow-up

- [ ] Następny spec etapu 3: klasy cenowe (€, €€, €€€), szacunek budżetu per pozycja w kroku pozycji, pole budżetu z przedziałami w informacjach ogólnych, pole stylu i tagowanie katalogu. Kreator ma na to miejsce w karcie pozycji i w kroku ogólnym.
- [ ] „Co planujesz?” na rodzajach obiektu (domek wypoczynkowy, willa, zakwaterowanie) zamiast rodzin, gdy powstanie pole rodzaju obiektu.
- [ ] `/sync`: reguła w `AGENTS.md`, że koszyk zapytania jest wyjątkiem od zasady stanu w adresie (żyje w `localStorage`, `lib/request-cart.ts`).
- [ ] Przejrzeć po miesiącu, czy limit 15 nie jest nadużywany (liczba aktywnych zapytań na e mail w adminie).
- [ ] Krok porządkowy po etapie 3: usunąć `ProjectRequestFlow`, `submitProjectRequest` (gdy admin też przejdzie na grupy albo zostanie przy własnej akcji), resztki `?inspiration=` w uwagach.
- [ ] Spec 0070 i 0090: dopisać w ich statusie, że AC-38 (0070) oraz AC-6 i AC-8 (0090) są zastąpione przez ten spec.
