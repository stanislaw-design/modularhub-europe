# 0093. Pola rodziny w kreatorze zapytania

**Date**: 2026-11-29
**Status**: In Progress

## Summary

Kreator zapytania (spec 0092) pyta dziś każdą rodzinę o to samo, co dom: metraż i standard wykończenia. Dla sauny czy kontenera to bez sensu, a odziedziczony standard „pod klucz” wyklucza z dopasowania producentów saun. Ten spec usuwa domyślny metraż i standard z informacji ogólnych i daje każdej pozycji własne pola zależne od rodziny i podkategorii (dom, sauna, jacuzzi, trzy rodzaje kontenera, kuchnia ogrodowa). Pozycja z inspiracji startuje od wartości modelu. Dochodzi wiersz „Zakres i teren”, a producent dostaje nowy widok zapytania z tabelą „W modelu / Inwestor” i prostą listą „Na co odpowiedzieć w ofercie”. Wartości pozycji trafiają do jednej kolumny jsonb (pole bazy z dokumentem JSON) pilnowanej schematem Zod, a podkategoria do prawdziwych kolumn, bo czyta ją dopasowanie.

## Requirements

Dokument nadrzędny: [docs/scope/kierunek-inwestycje.md](../../scope/kierunek-inwestycje.md). Ten spec rozszerza [0092](../0092-kreator-zapytania-z-inspiracji/index.md) i zastępuje jego AC-8 (domyślny metraż i standard w informacjach ogólnych) oraz w AC-9 dziedziczenie metrażu i standardu i przycisk „Jak poprzednia”. Zmienia regułę dopasowania z 0070 AC-10 o warunek podkategorii. Decyzje Stanisława z 2026-11-28 i 2026-11-29 (makiety: kreator, producent, tablica, warianty zapisu) są zapisane w AC poniżej. „Dopasowanie jako filtr” (producent może złożyć ofertę spoza profilu) to osobny spec, patrz Follow-up.

**User stories**:
- Jako inwestor pytający o sauny chcę odpowiadać na pytania o saunę (miejsca, piec, przedsionek), a nie o metraż i standard domu.
- Jako inwestor wybierający model z katalogu chcę widzieć jego wartości od razu wpisane i zmieniać tylko to, co ma być inaczej.
- Jako inwestor z kilkoma podobnymi pozycjami chcę skopiować ustawienia jednej pozycji do innych zamiast klikać je kilka razy.
- Jako inwestor chcę raz powiedzieć, co ma być w ofercie (transport, montaż, fundamenty, media) i jaki jest teren.
- Jako producent saun chcę dostawać zapytania o sauny niezależnie od tego, jaki standard inwestor wybrał dla domów w tej samej inwestycji.
- Jako producent chcę od razu widzieć, czym zapytanie różni się od mojego modelu i na co muszę odpowiedzieć w ofercie.
- Jako ModularHub chcę widzieć w adminie te same dane, które widzi producent.

**Acceptance criteria**:

Kawałek 1: szybka poprawka (bez migracji)
- **AC-1**: Krok „Informacje ogólne” ma: kraj, miejsce, rodzaj inwestycji, okna startu i dostawy, użytkowanie, uwagi ogólne i pliki wspólne (od kawałka 3 także „Zakres i teren”). Nie ma domyślnego metrażu ani domyślnego standardu. Pozycje niczego z informacji ogólnych nie dziedziczą poza oknami startu i dostawy (jak w 0092).
- **AC-2**: Standard wykończenia (trzy kafelki z dzisiejszymi opisami) jest tylko na pozycji domu. Metraż jest tylko na pozycji domu i kontenera. Serwer zapisuje `completion_standard = NULL` dla każdej pozycji innej niż dom i `floor_area_m2_min/max = NULL` dla pozycji innej niż dom i kontener, nawet gdy przeglądarka coś przyśle.
- **AC-3**: Opis pola „Użytkowanie” jest neutralny dla każdej rodziny. Tekst polski: „Jak długo w roku obiekt działa. Producenci dobiorą do tego izolację, ogrzewanie i zabezpieczenie na zimę.” Tłumaczenia w en, de, nl.
- **AC-4**: Szkic w `localStorage` (`mh.requestCart.v1`) z domyślnym metrażem lub standardem w informacjach ogólnych jest przy odczycie poprawiany jeden raz: te wartości przechodzą do każdej pozycji domu, która nie ma własnej, metraż także do pozycji kontenera bez własnego, a pole ogólne znika. Inne rodziny je gubią. Drugi odczyt niczego już nie zmienia.
- **AC-5**: `project_request_group.floor_area_m2_min/max` i `completion_standard` nie są już zapisywane (nowe grupy mają tam NULL). Kolumny zostają w bazie.
- **AC-6**: Przed wdrożeniem kawałka 1 na prodzie sprawdzamy zapytania z grupą (`group_id IS NOT NULL`) w stanie aktywnym (`open`, `quoted`, `published`), których rodzina nie jest `dom`, a `completion_standard` nie jest pusty. Plik SQL (uruchamiany ręcznie przez `scripts/run-sql-file.ts`) najpierw pokazuje te zapytania i producentów, którzy po zmianie zostaną nowo dopasowani, potem ustawia `completion_standard = NULL`, a dla rodzin innych niż dom i kontener także metraż. Zapytania zamknięte, zapytania bez grupy (stare, z 0070) i wiersze `project_request_group` zostają bez zmian. Lista trafia do Stanisława przed uruchomieniem. Nowo dopasowani producenci zobaczą zapytanie na tablicy i dostaną przypomnienia o terminie (`lib/large-order-reminders.ts`), ale nie dostaną pierwszego maila; Stanisław decyduje, czy wysłać im go ręcznie.

