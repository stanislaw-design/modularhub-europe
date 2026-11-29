# 0093. Pola rodziny w kreatorze zapytania: uzasadnienie

## Context

Kreator `/[locale]/project-request` ze specu 0092 ma pola pisane pod dom dla każdej rodziny: domyślny metraż i standard wykończenia w informacjach ogólnych (dziedziczone przez wszystkie pozycje) i opis użytkowania mówiący o izolacji i ogrzewaniu domu. Dla saun, kontenerów i kuchni część tych pól nie ma sensu, a brakuje pól, których producent potrzebuje do wyceny (miejsca w saunie, rodzaj pieca, przyłącza w kontenerze gastronomicznym, wyposażenie kuchni).

To nie jest tylko problem wyglądu. Standard steruje dopasowaniem (`producerMatchesProjectRequestSql` w `lib/db/project-request-matching.ts`), a lista standardów jest jedna na producenta (`producer_capacity_profile.completion_standards_supported`), nie osobna dla rodziny. Inwestycja „domy pod klucz plus sauna” dziedziczy „pod klucz” do sauny, więc producenci saun, którzy w profilu mają tylko inny standard, wypadają z dopasowania. W katalogu standard ma znaczenie tylko dla domów; sauny, kontenery, kuchnie i outdoor-tv mają `katalogowy`. Na dev jest już takie zapytanie (`families=["spa-modulowe"]`, `completion_standard='pod-klucz'`, w grupie), a prod nie był sprawdzony.

Kreator zna tylko rodzinę (`CartItem.family` w `lib/request-cart.ts`), bez podkategorii, więc zapytanie o jacuzzi dopasowuje producentów saun, a o kontener gastronomiczny producentów kontenerów mieszkalnych. Dane katalogu są nierówne: sauny mają `technical_specs` z miejscami i przedsionkiem, a piec tylko jako grupę opcji o dowolnej nazwie („Piec”, „Piec w saunie”); kontenery mają `technical_specs = NULL` we wszystkich opublikowanych produktach; jacuzzi nie ma żadnego produktu. Producent widzi dziś metraż, standard i użytkowanie w szczególe zapytania, admin ich nie widzi, a maile, PDF i formularz oferty ich nie czytają.

Spec 0092 jest zbudowany (cztery kawałki) i czeka na `/check verify`. Każda zmiana kreatora trafia w działający proces na produkcji, w którym zapytanie musi być pełne bez grupy (kopia danych ogólnych w każdym `project_request`) i w którym jedna funkcja dopasowania steruje tablicą, ofertą, mailami i adminem.

## Options considered

### Option 1: jeden dokument jsonb na zapytanie, podkategoria w kolumnach

`project_request.position_specs` jsonb z wartościami inwestora i kopią wartości modelu, kształt pilnowany przez Zod według rodzaju pozycji (ten sam wzorzec co `product.technical_specs` w `lib/product-technical-specs.ts`). Podkategoria w prawdziwych kolumnach `spa_subcategory` i `container_subcategory` (enumy jak w `product`) z warunkiem zgodności z rodziną, bo czyta ją dopasowanie. Metraż i standard zostają w dzisiejszych kolumnach.

**Pros**:
- Trzy kolumny zamiast kilkudziesięciu; nowe pole to zmiana schematu Zod i tekstów, bez migracji.
- Wzorzec znany w projekcie (`technical_specs`), z gotową praktyką walidacji przy zapisie i odczycie.
- Kopia modelu naturalnie siedzi obok wartości inwestora w jednym dokumencie.
- To, co czyta SQL (podkategoria, metraż, standard), jest w kolumnach z ograniczeniami bazy.

**Cons**:
- Baza nie pilnuje kształtu pól; błąd w kodzie może zapisać zły dokument (łagodzi to `safeParse` przy odczycie).
- Raporty po polach rodziny wymagają zapytań po jsonb.

### Option 2: osobna kolumna na każde pole

Każde pole rodziny (`sauna_seats`, `sauna_heater`, `container_connections`, …) jako kolumna `project_request` z `CHECK` zgodności z rodziną.

**Pros**:
- Baza pilnuje typów i wartości każdego pola.
- Proste raporty i filtry SQL.

**Cons**:
- Około 25 kolumn, z których każde zapytanie używa kilku; tabela, którą czyta cały proces 0070, puchnie.
- Każde nowe pole albo zmiana listy wartości to migracja i nowy `CHECK`.
- Kopia modelu podwaja liczbę kolumn albo wymaga osobnego miejsca.

### Option 3: osobna tabela na rodzinę

`project_request_sauna_specs`, `project_request_container_specs` itd., jeden do jednego z `project_request`.

