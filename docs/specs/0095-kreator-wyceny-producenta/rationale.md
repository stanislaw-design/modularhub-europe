# 0095. Uzasadnienie: kreator wyceny producenta ze szkicem na serwerze

## Context

Producent składa ofertę na zapytanie ModularProjects albo zapytanie o produkt w jednym formularzu (`components/producent/QuoteForm.tsx`) otwieranym w oknie (`QuoteFormModal`). Formularz ma pięć sekcji i kilkanaście pól, z czego część wymaganych, a lista braków stoi dopiero na samym dole nad przyciskiem. W oknie o wysokości 92% ekranu producent przewija długą kolumnę i nie widzi naraz ani postępu, ani szczegółów zapytania, które wycenia.

Zamknięcie okna kasuje wszystko, co wpisano. Wycena dużego zapytania to często praca na kilka podejść (trzeba policzyć transport, zapytać o termin w produkcji), więc producent albo kończy wszystko za jednym razem, albo zaczyna od nowa. Dodatkowo poprawka oferty na tablicy otwiera pusty formularz, a tylko poprawka wariantu (spec 0077) startuje z poprzednich danych.

Część pól jest myląca bez kontekstu: netto czy brutto, cena całkowita czy za sztukę, jaki VAT przy dostawie do innego kraju, co znaczy „do późniejszej wyceny” w logistyce, czym różni się czas realizacji od okna dostawy. Dziś jedyną pomocą jest jedno zdanie pod sekcją ceny.

Wielu producentów ma już gotową ofertę w swoim PDF i woli wysłać ją mailem, zamiast przepisywać do formularza. ModularHub i tak przegląda każdą ofertę ręcznie przed publikacją (bramka `published_to_client_at`), więc oferty z maili trafiają do zapytania ręcznie albo wcale. Ograniczenia techniczne: `project_quote.total_price_cents` jest NOT NULL i dodatnie, wiele odczytów zakłada, że każdy wiersz `project_quote` to wysłana oferta z ceną (liczniki, status `quoted`, przypomnienia, widok inwestora), PDF oferty można dziś wgrać dopiero po utworzeniu wiersza oferty (klucz obcy w `upload_intent` i `document`), a sterownik `neon-http` nie ma transakcji interaktywnych (tylko `db.batch`).

## Options considered

### Option 1: osobna strona kreatora, osobna tabela szkiców, oferta `pdf_only` z wgraniem przed utworzeniem

Kreator na własnym adresie, szkic w nowej tabeli `project_quote_draft` z wpisanymi tekstami w `jsonb`, usuwany przy wysyłce (w tym samym batchu), przy zamknięciu zapytania (trigger) i po terminie (cron). Oferta „sam PDF” to nowy rodzaj `kind = 'pdf_only'` w `project_quote` z pustą ceną, a plik jest wgrywany przez nowy cel `upload_intent` przypięty do zapytania i wysyłany jednym kliknięciem razem z ofertą.

**Pros**:
- `project_quote` dalej znaczy „wysłana oferta”, więc żaden obecny odczyt nie musi odfiltrowywać szkiców.
- Szkic może przechować niepoprawne wpisy (np. „ok. 1 mln”), czego kolumny `project_quote` z typami i CHECK nie pozwalają.
- Oferta PDF i jej plik powstają razem albo wcale.
- Własny adres pozwala wrócić do szkicu z listy, odświeżyć stronę i mieć obok kolumnę z zapytaniem.

**Cons**:
- Nowa tabela, dwa triggery, kilka akcji i dwie strony do utrzymania.
- Lista statusów „przyjmuje oferty” pojawia się też w SQL triggera.
- Brak ceny w ofertach `pdf_only` rozlewa się na około 12 miejsc odczytu.

### Option 2: status `draft` w `project_quote`

Szkic to zwykły wiersz oferty ze statusem `draft`, a wysyłka zmienia status na `active`.

**Pros**:
- Jedna tabela, brak kopiowania danych przy wysyłce.
- PDF mógłby być wgrany od razu do szkicu, bo wiersz oferty już istnieje.

**Cons**:
- Trzeba poluzować NOT NULL i CHECK na cenie dla wszystkich ofert oraz dopisać `status <> 'draft'` w kilkudziesięciu zapytaniach. Jedno pominięte miejsce pokazuje szkic inwestorowi albo liczy go jako ofertę.
- Kolumny z typami nie przechowają niepoprawnych wpisów, więc szkic gubiłby część tego, co producent wpisał.
- Unikalny indeks „jedna aktywna oferta na parę” musiałby rozróżniać szkic poprawki od aktywnej wersji.

### Option 3: szkic w przeglądarce (`localStorage`)

Formularz zapisuje się w pamięci przeglądarki, bez zmian w bazie.

**Pros**:
- Zero migracji, najszybsze do zbudowania.

**Cons**:
- Nie działa na innym urządzeniu ani u drugiej osoby z firmy.
- Znika po wyczyszczeniu przeglądarki, a admin nie widzi rozpoczętych wycen.
- Odrzucone przez Stanisława w rozmowie projektowej.