Kawałek 2: podkategoria i pola rodzin
- **AC-7**: Każda pozycja rodziny `spa-modulowe` i `kontenery-modulowe` ma podkategorię. Pozycja z inspiracji bierze ją z produktu w bazie. Własny projekt i pozycja, której produktu nie ma już w bazie, pokazują rząd kafelków zaraz po wyborze rodziny: Spa (sauna, jacuzzi), Kontener (mieszkalny, gastronomiczny, usługowy). Bez podkategorii takiej pozycji nie da się wysłać. Wellness-combo nie ma kafelka. Inspiracja wellness-combo zapisuje `spa_subcategory = 'wellness-combo'` i nie ma wierszy rodziny. Inspiracja kontenera bez podkategorii w katalogu zapisuje podkategorię NULL, nie ma wierszy rodziny, ale ma metraż (AC-2). Podkategoria trafia do `project_request.spa_subcategory` albo `container_subcategory`. Dla pozycji z inspiracji serwer bierze podkategorię z bazy i ignoruje tę z przeglądarki.
- **AC-8**: Dopasowanie: gdy zapytanie ma podkategorię, producent musi mieć opublikowany, nieusunięty produkt w tej rodzinie **i** tej podkategorii (produkt bez podkategorii nie wystarcza). Pozostałe warunki 0070 AC-10 bez zmian. Pola rodziny nie wpływają na dopasowanie. Zapytanie bez podkategorii (stare, dom, kuchnia, outdoor-tv) dopasowuje się jak dziś. Zero dopasowanych (np. jacuzzi) uruchamia dzisiejszy alert, a admin może dodać producenta wyjątkiem `include`.
- **AC-9**: Karta pozycji pokazuje rozwijane wiersze swojego rodzaju w kolejności z tabeli „Wiersze pozycji” (Feature design), potem terminy, na końcu uwagi i pliki. Każdy wiersz jest opcjonalny i startuje od „bez preferencji” (chyba że AC-10 mówi inaczej). Przy wierszach nie ma pola na własny tekst; wyjątki inwestor wpisuje w uwagach pozycji. Liczba sztuk zostaje dzisiejszym krokomierzem (`NumberStepper`).
- **AC-10**: Pozycja z inspiracji startuje od wartości modelu tam, gdzie model je ma: metraż (od = do = `product.floor_area_m2`), standard domu (gdy wszystkie warianty produktu, `product_variant.completion_standard`, mają ten sam standard, to ten standard; gdy jest kilka różnych, brak wartości; gdy produkt nie ma wariantów, `product.completion_standard`), sypialnie, łazienki, miejsca w saunie i jacuzzi, piec (reguła AC-11), ogrzewanie wody jacuzzi, przedsionek, typ kuchni, wyposażenie kuchni (elementy „w zestawie”), długość kuchni. Przy wierszu, którego wartość jest równa wartości modelu, widać dopisek „z modelu”, a przy innej „zmienione przez Ciebie” (liczone przy wyświetlaniu, porównanie jak w AC-19). Pola, których model nie ma, oraz wszystkie pola własnego projektu startują od „bez preferencji”. Wartości modelu przeglądarka dostaje z serwera (`getInspirationModels`), nie z koszyka. Reguła standardu ma test na prawdziwych domach z dev (jeden wariant, kilka wariantów z różnym standardem).
- **AC-11**: Domyślny piec modelu sauny: grupa opcji produktu, której nazwa po przycięciu zaczyna się od „Piec” (bez względu na wielkość liter), i jej opcja z `product_option.is_default = true`. Etykieta zawierająca „drewn”, „wood”, „holz”, „pelet” albo „pellet” daje „na drewno”. Zawierająca „bez pieca” daje brak wartości. Zawierająca „elektr” daje „elektryczny”. Zawierająca „kW” bez żadnego z tych słów i bez „gaz” daje „elektryczny”. Każdy inny przypadek (brak grupy, brak opcji domyślnej, kilka pasujących grup, „gaz”) daje brak wartości. Reguła ma test na etykietach pięciu producentów z bazy dev (Cocomodule, Kora, Life Polska, Modu-Home, WDH). Znane ograniczenie: piec na drewno opisany samą marką i mocą (np. „Narvi 9 kW”) da „elektryczny”; inwestor widzi to w kreatorze i może zmienić.
- **AC-12**: Przy wysyłce serwer zapisuje w `project_request.position_specs` dokument `{ v: 1, kind, investor, model }`. `investor` to wartości inwestora (klucz pominięty znaczy „bez preferencji”). `model` to kopia wartości modelu odczytana z bazy w chwili wysyłki (nie z przeglądarki), albo `null` przy własnym projekcie i braku produktu. Rodzaj (`kind`) pozycji z inspiracji wyznacza serwer z bazy. Dokument przechodzi schemat Zod swojego rodzaju. Błędny dokument odrzuca całą wysyłkę grupy (nic nie powstaje, jak w 0092 AC-13); wynik akcji ma wtedy `positionIndex` i `field`, a kreator wskazuje pozycję i wiersz. Gdy rodzaj z bazy różni się od rodzaju, dla którego przeglądarka zbudowała wartości (produkt zmienił podkategorię albo zniknął między dodaniem a wysyłką), wynik ma kod `position_model_changed`, kreator pobiera modele jeszcze raz i prosi o sprawdzenie tej pozycji; wartości inwestora nie giną po cichu. Metraż i standard dalej idą do swoich kolumn, a ich wartości modelu do `model`. Rodzaje bez wierszy (outdoor-tv, wellness-combo, kontener bez podkategorii) mają `position_specs = NULL`.
- **AC-13**: Każdy wiersz pozycji ma „Kopiuj”, które otwiera wybór pozycji docelowych. Wiersz rodziny można skopiować tylko do pozycji tego samego rodzaju; inne są wyszarzone z wyjaśnieniem („inna rodzina”). Terminy można skopiować do każdej pozycji. Uwag i plików nie kopiujemy. Skopiowana wartość w pozycji z inspiracji dostaje dopisek „zmienione przez Ciebie”, gdy różni się od modelu tej pozycji. Gdy nie ma żadnej pozycji docelowej, przycisku nie ma.
- **AC-14**: Na dole karty jest „Kopiuj całą pozycję do…”. Zastępuje „Jak poprzednia” (`copyOverrides`). Kopiuje wszystkie wiersze rodziny i terminy do pozycji tego samego rodzaju, a do pozycji innego rodzaju tylko terminy. Nigdy nie kopiuje liczby sztuk, uwag ani plików. Gdy nie ma dokąd kopiować, przycisku nie ma.
- **AC-15**: „Dodaj pozycję” do istniejącej inwestycji (0092 AC-26) działa z tymi samymi wierszami, podkategorią i startem z modelu. Nowa pozycja w starej grupie nie dziedziczy metrażu ani standardu zapisanego w wierszu grupy (świadomie, jak w AC-1); `groupGeneralFromRow` dalej czyta stare wiersze grupy bez błędu.

