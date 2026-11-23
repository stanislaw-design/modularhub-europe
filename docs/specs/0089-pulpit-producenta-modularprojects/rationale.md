# 0089. Uzasadnienie: pulpit producenta wokół ModularProjects

## Context

Pulpit producenta (spec 0074) zbudowano, gdy producent dostawał trzy rodzaje pracy: pojedyncze zapytania klientów (`legacy_direct`), zapytania o produkt (`bulk_product_inquiry`) i projekty z tablicy (`project_request`). Od spec 0048 każde nowe zapytanie klienta to sprawa doradcza (`stage: "nowe"`) obsługiwana przez doradcę, a zapytań `legacy_direct` nic już nie tworzy. Blok „Wymaga Twojej reakcji” liczy więc głównie stare wiersze, a projekty z tablicy, czyli to, co producenci dziś faktycznie wyceniają, widać tylko jako jedną liczbę.

Właściciel produktu chce, żeby pulpit od razu pokazywał najnowsze projekty ModularProjects (najpierw nieotwarte) i krótką listę najważniejszych rzeczy do zrobienia. Zapytania o produkt mają na pulpit nie trafiać.

Dwie rzeczy w danych to ograniczają. „Nieotwarte” istnieje tylko dla `project_request` (tabela `project_request_view`, spec 0088, per osoba). Decyzja klienta w ModularProjects (`project_quote.status` `accepted` albo `rejected`, ustawiane przy wyborze przez `lib/large-order-connection.ts` i `lib/platform-project-actions.ts`) nie ma żadnego znacznika „producent to zobaczył”; taki znacznik (`offer.producer_decision_viewed_at`) mają tylko stare oferty.

## Options considered

### Option 1: Dopisać sekcję projektów, blok reakcji zostawić

Nad kafelkami dochodzi sekcja trzech projektów, blok z 0074 zostaje jak jest.

**Pros**: najmniej zmian, bez migracji.
**Cons**: blok dalej mówi o rzeczach, których producent nie dostaje; decyzja klienta w ModularProjects nadal jest niewidoczna; dwie listy mówią częściowo to samo.

### Option 2: Pulpit wokół ModularProjects, jedna lista akcji, kolumna „widziane” na ofercie

Sekcja trzech projektów plus lista akcji z priorytetem (wybrana oferta, termin w ciągu 3 dni, odrzucona oferta, profil zdolności), jedna kolumna `project_quote.producer_decision_viewed_at` per firma.

**Pros**: pulpit odpowiada temu, co producent robi; wynik przetargu widać w panelu; migracja addytywna i mała.
**Cons**: stare zapytania i zapytania o produkt znikają z pulpitu; migracja na produkcji musi wyprzedzić kod.

### Option 3: Jak opcja 2, ale „widziane” per osoba w osobnej tabeli

Tabela `project_quote_decision_view (quote_id, user_id)`, spójna z 0088.

**Pros**: każdy członek firmy dostaje akcję, dopóki sam nie otworzy projektu.
**Cons**: nowa tabela i wypełnienie per użytkownik; decyzja dotyczy oferty firmy, więc powiadamianie każdej osoby osobno to szum.

### Option 4: Akcja decyzji znika po 7 dniach, bez śledzenia

**Pros**: bez migracji.
**Cons**: producent, który nie zajrzy przez tydzień, nie dowie się z panelu o wygranej; akcja wisi też po tym, jak ją obejrzał.

## Rationale

Opcja 2, bo problemem nie jest brak jednej sekcji, tylko to, że pulpit opisuje przepływ, który już nie działa (Context, akapit 1). Dopisanie sekcji obok starego bloku (opcja 1) zostawiłoby dwie listy i nadal ukrywało wynik przetargu, czyli najważniejszą informację dla producenta. Kolumna na ofercie jest per firma, bo decyzja dotyczy oferty firmy i tak samo działa znacznik na starych ofertach; opcja 3 jest drugim wyborem, wartym rozważenia, gdy firmy z wieloma użytkownikami zaczną zgłaszać, że ktoś przegapił decyzję. Wypełnienie w migracji chroni przed zasypaniem pulpitu starymi decyzjami w dniu wdrożenia, tak jak zrobiło 0088.

Próg 3 dni dla terminu i limit trzech widocznych akcji wybrał właściciel produktu: trzy dni wystarczą na przygotowanie wyceny, a lista nie jest stale pełna. Kolejność (wybrana, termin, odrzucona, profil) stawia rzeczy z pieniędzmi i zegarem przed informacją i porządkami. Rozwijanie przez natywne `<details>` zamiast komponentu klienckiego, bo działa bez JavaScriptu i daje dostępność za darmo; drugim wyborem byłby mały przełącznik kliencki z `aria-expanded`, gdyby wygląd `<summary>` okazał się trudny do dopasowania.

Wspólny fragment SQL dla definicji „projektu do wyceny” zamiast kopiowania warunków, bo dziś te same warunki są już w dwóch funkcjach (`getBoardWithoutQuoteCount`, `getUnopenedBoardCount`), a ta zmiana dodałaby dwie kolejne; rozjechane liczby między kafelkiem, sekcją i menu to błąd, który użytkownik zauważy od razu.
