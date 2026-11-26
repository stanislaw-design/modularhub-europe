# 0092. Kreator zapytania z inspiracji: uzasadnienie

## Context

Po specu 0090 ściana inspiracji niczego nie zbiera. Inwestor ogląda modele, a przycisk na stronie produktu wpisuje do uwag formularza jedną linijkę z adresem tego modelu. Kto chce zapytać o dwa modele albo o domy i saunę, musi przejść formularz kilka razy i za każdym razem wpisać ten sam teren, terminy i kontakt. Kierunek inwestycje (2026-11-23) zapowiadał „koszyk zapytania”, a Stanisław doprecyzował 2026-11-23 i 2026-11-24, że ma to być prosty, szybki kreator, a nie sztywny formularz.

Zapytanie 0070 jest dziś jednym wierszem `project_request` z jedną liczbą sztuk, jednym standardem i jedną listą rodzin. Cały przetarg jest zbudowany wokół tego wiersza: dopasowanie producentów po rodzinie, termin 14 dni, formularz oferty, podsumowanie publikowane przez admina, wybór, przypomnienia co 6 godzin i zamykanie. Pliki (`inquiry_attachment`) i tokeny wgrywania też należą do jednego zapytania. Limit trzech nierozstrzygniętych zapytań na e mail pilnuje wyzwalacz w bazie. Każde wysłanie zapytania wysyła trzy maile: do zespołu, do dopasowanych producentów i do inwestora.

Siły: producent specjalizujący się w jednej rodzinie (np. sauny) powinien wyceniać tylko swoją część, bez wpływu reszty. Inwestor powinien wpisać wspólne dane raz, ale móc coś zmienić przy konkretnym modelu (liczba, metraż, standard, terminy) i dołączyć obrazy do konkretnej wizualizacji. Strona ma wejść na produkcję w małych, odwracalnych krokach (wzór 0090). Zespół jest mały, więc przebudowa całego procesu 0070 to realny koszt i ryzyko.

Bez decyzji ściana zostaje katalogiem, z którego trudno złożyć zapytanie o więcej niż jeden model, co stoi w sprzeczności z rolą strony (każda wizyta kończy się jednym zapytaniem ModularProjects).

## Options considered

### Option 1: Grupa nad niezmienionymi zapytaniami 0070 (koszyk w przeglądarce, kopia danych)

Każda pozycja kreatora to zwykłe zapytanie `project_request` z pełną kopią danych ogólnych i nadpisaniami pozycji. Nowa tabela grupy trzyma oryginał danych ogólnych, łączy zapytania z jednego przejścia i jest rodzicem plików wspólnych. Maile przy wysyłce są zbiorcze. Koszyk żyje w `localStorage`.

**Pros**:
- Dopasowanie, oferty, podsumowanie, wybór, przypomnienia i zamykanie działają bez zmian.
- Każdą pozycję można rozstrzygnąć, zamknąć albo wznowić osobno.
- Migracja tylko dodaje kolumny i tabelę; cofnięcie kodu nie wymaga cofania bazy.

**Cons**:
- Dane ogólne są w N kopiach; zmiana po wysłaniu nie ma jednego miejsca.
- Producent pasujący do dwóch pozycji widzi dwa osobne zapytania o ten sam teren (łagodzone jednym mailem).
- Więcej podsumowań do przygotowania przez admina.

### Option 2: Jedno zapytanie z pozycjami w środku

Zapytanie dostaje tabelę pozycji, a oferta producenta zawiera cenę per pozycja. Producent widzi całą inwestycję i wycenia pozycje, które umie zrobić.

**Pros**:
- Jedno źródło danych ogólnych i jeden termin.
- Producent widzi pełny obraz inwestycji.

**Cons**:
- Przebudowa formularza oferty, podsumowania, wyboru (zwycięzca per pozycja), dopasowania (per pozycja) i przypomnień 0070.
- Producent jednej rodziny musi rozumieć, że może pominąć część pozycji; Stanisław uznał to za gorsze dla producentów specjalistów.
- Duża migracja istniejących zapytań i ofert.

### Option 3: Osobne zapytania bez grupy

Kreator wysyła N zapytań, ale nic ich nie łączy poza tym samym e mailem.

**Pros**:
- Najmniej kodu i zero nowej tabeli.

**Cons**:
- Inwestor dostaje N potwierdzeń, zespół i producenci N maili.
- Panel i admin nie widzą inwestycji jako całości.
- Brak miejsca na pliki wspólne; plik dodany później trzeba wgrać do każdego zapytania.

### Koszyk: gdzie żyje przed wysłaniem