Kawałek 3: zakres i teren
- **AC-16**: Informacje ogólne mają rozwijany, opcjonalny wiersz „Zakres i teren”: „Co ma być w ofercie” (wielokrotny wybór: transport, montaż na miejscu, fundamenty, podłączenie mediów; nic nie zaznaczone znaczy „bez preferencji”), „Dojazd” (ciężarówka z dźwigiem dojedzie, dojazd utrudniony, nie wiem) i „Media na terenie” (wielokrotny wybór: prąd, woda, kanalizacja, albo „nie wiem”, które wyłącza pozostałe). Pozycja nie ma tego wiersza ani nadpisania; wyjątki idą w uwagi pozycji.
- **AC-17**: „Zakres i teren” zapisuje się w `project_request_group.site_scope` i w kopii w każdym `project_request.site_scope` (zapytanie jest pełne bez grupy, zasada 0092). Nowa pozycja w istniejącej grupie (AC-15) kopiuje `site_scope` z grupy. Wiersz pusty zapisuje NULL.

Kawałek 4: widok producenta i admina
- **AC-18**: Szczegół zapytania u producenta (`/producer/panel/board/[id]`) ma nowy układ. Nagłówek: tytuł z liczby sztuk, rodzaju pozycji, rodzaju inwestycji i kraju (np. „5 saun · park wakacyjny · Holandia”) i znacznik dopasowania (w tym specu zawsze „pasuje do profilu”; wariant „poza profilem” przychodzi ze specem filtra). Pod nim pasek czterech liczb: ilość, okno dostawy, miejsce (kraj i miejsce), termin ofert z dopiskiem „zostało N dni” (albo „termin minął”).
- **AC-19**: Sekcja „Co wycenić”: zdjęcie i nazwa modelu (z linkiem, jak w 0092 AC-22) i tabela „Parametr / W modelu / Inwestor”. Wiersz ze znacznikiem „zmiana” ma wartość inwestora inną niż wartość modelu. Wiersz ze znacznikiem „wymaganie” ma wartość inwestora, a model jej nie ma (także cały własny projekt). Wiersz z wartością inwestora równą modelowi nie ma znacznika. Porównanie: metraż inwestora (zakres od do) jest równy modelowi, gdy metraż modelu mieści się w zakresie; listy (wyposażenie, przyłącza, media) są równe, gdy mają te same elementy bez względu na kolejność; pozostałe wartości porównuje się wprost. Wiersze, gdzie inwestor nie ma preferencji, są ukryte. Metraż i standard są w tej tabeli (dzisiejsza sekcja „Czego dotyczy” znika).
- **AC-20**: Sekcja „Zakres i warunki na miejscu”: trzy karty (co ma być w ofercie, dojazd, media) ze znakami ✓ (tak), – (nie) i ? (nie wiem). Karta bez danych mówi „bez preferencji”. Brak `site_scope` ukrywa sekcję.
- **AC-21**: Dalej: uwagi pozycji i uwagi całej inwestycji jako cytaty, kontekst (rodzaj inwestycji, użytkowanie, okna startu i dostawy), pliki pozycji i pliki wspólne z etykietą i dopiskiem. Producent nadal nie widzi grupy ani innych pozycji (0092 AC-22).
- **AC-22**: Obok treści (na telefonie nad nią) jest kolumna: przycisk oferty, lista „Na co odpowiedzieć w ofercie” i dzisiejsze ostrzeżenie, gdy producent nie dowozi do kraju zapytania. Formularz oferty bez zmian.
- **AC-23**: Listę „Na co odpowiedzieć” buduje stała reguła, bez wiedzy branżowej: jedno zdanie na każdy wiersz ze znacznikiem „zmiana” albo „wymaganie”, jedno na każde zaznaczenie w „Co ma być w ofercie”, jedno przy dojeździe „utrudniony” albo „nie wiem” i jedno przy mediach „nie wiem”. Zdania są gotowe w pl, en, de, nl (Feature design, „Teksty”). Pusta lista jest ukryta.
- **AC-24**: Szczegół zapytania w adminie (`/internal/large-orders/[id]?kind=request`) pokazuje te same bloki (nagłówek, pasek, „Co wycenić”, „Zakres i warunki”, uwagi, kontekst, pliki) tym samym komponentem, bez listy „Na co odpowiedzieć”, a pod nimi dzisiejsze sekcje (kontakt, oferty, producenci widzący zapytanie, grupa). Admin widzi więc także metraż, standard i użytkowanie. Szczegół zapytania o produkt (`?kind=inquiry`, `bulk_product_inquiry`) zostaje bez zmian.
- **AC-25**: Tablica ModularProjects producenta pokazuje rodzinę z podkategorią („Spa · sauna”, „Kontener · gastronomiczny”). Maile bez zmian.
- **AC-26**: Stare zapytania (bez `position_specs`, `site_scope` i podkategorii) i zapytania admina „w imieniu klienta” oraz projekty własne 0077 (te ścieżki zapisują NULL) wyświetlają się w nowym układzie z tym, co mają: tabela pokazuje tylko metraż i standard, gdy są, a bez nich znika; sekcji zakresu nie ma. Dokument `position_specs`, który nie przechodzi schematu przy odczycie, nie psuje strony: tabela znika, a błąd idzie do Sentry przez `lib/observability`.

Pomiar i regresja
- **AC-27**: Zdarzenie serwerowe `project_request_group_submitted` dostaje pole `subcategories` (lista bez powtórzeń) i `hasSiteScope`. Bez danych osobowych.
- **AC-28**: Proces 0070 (oferta, podsumowanie, wybór, przypomnienia), panel inwestora i projekty własne 0077 działają jak przed zmianą. `npm run build`, `npm run test` i `npm run check:translations` przechodzą po każdym kawałku, wszystkie nowe teksty są w pl, en, de, nl.

## Decision

**Chosen option**: Option 1: jeden dokument jsonb `position_specs` na zapytanie, kształt pilnowany schematem Zod według rodzaju pozycji, podkategoria w prawdziwych kolumnach.

Pola rodziny żyją w `project_request.position_specs` (wartości inwestora i kopia wartości modelu), podkategoria w kolumnach `spa_subcategory` i `container_subcategory` z warunkiem zgodności z rodziną, a metraż i standard zostają w dzisiejszych kolumnach.

**Implementation skills**: `drizzle` (`bobmatnyc/claude-mpm-skills`, `.agents/skills/drizzle/`) · `zod` (`pproenca/dot-skills`, `.agents/skills/zod/`) · `nextjs-app-router-patterns` (`wshobson/agents`, `.agents/skills/nextjs-app-router-patterns/`) · `posthog-instrumentation` (`posthog/posthog-for-claude`, `.agents/skills/posthog-instrumentation/`) · `vitest` (`antfu/skills`, `.agents/skills/vitest/`) · `playwright-cli` (`microsoft/playwright-cli`, `.agents/skills/playwright-cli/`)