**Pros**:
- Czyste typy i ograniczenia per rodzina, bez pustych kolumn w głównej tabeli.

**Cons**:
- Siedem tabel, siedem złączeń w każdym widoku i w wysyłce w jednym `db.batch`.
- Zapytanie przestaje być jednym wierszem, a 0092 opiera się na tym, że zapytanie jest pełne samo w sobie.
- Najwięcej kodu i migracji dla pól, których kształt i tak może się zmienić po pierwszym producencie kontenerów.

## Rationale

Pola rodziny są dziś daleko od stabilnych: kontenery i jacuzzi nie mają danych w katalogu, a lista pól ma zostać sprawdzona z pierwszym producentem. Przy takiej niepewności koszt zmiany decyduje, a w Option 1 zmiana to schemat Zod i teksty, w Option 2 i 3 migracja. Pola rodziny nie wchodzą do dopasowania ani do żadnej logiki SQL (świadoma decyzja Stanisława), więc ograniczenia bazy na nich nic nie chronią poza tym, co Zod i tak pilnuje przy zapisie. To, co SQL czyta, czyli podkategoria, metraż i standard, jest w kolumnach z `CHECK`. Ten sam podział (kolumny dla tego, co filtruje SQL, jsonb dla opisu) projekt stosuje już w `product` i działa.

Kopia wartości modelu przy wysyłce (`position_specs.model`) jest konieczna, bo produkty w katalogu się zmieniają (ceny, opcje, importy od nowa), a znaczniki „zmiana” i „wymaganie” u producenta muszą pokazywać to samo przez cały przetarg. Serwer czyta wartości modelu z bazy, tak samo jak 0092 AC-15 czyta nazwę i zdjęcie inspiracji, żeby przeglądarka nie mogła wpisać producentowi fałszywego „W modelu”.

Kawałek 1 idzie osobno i od razu, bo usuwa błąd dopasowania na produkcji bez migracji, a kawałki 2 do 4 razem, bo pola, które inwestor wypełnia, a producent nie widzi, byłyby gorsze niż brak pól. „Dopasowanie jako filtr” zostało wyjęte do osobnego specu: zmienia 0070 AC-10 i dostęp do plików (AC-31), ma pięć otwartych pytań i nie zależy od pól rodziny.

Decyzje szczegółowe:
- **Reguła pieca po tekście** zamiast nowego pola w produkcie: działa na danych wszystkich pięciu producentów saun w dev bez migracji danych. Przy braku grupy albo opcji domyślnej daje brak wartości; jedyny znany przypadek złej wartości (piec na drewno opisany samą mocą) inwestor widzi w kreatorze i może poprawić.
- **Standard modelu domu z wariantów**: domy niosą standard w `product_variant.completion_standard` (kilka na dom), a `product.completion_standard` jest zwykle pusty. Jeden wspólny standard wariantów jest wartością modelu; przy kilku różnych model nie ma jednej wartości, więc brak.
- **Dopisek „z modelu” liczony z porównania**, bez zapisu zmienionych kluczy w szkicu: mniej stanu, a wpisanie z powrotem wartości modelu daje „z modelu”. Druga możliwość (typ pieca w `technical_specs` sauny) jest dokładniejsza, ale wymaga zmiany importów i uzupełnienia 50 produktów.
- **Podkategoria wymagana** przy własnym projekcie Spa i Kontener: bez niej nie wiadomo, które wiersze pokazać, a dopasowanie po samej rodzinie łączy producentów saun z jacuzzi.
- **Wartości modelu z akcji `getInspirationModels`**, nie z koszyka: koszyk w `localStorage` może mieć 30 dni, a stare wpisy nie mają podkategorii. Druga możliwość (dopisać wartości do `CartItem` przy „Dodaj do zapytania”) jest szybsza, ale daje nieaktualne dane i wymaga zmiany każdego przycisku.
- **Tytuł zapytania z kropkami** („5 saun · park wakacyjny · Holandia”) zamiast pełnego zdania z makiety: pełne zdanie wymaga odmiany sześciu krajów i wszystkich rodzajów inwestycji przez przypadki w czterech językach. Liczba mnoga rzeczownika (ICU plural) zostaje, bo jest tania.
- **Pusta lista znaczy brak klucza**: jedno znaczenie „bez preferencji” upraszcza porównanie z modelem i regułę listy „Na co odpowiedzieć”.
- **Ścieżki admina bez pól rodziny**: Stanisław chce w przyszłości usunąć zapytania „w imieniu klienta”, więc nie warto ich teraz rozbudowywać.
- **Standard i metraż zerowane przez serwer**, nie odrzucane: stare szkice i stare wersje strony w otwartych kartach nie dostają błędu, a wynik w bazie jest poprawny.