Rozważone: `localStorage` (wybrane), adres strony (zgodne z zasadą z `AGENTS.md`, ale każdy link musiałby nieść koszyk, a pola kreatora się nie mieszczą), szkic w bazie z ciasteczkiem (działa między urządzeniami, ale nowa tabela, sprzątanie porzuconych szkiców i dane osobowe osób, które nic nie wysłały).

## Rationale

Option 1 trafia w obie najważniejsze siły naraz. Producent specjalista wycenia tylko swoje zapytanie, a cały przetarg 0070, który jest najcenniejszym i najlepiej przetestowanym kawałkiem systemu, zostaje nietknięty. Grupa jest cienka: daje jedno miejsce na całość (panel, admin, maile) i na pliki wspólne, a nie zmienia sposobu działania zapytań. To czyni zmianę odwracalną: migracja tylko dodaje, a każde zapytanie z grupy jest pełne bez grupy, więc nawet cofnięcie kreatora nie zostawia osieroconych danych.

Option 2 dałaby czystszy model danych, ale za cenę przebudowy wszystkiego, co w 0070 działa, w chwili, gdy strona dopiero przechodzi na inwestorów. Stanisław odrzucił ją też z powodu biznesowego: producent saun nie powinien zastanawiać się, czy brak domów wpływa na jego wycenę. Option 3 jest tańsza o jedną tabelę, ale psuje doświadczenie (lawina maili) i nie spełnia decyzji o wspólnych plikach i widoku inwestycji w panelu.

Kopia danych w każdym zapytaniu (zamiast czytania z grupy) to świadomy wybór prostoty: każde miejsce 0070, które czyta kraj, terminy czy kontakt, działa bez zmian. Koszt (brak jednego miejsca do zmiany po wysłaniu) jest dziś zerowy, bo interfejs i tak nie pozwala zmieniać zapytania po wysłaniu. Limit 15 liczony per zapytanie (a nie per grupa) to decyzja Stanisława „na razie”; jest prosty, bo wymaga zmiany jednej liczby w istniejącym wyzwalaczu.

## Decyzje Stanisława (2026-11-23 i 2026-11-24)

| Temat | Decyzja |
|---|---|
| Wejście „Szukam pomysłu” | jedno pytanie „co planujesz?”, rodziny z katalogu, potem ściana z zakładkami wybranych rodzin |
| Dodawanie | jedno kliknięcie, „W zapytaniu ✓”, ponowne kliknięcie usuwa |
| Pasek | od pierwszej inspiracji na całej stronie publicznej, połączony z paskiem filtrów |
| Forma kreatora | karty pozycji ze zdjęciem i krótkie kroki z kafelkami; najpierw informacje ogólne |
| Nadpisania | liczba, metraż, standard, uwagi, pliki oraz terminy |
| Pliki pozycji | etykieta (wnętrze, elewacja, układ, materiały, teren, inne) i krótki dopisek |
| Własny projekt | może łączyć się z inspiracjami w jednym przejściu |
| Maks. pozycji | 10 |
| Do producentów | osobne zapytanie na pozycję, spięte w grupę; producent nie widzi innych pozycji |
| Dom A i dom B | osobne zapytania wyceniane samodzielnie, bez pytania „warianty czy oba”; producent widzi zdjęcie wizualizacji |
| Limit | 15 aktywnych zapytań na e mail; przekroczenie odrzuca całą wysyłkę z komunikatem |
| Maile | jeden do inwestora, jeden do zespołu, jeden do producenta na grupę |
| Admin | lista jak dziś plus znacznik grupy |
| Panel | karta inwestycji z pozycjami; anulowanie pozycji i całości, plik wspólny, nowa pozycja |
| Termin | wspólny start, osobne terminy |
| Koszyk | w przeglądarce, 30 dni |
| Stare linki `?inspiration=` | dodają model do koszyka |
| Zdjęty model | pozycja zostaje z dopiskiem |
| Duplikat modelu | przez „Powiel” w kreatorze |
| Dane ogólne | kopia w każdym zapytaniu, oryginał w grupie |
| Właściciel grupy | bez własnego `client_id`, liczony z zapytań grupy (uproszczenie po cross checku 2026-11-24) |
| Kontakt w koszyku | tylko `sessionStorage`, nie 30 dni (po cross checku 2026-11-24) |
| Pliki wspólne | przypięte do grupy |
| Inspiracja w zapytaniu | link do produktu plus kopia nazwy i zdjęcia |
| Budżet, klasy cenowe, szacunek | następny spec |
| Wygląd | obecne UI i tokeny marki |