## Rationale

Reasoning and options: see [rationale.md](rationale.md).

## Feature design

**Rodzaj pozycji (`kind`)** wynika z rodziny i podkategorii, liczony w jednym miejscu (`kindFor(family, subcategory)` w nowym `lib/project-request-position-specs.ts`):

| Rodzina | Podkategoria | `kind` |
|---|---|---|
| `dom` | (brak) | `dom` |
| `spa-modulowe` | `sauna` | `sauna` |
| `spa-modulowe` | `jacuzzi` | `jacuzzi` |
| `kontenery-modulowe` | `mieszkalne` | `kontener-mieszkalny` |
| `kontenery-modulowe` | `gastronomiczne` | `kontener-gastronomiczny` |
| `kontenery-modulowe` | `uslugowe` | `kontener-uslugowy` |
| `outdoor-kitchen` | (brak) | `kuchnia` |
| `spa-modulowe` `wellness-combo`, kontener bez podkategorii, `outdoor-tv` | | brak (`null`), bez wierszy rodziny (kontener bez podkategorii ma tylko metraż, bo metraż żyje w kolumnach, nie w `position_specs`) |

**Wiersze pozycji** (kolejność w karcie; po nich terminy, potem uwagi i pliki):

| `kind` | Wiersz (etykieta pl) | Klucz w `investor` / `model` | Wartości | Z modelu |
|---|---|---|---|---|
| `dom` | Metraż | kolumny `floor_area_m2_min/max`; w `model`: `floorAreaM2` | liczba > 0, od ≤ do | `product.floor_area_m2` |
| `dom` | Standard wykończenia | kolumna `completion_standard`; w `model`: `completionStandard` | `COMPLETION_STANDARDS` | jeden wspólny standard wariantów (`product_variant`), inaczej brak; bez wariantów `product.completion_standard` |
| `dom` | Sypialnie i łazienki | `bedrooms`, `bathrooms` | liczba całkowita 1 do 20 / 1 do 10 | `product.bedrooms`, `bathrooms` |
| `dom` | Wymagania techniczne | `heatSource`, `ventilation`, `energyClassMin` | `HEAT_SOURCES` bez `inne`; `grawitacyjna` \| `rekuperacja`; `A+` \| `A` \| `B` \| `C` \| `D` | brak |
| `sauna` | Liczba miejsc | `seats` | 1 do 30 | `technical_specs.seatingCapacity` |
| `sauna` | Ogrzewanie | `heater`, `infraredPanels` | `electric` \| `wood`; `true` (przełącznik włączony; wyłączony znaczy bez preferencji) | `heater` z reguły AC-11 |
| `sauna` | Przedsionek | `antechamber` | `yes` \| `no` | `technical_specs.hasChangingArea` |
| `jacuzzi` | Liczba miejsc | `seats` | 1 do 20 | `technical_specs.seatingCapacity` |
| `jacuzzi` | Ogrzewanie wody | `waterHeating` | `SPA_HEATING_TYPES` | `technical_specs.heatingType` |
| `jacuzzi` | Ustawienie | `placement` | `freestanding` \| `inground` | brak |
| `kontener-*` | Metraż | kolumny jak dom; w `model`: `floorAreaM2` | jak dom | `product.floor_area_m2` |
| `kontener-mieszkalny` | Miejsca do spania | `sleepingPlaces` | 1 do 20 | brak |
| `kontener-mieszkalny` | W module | `inModule` | lista z `bathroom`, `wc`, `kitchenette` (pusta = bez preferencji) | brak |
| `kontener-gastronomiczny` | Rodzaj kuchni | `kitchenScope` | `full` \| `light` \| `none` | brak |
| `kontener-gastronomiczny` | Przyłącza w module | `connections` | lista z `water`, `sewage`, `three-phase-power`, `gas` | brak |
| `kontener-uslugowy` | Przeznaczenie | `purpose` | `office` \| `reception` \| `shop` \| `sanitary` \| `other` | brak |
| `kontener-*` (wszystkie trzy) | Klimatyzacja i ogrzewanie | `climate` | lista z `air-conditioning`, `heating` | brak |
| `kuchnia` | Typ | `kitchenType` | `OUTDOOR_KITCHEN_TYPES` (`box`, `modular`) | `technical_specs.kitchenType` |
| `kuchnia` | Wyposażenie | `equipment` | lista z `OUTDOOR_KITCHEN_EQUIPMENT_KEYS` | klucze ze stanem `included` |
| `kuchnia` | Długość zabudowy | `lengthM` | 0,5 do 30, krok 0,1 | `externalDimensionsCm.length / 100` |

Pusta lista i pominięty klucz znaczą to samo („bez preferencji”); schemat Zod zamienia pustą listę na brak klucza, żeby porównanie i lista „Na co odpowiedzieć” miały jeden przypadek. Wartość modelu, której nie da się odczytać (brak pola, zły typ w `technical_specs`), jest pomijana, nigdy nie zgadywana.

**Data model sketch**:

`project_request` (kawałek 2, migracja `drizzle/0080_project_request_position_specs.sql`):
- `spa_subcategory` `spa_subcategory` NULL. `CHECK (spa_subcategory IS NULL OR families = '["spa-modulowe"]'::jsonb)`.
- `container_subcategory` `container_subcategory` NULL. `CHECK (container_subcategory IS NULL OR families = '["kontenery-modulowe"]'::jsonb)`.
- `position_specs` jsonb NULL. `CHECK (position_specs IS NULL OR (jsonb_typeof(position_specs) = 'object' AND position_specs->>'v' = '1'))`. Pełny kształt pilnuje Zod w kodzie (wzorzec `product.technical_specs`).

`project_request` i `project_request_group` (kawałek 3, migracja `drizzle/0081_site_scope.sql`):
- `site_scope` jsonb NULL, kształt `{ offerIncludes?: ("transport" | "assembly" | "foundations" | "utilities-connection")[], access?: "crane-ok" | "difficult" | "unknown", utilities?: ("electricity" | "water" | "sewage")[] | "unknown" }`. Taki sam `CHECK` na typ obiektu.

Bez zmian: `families`, `floor_area_m2_min/max`, `completion_standard` na `project_request`. `project_request_group.floor_area_m2_min/max` i `completion_standard` zostają, ale nikt ich nie zapisuje (usunięcie w Follow-up). Brak nowych indeksów: dopasowanie filtruje po `product.spa_subcategory`/`container_subcategory`, a zapytań jest mało.

