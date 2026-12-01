# 0094. Bramka akceptacji zapytań przed publikacją: uzasadnienie

## Context

Po wysłaniu z kreatora grupa zapytań jest od razu aktywna (`open`). Tablica ModularProjects pokazuje ją każdemu dopasowanemu producentowi, a mail do producentów wychodzi w tej samej chwili (`notifyProducersOfNewGroup`). Admin dostaje tylko powiadomienie i może po fakcie dodać albo wykluczyć producenta wyjątkiem. Zapytanie wysyła każdy, także gość bez konta, ograniczeniem jest tylko limit 15 aktywnych na e mail.

Strona jest dla inwestorów i każda wizyta kończy się zapytaniem, więc ruch będzie rósł. Producenci to zweryfikowane firmy, którym nie chcemy wysyłać zapytań bez pokrycia. W systemie jest już jedna weryfikacja po stronie klienta: B2B (NIP i firma), zatwierdzana przez admina (0037, 0070 AC-4). Ten sygnał rozróżnia inwestora znanego od nieznanego.

Stan zapytania czytają co najmniej dziesięć miejsc: tablica i szczegół tablicy, `submitProjectQuote`, podsumowanie panelu producenta, dostęp do plików, przypomnienia, odbiorcy maili, rozmowy, panel inwestora. Każde ma własną listę statusów (`open`, `quoted`, `published`). Wyzwalacze bazy (limit 15, pliki inwestora) też znają te statusy. Nowy stan musi być bezpieczny, gdy któreś miejsce zostanie pominięte.

## Options considered

### Option 1: Nowy status `pending_review` w istniejącym enumie

Zapytanie niezweryfikowanego inwestora dostaje status `pending_review`, którego nie ma na żadnej liście producenta. Admin zatwierdza całą grupę i status zmienia się na `open`.

**Pros**:
- Zamknięty domyślnie: pominięta ścieżka producenta po prostu nie widzi zapytania, zamiast je ujawnić.
- Stan jest w jednym polu, które już istnieje i ma indeksy, filtry i etykiety.
- Zmiana statusu i terminu w jednym `UPDATE` z `RETURNING` daje idempotentne zatwierdzenie.

**Cons**:
- Trzeba rozszerzyć dwa wyzwalacze w bazie i osobną migrację dla wartości enumu.
- Enum jest dzielony z `bulk_product_inquiry`, który nowej wartości nie używa.
- Każde miejsce mapujące status na tekst musi dostać nowy przypadek.

### Option 2: Osobna flaga `approved_at` albo `published_to_producers` na zapytaniu `open`

Status zostaje `open`, a producent widzi zapytanie tylko, gdy flaga jest ustawiona.

**Pros**:
- Bez zmiany enumu i bez zmiany wyzwalaczy limitu.

**Cons**:
- Otwarte domyślnie: każda z dziesięciu ścieżek musi pamiętać o dodatkowym warunku, a pominięta ujawnia niezatwierdzone zapytanie producentowi (mail, plik, tablica).
- Dwa pola (status i flaga) mogą się rozjechać, a każda nowa ścieżka producenta jest potencjalnym wyciekiem.

### Option 3: Bramka na poziomie osobnej tabeli "kolejka zatwierdzeń"

Wysyłka zapisuje szkic w osobnej tabeli, a dopiero zatwierdzenie tworzy prawdziwe zapytania.

**Pros**:
- Zapytania w głównej tabeli są zawsze zatwierdzone, więc producent nie widzi niczego niezatwierdzonego.

**Cons**:
- Druga tabela z kopią całego kształtu zapytania (pola 0093, `position_specs`, `site_scope`, pliki), a pliki i limit 15 muszą działać na szkicu.
- Inwestor nie ma "swojego" zapytania w panelu do czasu zatwierdzenia, więc anulowanie i podgląd wymagają osobnej ścieżki.
- Największy kawałek pracy za ten sam efekt.

## Rationale

Wybrana jest opcja 1, bo największe ryzyko tej funkcji to wyciek zapytania do producenta przez ścieżkę, o której nikt nie pomyślał, a nowy status odwraca ten kierunek błędu: pominięta ścieżka nie widzi zapytania, zamiast je pokazać. Zapytanie ma już dziesięć czytelników statusu, więc opcja 2 wymagałaby dziesięciu poprawnych warunków i nie ma przy niej żadnego zabezpieczenia na przyszłość. Opcja 3 kopiuje cały model zapytania, który dopiero co urósł w 0093, i wymusza drugą ścieżkę plików i limitu.

Koszt opcji 1 jest ograniczony i znany: trzy wyzwalacze (limit 15, pliki inwestora, numeracja pozycji) w osobnej migracji, kilka mapowań statusu na tekst, które `tsc` wskaże przez `Record<Status, …>`. Kontrola krzyżowa na innym modelu wskazała pułapki, które weszły do speca: wgrywanie plików przez inwestora po wysyłce (blokady w akcjach i wyzwalaczu czytają status i tymczasowy termin), wznowienie zamkniętego zapytania jako obejście bramki (stąd `held_for_review`), wyścig dodania pozycji z zatwierdzeniem (stąd dziedziczenie stanu w wyzwalaczu pod wspólną blokadą) oraz duplikacja list statusów w około 15 miejscach (stąd dwie stałe i test strukturalny). Nowy powód zamknięcia jest zbędny: `staff_closed` z `review_note` daje to samo i nie jest wznawialny.

Zatwierdzenie całej grupy (zamiast pozycji) wynika z odpowiedzi Stanisława i z natury kreatora: inwestor opisuje jedną inwestycję, a pozycje mają wspólne informacje ogólne i wspólne pliki. Termin 14 dni od zatwierdzenia daje producentom pełny czas niezależnie od tempa admina, kosztem tymczasowej daty w `deadline_at` (NOT NULL, potrzebnej wyzwalaczowi plików), której nikt nie pokazuje. Bramka dla niezweryfikowanych, a nie dla wszystkich, kosztuje zweryfikowanego inwestora zero i ma sens biznesowy: weryfikacja B2B jest już decyzją admina o firmie.

Stanisław nie zaznaczył `addPositionToGroup` jako ścieżki z bramką, więc nie ma jej; ryzyko obejścia (dodanie pozycji do już zatwierdzonej grupy) jest opisane w Consequences i Follow-up, a pozycja dodana do grupy z oczekującymi zapytaniami czeka razem z nimi, żeby nie wyprzedziła decyzji admina.