### Option 4: większy modal z krokami zamiast osobnej strony

Zostaje okno, w środku pojawiają się kroki.

**Pros**:
- Najmniejsza zmiana w stronach zapytania.

**Cons**:
- Brak miejsca na kolumnę z zapytaniem, brak adresu do powrotu i odświeżenie strony zamyka kreator.
- Odrzucone przez Stanisława na rzecz osobnej strony.

## Rationale

Najważniejszą siłą jest to, że `project_quote` jest dziś czytane w wielu miejscach z założeniem „ten wiersz to oferta, którą widzi ModularHub i, po publikacji, inwestor”. Dodanie tam szkiców (Option 2) zamienia każde z tych miejsc w potencjalny wyciek niedokończonej ceny do inwestora albo w błędny licznik. Osobna tabela izoluje ryzyko: stare odczyty jej nie znają, więc nie mogą jej źle odczytać. Przy okazji przechowuje dokładnie to, co wpisano, łącznie z błędnymi formatami, czego oczekuje producent wracający do szkicu.

Usuwanie szkicu przy zamknięciu zapytania robi trigger, a nie kod akcji. Zapytanie zamykają dziś co najmniej cztery ścieżki (admin, klient, wybór oferty, anulowanie grupy, projekt własny), a spec 0094 właśnie dokłada kolejne statusy. Trigger obejmuje też przyszłe ścieżki bez pamiętania o nim, tak jak wzorzec triggerów z migracji 0083. Upływ terminu nie jest zapisem, więc tam konieczne są dwie rzeczy: filtr w odczytach (żeby producent nie zobaczył martwego szkicu ani chwili) i istniejący cron do fizycznego usunięcia. Nowej infrastruktury nie dokładamy.

Przy ścieżce „sam PDF” Stanisław świadomie wybrał „na razie sam PDF” zamiast przepisywania pól przez admina. ModularHub i tak przegląda każdą ofertę ręcznie, a celem jest przeniesienie ofert z maili do panelu. Rodzaj `kind` zamiast pustych pól bez oznaczenia daje dwie gwarancje w bazie: oferta z formularza zawsze ma cenę, a oferta PDF zawsze ma plik. Plik jest wgrywany przed utworzeniem oferty, bo przy dzisiejszej kolejności (najpierw oferta, potem PDF) nieudane wgranie zostawiłoby pustą ofertę widoczną dla admina. `db.batch` na `neon-http` wystarcza, żeby oferta, dokument i zużycie wgrania zapisały się razem. Runner up to wymaganie samej ceny obok PDF: dałoby porównywalność, ale dokłada tarcie, którego Stanisław chce teraz uniknąć. Pole `kind` w analityce pozwoli zdecydować o tym na danych.

Poprawki po krytyce drugiego modelu (2026-12-01):
- **Klucz szkicu.** Szkic jest kluczowany znormalizowaną nazwą wariantu, a nie identyfikatorem oferty. Kod rozpoznaje „ten sam wariant” po nazwie (`project_quote_active_per_request_producer`, zastępowanie w `submitProjectQuote`), a każda wysłana wersja ma nowy identyfikator. Klucz po identyfikatorze rozjeżdżał się z regułą zastępowania i kolidował przy przepinaniu szkicu. Identyfikator wersji zostaje tylko jako informacja (`base_quote_id`), bez unikalności.
- **Wykrywanie konfliktu.** Zamiast porównania `updated_at` (Postgres trzyma mikrosekundy, a JavaScript milisekundy) jest licznik `revision`.
- **Usuwanie szkicu przy wysyłce.** Wszystkie kroki batcha zależne od powstania oferty mają warunek `EXISTS`, bo odrzucony INSERT nie przerywa batcha.
- **Ścieżka PDF.** Wysyłka jest jednym kliknięciem (wgranie i oferta razem), bo wgranie wygasa po 15 minutach, a cron sprząta tymczasowe pliki po godzinie.
- **PDF przy poprawce.** Plik jest kopiowany, a nie współdzielony.
- **Cron po terminie.** Czeka tydzień, bo admin może przedłużyć termin.

Rozważony prostszy wariant bez triggerów (sam filtr w odczytach plus sprzątanie zamkniętych) został odrzucony, bo Stanisław wybrał usuwanie od razu przy zamknięciu. Triggery obejmują wszystkie obecne ścieżki zamknięcia, co potwierdził przegląd kodu.

Drobne decyzje rozstrzygnięte w specu (runner up w nawiasie): numer kroku w adresie `?step`, bo odświeżenie ma zostać na kroku (stan tylko w React). Konflikt dwóch kart przez porównanie `updated_at` i komunikat (ostatni zapis wygrywa po cichu). Autozapis 3 sekundy po ostatniej zmianie (zapis przy każdym znaku). `InfoTip` jako nowy prymityw w `components/ui` na pozycjonowaniu Headless UI, z trybem zależnym od `(hover: hover) and (pointer: fine)` (osobne komponenty dla desktopu i telefonu). PDF wybierany w kroku 5, nie w szkicu (przechowywanie pliku przy szkicu z nowym kluczem obcym i sprzątaniem porzuconych plików).