Szkic w przeglądarce: `GeneralDraft` traci `floorAreaM2Min/Max` i `completionStandard`, zyskuje `siteScope`. `PositionDraft` zyskuje `subcategory` i `specs` (wartości inwestora), oba opcjonalne przy odczycie, żeby karta otwarta na starszej wersji strony dalej się wczytała. Dopisek „z modelu” albo „zmienione przez Ciebie” liczy się przy wyświetlaniu z porównania wartości z modelem (bez osobnego zapisu zmienionych kluczy), więc wpisanie z powrotem wartości modelu przywraca „z modelu”. Klucz `mh.requestCart.v1` zostaje; `parseCart` czyta pole po polu i robi jednorazowe przeniesienie z AC-4.

**API surface**:

| Akcja (server action) | Wejście | Wyjście | Dostęp | Błędy |
|---|---|---|---|---|
| `submitProjectRequestGroup` (zmiana) | general bez metrażu i standardu, plus `siteScope?`; każda pozycja plus `subcategory?` (używane tylko przy własnym projekcie i braku produktu), `specKind?` (rodzaj, dla którego zbudowano wartości) i `specs?` (wartości inwestora) | jak dziś; typ wyniku błędu `{ ok: false, errorCode, error }` dostaje `positionIndex?` i `field?` | publiczna, jak dziś | błąd pola, `subcategory_required`, `position_model_changed`, limit aktywnych zapytań na e mail (jak dziś) |
| `addPositionToGroup` (zmiana) | pozycja jak wyżej | jak dziś | właściciel grupy, jak dziś | jak wyżej |
| `getInspirationModels` (nowa) | `productIds: string[]` (najwyżej 10, uuid, tyle ile pozycji w koszyku) | dla każdego: `productId`, `family`, `subcategory`, `kind`, `model` (wartości z tabeli wierszy), albo brak wpisu, gdy produktu nie ma | publiczna (dane katalogu), tylko odczyt, produkty nieusunięte bez względu na status | błędne wejście: pusta lista wyniku |
| `readModelSpecs(productIds)` (funkcja serwerowa, nie akcja) | id produktów | dla każdego `{ name, imageUrl, family, subcategory, kind, model }` | jeden odczyt produktu dla `getInspirationModels` i obu akcji wysyłki, w miejsce dzisiejszego `loadInspirations`, z tym samym warunkiem `deleted_at IS NULL` wszędzie | |
| `buildAnswerChecklist(request, locale)` (czysta funkcja) | zapytanie z `position_specs`, `site_scope` | lista zdań | | |

Reguła dopasowania (`producerMatchesProjectRequestSql`) dostaje w warunku produktu: `and (request.spa_subcategory is null or m_pd.spa_subcategory = request.spa_subcategory) and (request.container_subcategory is null or m_pd.container_subcategory = request.container_subcategory)`. Obie kolumny trzeba dopisać do stałej `request` w tym pliku (`sql.raw('"project_request"."spa_subcategory"'` itd.), nie używać obiektów drizzle, bo bez nazwy tabeli warunek w podzapytaniu jest zawsze prawdziwy (komentarz w pliku). Ta sama funkcja steruje tablicą, `submitProjectQuote`, mailami, przypomnieniami (`lib/large-order-reminders.ts`, `lib/db/large-order-recipients.ts`), dostępem do plików (`lib/db/inquiry-attachment-access.ts`), podsumowaniem panelu producenta i adminem, więc wszystkie zmieniają zachowanie naraz. Zamierzony skutek: producent z samymi saunami nie widzi zapytania o jacuzzi ani jego plików.

**Komponenty**:
- `components/klient/request-wizard/`: wiersze per `kind` (jeden plik z mapą `kind` na wiersze, wzorzec dzisiejszych wierszy w `PositionCard`), kafelki podkategorii, `CopyRowMenu`, „Kopiuj całą pozycję do…”, wiersz „Zakres i teren” w kroku ogólnym. Funkcje `copyRow`, `copyPosition`, `rowOrigin` (z modelu / zmienione) jako czyste funkcje w `wizard-model.ts` z testami; `copyOverrides` znika.
- `components/producent/RequestBrief.tsx` (nowy, wspólny dla producenta i admina): nagłówek, pasek liczb, „Co wycenić”, „Zakres i warunki”, uwagi, kontekst, pliki. Lista „Na co odpowiedzieć” jest osobnym komponentem, używanym tylko u producenta.

**Teksty** (pl; en, de, nl powstają przy budowie, `check:translations` pilnuje kompletu):
- Użytkowanie (opis): „Jak długo w roku obiekt działa. Producenci dobiorą do tego izolację, ogrzewanie i zabezpieczenie na zimę.”
- Dopiski wiersza: „z modelu”, „zmienione przez Ciebie”, „bez preferencji”.
- Kopiowanie: „Kopiuj”, „Kopiuj całą pozycję do…”, wyszarzona pozycja: „inna rodzina, skopiujemy tylko terminy” (przy kopiowaniu całej pozycji) albo „inna rodzina” (przy wierszu).
- Zakres i teren: „Zakres i teren”, „Co ma być w ofercie”, „Transport”, „Montaż na miejscu”, „Fundamenty”, „Podłączenie mediów”, „Dojazd”, „Ciężarówka z dźwigiem dojedzie”, „Dojazd utrudniony”, „Nie wiem”, „Media na terenie”, „Prąd”, „Woda”, „Kanalizacja”.
- Znaczniki tabeli: „zmiana”, „wymaganie”. Nagłówki: „Co wycenić”, „Parametr”, „W modelu”, „Inwestor”, „Zakres i warunki na miejscu”, „Na co odpowiedzieć w ofercie”.
- Zdania listy „Na co odpowiedzieć”:
  - zmiana: „{Parametr}: inwestor chce {wartość inwestora} zamiast {wartość modelu}. Podaj cenę tej zmiany.”
  - wymaganie: „{Parametr}: inwestor wymaga {wartość inwestora}. Potwierdź, że to spełniasz, i podaj cenę.”
  - transport: „Podaj cenę transportu do miejsca inwestycji.”
  - montaż: „Podaj cenę montażu na miejscu.”
  - fundamenty: „Podaj cenę fundamentów albo napisz, jakich fundamentów potrzebuje obiekt.”
  - podłączenie mediów: „Podaj cenę podłączenia mediów.”
  - dojazd utrudniony: „Dojazd jest utrudniony. Napisz, jak dostarczysz i ustawisz moduły.”
  - dojazd nie wiem: „Inwestor nie wie, czy dojedzie ciężarówka z dźwigiem. Napisz, czego potrzebujesz do dostawy.”
  - media nie wiem: „Inwestor nie wie, jakie media są na terenie. Napisz, czego obiekt potrzebuje.”
- Tytuł zapytania: „{liczba} {rzeczownik rodzaju w liczbie z ICU plural} · {rodzaj inwestycji} · {kraj}”, np. „5 saun · park wakacyjny · Holandia”, „1 dom · zakwaterowanie · Niemcy”.
- Tablica: „Spa · sauna”, „Spa · jacuzzi”, „Kontener · mieszkalny”, „Kontener · gastronomiczny”, „Kontener · usługowy”.
- Poza tym w czterech językach: etykieta każdego wiersza z tabeli „Wiersze pozycji”, etykieta każdej wartości (źródła ciepła, wentylacja, klasy, piec, ustawienie jacuzzi, w module, rodzaj kuchni, przyłącza, przeznaczenie, klimatyzacja i ogrzewanie, typy i wyposażenie kuchni), „tak”, „nie”, „nie wiem”, „zostało {n, plural} dni”, „termin minął”, „pasuje do profilu”, komunikaty błędów pola, podkategorii i `position_model_changed`, rzeczownik tytułu w liczbie mnogiej dla każdego `kind` oraz dla outdoor-tv, wellness-combo i kontenera bez podkategorii (wtedy nazwa rodziny). Format `{wartość}` w zdaniach: listy po przecinku, zakres metrażu „od 50 do 80 m²” (albo „60 m²”, gdy od = do), liczby z przecinkiem dziesiętnym według języka.

**Key invariants**:
- Podkategoria zapytania zgadza się z rodziną (`CHECK` w bazie) i z `position_specs.kind` (Zod przy zapisie): `kindFor(family, subcategory)` równe `kind`, a gdy `kindFor` daje `null` (wellness-combo, kontener bez podkategorii, outdoor-tv), `position_specs` jest NULL.
- `completion_standard` jest pusty dla każdej pozycji z grupy innej niż dom, a metraż dla pozycji innych niż dom i kontener (serwer, AC-2).
- `position_specs.model` pisze tylko serwer z bazy w chwili wysyłki; przeglądarka nigdy go nie podaje (pole w wejściu akcji nie istnieje).
- Znaczniki „zmiana” i „wymaganie” liczy się przy wyświetlaniu z `investor` i `model` zapisanych w zapytaniu, nigdy z bieżącego produktu, więc późniejsza zmiana katalogu niczego w zapytaniu nie przesuwa.
- `site_scope` w każdym zapytaniu grupy jest kopią `site_scope` grupy z chwili utworzenia zapytania.
- Odczyt jsonb zawsze przez `safeParse`; błędny dokument jest pomijany w widoku i zgłaszany do Sentry.

**Security model**: bez zmian względem 0070 i 0092. `position_specs` i `site_scope` widzi to samo grono co resztę zapytania: dopasowany producent (i producent z wyjątkiem `include`), admin, a w panelu właściciel. `getInspirationModels` zwraca tylko dane już publiczne w katalogu (podkategoria, metraż, sypialnie, łazienki, pola techniczne, domyślny piec), bez ceny, producenta i szkiców tekstu; przyjmuje najwyżej 10 identyfikatorów.

**Configuration required**: brak nowych zmiennych.

**Critical test scenarios**:
- Szybka poprawka: grupa dom „pod klucz” + sauna, producent saun bez „pod klucz” w profilu jest dopasowany do zapytania o saunę, verifies **AC-2**, **AC-8**
- Stary szkic z domyślnym standardem: po odczycie standard jest na pozycji domu, a nie w ogólnych ani na saunie; drugi odczyt bez zmian, verifies **AC-4**
- Producent z samymi saunami nie jest dopasowany do zapytania o jacuzzi; zapytanie o jacuzzi bez producentów uruchamia alert, verifies **AC-8**
- Reguła pieca (opcja domyślna przez `is_default`): „Bez pieca” daje brak, „Piec 6 kW ze sterowaniem na piecu” elektryczny, „Piec opalany drewnem Diabaz” na drewno, „Tulikivi Tuisku Rigata 9kW (SPA Control wifi + kamienie)” elektryczny, „Piec na pelet” na drewno, grupa bez opcji domyślnej brak, verifies **AC-11**
- Standard modelu domu: dom z jednym wariantem „deweloperski” startuje od „deweloperski”, dom z wariantami o różnych standardach startuje od „bez preferencji”, verifies **AC-10**
- Metraż 50 do 80 przy modelu 60 bez znacznika, 70 do 80 przy modelu 60 ze znacznikiem „zmiana”, verifies **AC-19**
- Produkt zmienił podkategorię między dodaniem do koszyka a wysyłką: wynik `position_model_changed`, nic nie powstaje, kreator wskazuje pozycję, verifies **AC-12**
- Inspiracja sauny: wiersze startują z modelu, zmiana miejsc daje „zmienione przez Ciebie”; w bazie `investor.seats` inne niż `model.seats`; u producenta wiersz ze znacznikiem „zmiana” i zdanie na liście, verifies **AC-10**, **AC-12**, **AC-19**, **AC-23**
- Produkt zmieniony w katalogu po wysyłce: widok producenta dalej pokazuje wartość modelu z chwili wysyłki, verifies **AC-12**, **AC-19**
- Przeglądarka przysyła `model` albo standard dla sauny: serwer ignoruje `model` (nie ma go w schemacie wejścia) i zapisuje standard NULL, verifies **AC-2**, **AC-12**
- Kopiowanie wiersza z sauny: pozycja domu wyszarzona, druga sauna dostaje wartość; kopiowanie całej pozycji do domu kopiuje tylko terminy, nigdy liczby sztuk, verifies **AC-13**, **AC-14**
- Własny projekt Spa bez podkategorii: przycisk wysyłki blokuje i wskazuje kafelki, verifies **AC-7**
- Stare zapytanie i zapytanie „w imieniu klienta”: nowy układ bez tabeli rodziny i bez sekcji zakresu, bez błędu; zepsuty `position_specs` w bazie: strona działa, zdarzenie w Sentry, verifies **AC-26**
- Zakres i teren: „nie wiem” przy mediach wyłącza pozostałe; nowa pozycja w istniejącej grupie dostaje `site_scope` grupy, verifies **AC-16**, **AC-17**

## Build plan

Projektowe podejście z `AGENTS.md` to Facade (etap prototypu), ale ten spec zmienia działający proces na produkcji, więc plan idzie wzorem 0090 i 0092: kawałki po kolei, każdy kończy się buildem, testami i `check:translations` oraz commitem. Kawałek 1 wychodzi na prod sam, bo usuwa błąd dopasowania. Kawałki 2, 3 i 4 to commit po kawałku, jedno `/check verify` i jedno wdrożenie na końcu (migracje 0080 i 0081 na prod przed wdrożeniem), żeby inwestor nie podawał wymagań, których producent jeszcze nie widzi.

**Kawałek 1: szybka poprawka** (osobne wdrożenie, bez migracji)
1. `groupGeneralSchema` i krok ogólny bez metrażu i standardu; `mergePositionWithGeneral` bez dziedziczenia metrażu i standardu; wiersz standardu tylko w pozycji domu, metraż tylko w domu i kontenerze; serwer zeruje standard i metraż według rodziny; testy, satisfies **AC-1**, **AC-2**
2. Nowy opis „Użytkowanie” w czterech językach, satisfies **AC-3**
3. `parseCart`: jednorazowe przeniesienie domyślnego metrażu i standardu do pozycji, testy z wstrzykniętym zegarem, satisfies **AC-4**
4. Wysyłka i `addPositionToGroup` nie piszą `floor_area_m2_*` ani `completion_standard` grupy, satisfies **AC-5**
5. Plik `drizzle/_fix_group_family_standard.sql`: najpierw zapytanie podglądu (lista do Stanisława), potem aktualizacja; uruchomienie na prodzie przez `scripts/run-sql-file.ts` przed wdrożeniem, satisfies **AC-6**
6. E2E: dzisiejsze testy kreatora poprawione (brak pól ogólnych), plus scenariusz dom „pod klucz” + sauna; wdrożenie kawałka 1, satisfies **AC-1**, **AC-2**, **AC-28**

**Kawałek 2: podkategoria i pola rodzin**
7. Migracja `0080_project_request_position_specs.sql` (dwie kolumny podkategorii, `position_specs`, warunki `CHECK`) i zmiany w `lib/db/schema.ts`; sprawdzona na gałęzi Neon dev, satisfies **AC-7**, **AC-12**
8. `lib/project-request-position-specs.ts`: `kindFor`, schematy Zod `investor` per `kind` (pusta lista na brak klucza), schemat dokumentu `{ v, kind, investor, model }`, funkcja porównania z modelem (zakres, listy, wartości), `readModelSpecs` z regułą standardu z wariantów i regułą pieca, w miejsce `loadInspirations`; testy z etykietami pieców i domami z dev, satisfies **AC-10**, **AC-11**, **AC-12**, **AC-19**
9. Warunek podkategorii w `producerMatchesProjectRequestSql` (kolumny w stałej `request`); testy (sauna, jacuzzi, kontener bez podkategorii w katalogu, stare zapytanie) uruchamiające fragment przez `getProducerMatchesForAdmin`, odbiorców przypomnień, dostęp do plików i listę tablicy, satisfies **AC-8**
10. Akcja `getInspirationModels` z limitem 10 id i testem, że nie zwraca ceny ani producenta, satisfies **AC-10**
11. Kreator: kafelki podkategorii (własny projekt i brak produktu), wiersze per `kind` w kolejności z tabeli, start z modelu z dopiskami liczonymi z porównania; blokada wysyłki bez podkategorii; obsługa `positionIndex`, `field` i `position_model_changed`; testy `PositionCard`, satisfies **AC-7**, **AC-9**, **AC-10**, **AC-12**
12. `copyRow`, `copyPosition` (w miejsce `copyOverrides`), menu „Kopiuj” i „Kopiuj całą pozycję do…”; testy reguł rodzaju, terminów, sztuk, uwag i plików, satisfies **AC-13**, **AC-14**
13. `submitProjectRequestGroup` i `addPositionToGroup`: podkategoria i rodzaj z bazy dla inspiracji, zapis `position_specs` z `model` z bazy, błąd całej grupy przy złym dokumencie z `positionIndex` i `field` w typie wyniku, `position_model_changed`; pole `subcategories` w zdarzeniu; test, że `groupGeneralFromRow` czyta stare wiersze grupy; testy, satisfies **AC-12**, **AC-15**, **AC-27**

**Kawałek 3: zakres i teren**
14. Migracja `0081_site_scope.sql` (kolumny w obu tabelach) i schemat Zod `siteScope`, satisfies **AC-17**
15. Wiersz „Zakres i teren” w kroku ogólnym (z wyłącznym „nie wiem”), zapis w grupie i kopia w każdym zapytaniu, kopia z grupy w `addPositionToGroup`, `hasSiteScope` w zdarzeniu; testy, satisfies **AC-16**, **AC-17**, **AC-27**

**Kawałek 4: widok producenta i admina**
16a. Zapytania odczytu: `getProjectRequestForBoardDetail` (i kolumny listy tablicy) oraz `getLargeOrderForAdmin` dla `kind=request` wybierają `position_specs`, `site_scope`, `spa_subcategory`, `container_subcategory`, `floor_area_m2_*`, `completion_standard`, `intended_use*`, `inspiration_*`, `position_note` i pliki wspólne; testy zapytań, satisfies **AC-18**, **AC-24**, **AC-25**
16. `RequestBrief`: nagłówek z tytułem (ICU plural) i znacznikiem, pasek liczb, „Co wycenić” z tabelą i znacznikami, „Zakres i warunki”, uwagi, kontekst, pliki; odczyt przez `safeParse` ze zgłoszeniem do Sentry; testy komponentu dla nowego, starego i zepsutego zapytania, satisfies **AC-18**, **AC-19**, **AC-20**, **AC-21**, **AC-26**
17. `buildAnswerChecklist` i zdania w czterech językach; testy reguły, satisfies **AC-23**
18. Nowy układ `/producer/panel/board/[id]` z kolumną (przycisk oferty, lista, ostrzeżenie o kraju), na telefonie kolumna nad treścią, satisfies **AC-22**
19. Admin `/internal/large-orders/[id]` na `RequestBrief` plus dzisiejsze sekcje; etykieta rodziny z podkategorią na tablicy, satisfies **AC-24**, **AC-25**
20. E2E: grupa dom + sauna z inspiracji i własny projekt kontenera, od kreatora po widok producenta i admina; stare zapytanie w nowym układzie; dopisanie kroków do `verify.md`, satisfies **AC-28** i całości kawałków 2 do 4
21. `/check verify`, migracje 0080 i 0081 na prod, jedno wdrożenie kawałków 2 do 4, satisfies **AC-28**

## Migration plan

**Strategy**: strangler (nowe kolumny obok starych, stare zapytania działają bez zmian).
**Phases**:
1. Kawałek 1: tylko kod plus ręczny SQL czyszczący standard w zapytaniach innych rodzin. Kolumny grupy przestają być pisane, ale zostają.
2. Kawałki 2 i 3: migracje 0080 i 0081 tylko dodają kolumny dopuszczające NULL. Stary kod działa z nimi dalej.
3. Kawałek 4: odczyt nowych kolumn u producenta i w adminie, razem z 2 i 3 w jednym wdrożeniu.
**Rollback**: kawałek 1 cofa revert commita (wyczyszczonego standardu nie przywracamy, był błędem). Kawałki 2 do 4 cofa cofnięcie wdrożenia na Vercel; dodane kolumny zostają i są ignorowane, a zapytania z nimi są pełnymi zapytaniami 0070 (metraż i standard w starych kolumnach).
**Risks**: czyszczenie standardu na prodzie zmienia dopasowanie otwartych zapytań, więc nowi dopasowani producenci zobaczą je na tablicy i dostaną przypomnienia o terminie, ale nie pierwszy mail (lista z AC-6 pozwala Stanisławowi wysłać go ręcznie); warunek podkategorii nie zmienia otwartych zapytań, bo nowe kolumny są puste dla wszystkiego sprzed wdrożenia; reguła pieca przy nietypowej nazwie grupy daje brak wartości, a przy piecu na drewno opisanym samą mocą daje „elektryczny” (inwestor widzi i może poprawić).

## Consequences

**Positive**:
- Producenci saun i kontenerów przestają wypadać z dopasowania przez standard domu z tej samej inwestycji.
- Inwestor odpowiada tylko na pytania, które mają sens dla jego obiektu, i zaczyna od wartości modelu.
- Producent widzi różnice wobec swojego modelu i listę rzeczy do wyceny, więc oferty są pełniejsze i porównywalne.
- Nowe pole rodziny to zmiana schematu Zod i tekstów, bez migracji bazy.
- Admin widzi wreszcie metraż, standard i użytkowanie.

**Negative / tradeoffs**:
- Pola w jsonb nie mają ograniczeń bazy poza typem obiektu i wersją; poprawność pilnuje tylko kod (Zod przy zapisie i `safeParse` przy odczycie).
- Raport „ile zapytań o sauny z piecem na drewno” wymaga zapytania po jsonb, nie po kolumnie.
- Pola kontenerów i jacuzzi nie mają pokrycia w danych katalogu (brak `technical_specs` kontenerów, brak produktów jacuzzi), więc kolumna „W modelu” jest tam pusta, a sama lista pól może wymagać zmiany po rozmowie z pierwszym producentem.
- Reguła pieca opiera się na nazwach grup i etykietach opcji pisanych przez producentów; nowy producent z inną nazwą da „brak wartości”, a piec na drewno opisany samą marką i mocą da „elektryczny”.
- Standard modelu domu z kilkoma wariantami o różnych standardach startuje od „bez preferencji”, więc inwestor musi go wybrać sam.
- Tytuł zapytania jest prostszy niż na makiecie („5 saun · park wakacyjny · Holandia” zamiast pełnego zdania), bo pełne zdanie wymaga odmiany nazw krajów i rodzajów inwestycji w czterech językach.
- Znacznik „poza profilem” jest w komponencie, ale do czasu specu filtra nigdy się nie pokazuje.
- Pozycje z wellness-combo, kontenerem bez podkategorii i outdoor-tv nie mają wierszy rodziny; producent dowiaduje się szczegółów tylko z uwag.

**Neutral**:
- Spec 0092: AC-8 (domyślny metraż i standard), w AC-9 dziedziczenie metrażu i standardu oraz „Jak poprzednia” są zastąpione przez AC-1, AC-2, AC-9 i AC-14 tego specu. 0092 AC-7 (liczba sztuk kafelkami) już wcześniej przeszło na `NumberStepper`; ten spec to utrwala.
- Spec 0070 AC-10: reguła dopasowania dostaje warunek podkategorii (AC-8).
- Ścieżki admina („w imieniu klienta”, projekty własne 0077) zapisują `position_specs`, `site_scope` i podkategorie jako NULL.
- Nowe pole `subcategories` i `hasSiteScope` w typach zdarzeń `lib/observability/types.ts`.

## Follow-up

- [ ] Osobny `/architect`: dopasowanie jako filtr (przełącznik „Dopasowane / Wszystkie” na tablicy, oferta spoza profilu, znacznik z powodem). Otwarte: czy niedopasowany widzi pliki (dziś 0070 AC-31, `lib/db/inquiry-attachment-access.ts`), maile i przypomnienia (rekomendacja: tylko dopasowani), wyjątek `exclude` (rekomendacja: dalej ukrywa), jak `submitProjectQuote` przestaje odrzucać niedopasowanych, co admin widzi jako dopasowanych. Zmienia 0070 AC-10.
- [ ] Osobna decyzja: usunąć zapytania „w imieniu klienta” z admina (albo projekt własny ModularHub, albo inwestor sam). Ustalić, co ze starymi zapytaniami i `staff_consent_note`.
- [ ] Usunąć kolumny `project_request_group.floor_area_m2_min/max` i `completion_standard`, gdy kawałek 1 przejdzie na prodzie (migracja zwężająca).
- [ ] Sprawdzić pola kontenerów i jacuzzi z pierwszym producentem tych podkategorii; uzupełnić `technical_specs` kontenerów, żeby kolumna „W modelu” nie była pusta.
- [ ] Tłumaczenie wolnych tekstów inwestora (uwagi) przy wyświetlaniu u producenta w innym języku, osobny temat.
- [ ] Panel inwestora: czy pokazać inwestorowi jego własne wartości pozycji i „Zakres i teren” (dziś ich nie widzi po wysyłce).
- [ ] Spec 0092 i 0070: dopisać w ich statusie, które AC zastępuje ten spec (0092 AC-8, część AC-9; 0070 AC-10 uzupełnione).
- [ ] `/sync`: reguła w `AGENTS.md`, że pola pozycji zapytania żyją w `project_request.position_specs` (Zod w `lib/project-request-position-specs.ts`), a podkategoria w kolumnach, bo czyta ją dopasowanie.
