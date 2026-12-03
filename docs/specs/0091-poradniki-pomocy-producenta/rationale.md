# 0091. Rationale: poradniki krok po kroku i wyszukiwarka w Pomocy

## Context

Pomoc producenta (spec 0087 AC-15) to dziś lista ośmiu pytań FAQ, blok „Coś nie działa?” i formularz zgłoszenia. Odpowiedzi w FAQ mówią „co”, ale nie „gdzie kliknąć”. Profil firmy jest rozbity na dwa ekrany, do których prowadzą różne drogi: **Ustawienia firmy** są w menu konta na dole paska (łatwo przeoczyć), a **Moce produkcyjne** to pozycja w pasku z formularzem na kilkanaście pól i osobnym przyciskiem „Wyślij do weryfikacji”. Oferta na projekt ModularHub to okno z formularzem w czterech sekcjach i wymaganymi polami, które łatwo pominąć.

Właściciel produktu chce, żeby producent mógł przejść te dwie czynności samodzielnie, z instrukcją „kliknij tutaj” i prawdziwymi zrzutami. Zrzuty muszą odpowiadać panelowi, który zmienia się często (specy 0088 i 0089 przebudowały pasek i pulpit w ostatnich dniach). Zrzuty robione ręcznie szybko by się zestarzały i nie ma kto ich regularnie poprawiać.

Ograniczenia: zespół jest mały, panel ma cztery języki, ale treść poradników na start ma być tylko po polsku, a zrzuty są publicznie dostępnymi plikami, więc nie mogą pokazywać prawdziwych danych.

## Options considered

### Option 1: dane w kodzie, zrzuty ze skryptu, wyszukiwanie w przeglądarce

Treść jako typowany moduł TypeScript, zrzuty generowane skryptem Playwright na bazie dev z wpalonymi znacznikami, filtrowanie w komponencie klienckim.

**Pros**:
- Zrzuty i znaczniki odświeża jedno polecenie, a znaczniki zawsze trafiają w prawdziwy przycisk.
- Skrypt pada, gdy przycisk zniknie, więc wykrywa rozjazd z panelem.
- Bez zmian w bazie, bez nowych usług, wyszukiwanie natychmiastowe.

**Cons**:
- Odświeżenie trzeba uruchomić ręcznie, a poprawka tekstu wymaga wdrożenia.

### Option 2: zrzuty robione ręcznie, znaczniki rysowane przez stronę

Czyste zrzuty zrobione raz ręcznie, numerki nakładane przez stronę według zapisanych współrzędnych.

**Pros**:
- Najszybciej na start, bez skryptu.

**Cons**:
- Każda zmiana panelu wymaga ręcznej pracy przy zrzutach i współrzędnych, więc poradniki szybko kłamią.

### Option 3: treść w bazie z edycją w panelu admina

Poradniki jako wiersze w bazie, zrzuty wgrywane przez admina do R2.

**Pros**:
- Zespół poprawia tekst bez wdrożenia.

**Cons**:
- Nowe tabele, ekran admina i wgrywanie plików dla dwóch poradników. Zrzuty i tak trzeba robić ręcznie.

### Option 4: wideo zamiast zrzutów

Krótkie nagrania ekranu dla każdego poradnika.

**Pros**:
- Pokazuje ruch i kolejność najbardziej naturalnie.

**Cons**:
- Najtrudniej odświeżyć, nie da się przeszukać ani przeskoczyć do kroku, ciężkie pliki.

## Rationale

Najważniejsza siła to szybko zmieniający się panel przy małym zespole. Option 2 i Option 4 przegrywają, bo każda zmiana panelu oznacza ręczną pracę, która w praktyce nie zostanie zrobiona. Option 1 zamienia tę pracę na jedno polecenie i dodatkowo wykrywa rozjazd (skrypt nie znajdzie przycisku). Option 3 rozwiązuje problem, którego jeszcze nie ma (częste poprawki tekstu), kosztem tabel i ekranu admina dla dwóch poradników. Zostaje jako Follow-up.

Zrzuty tylko w ciemnym motywie i tylko desktop to świadome uproszczenie właściciela produktu (połowa plików i pracy). Poradnik oferty dotyczy projektu ModularHub (warianty), bo to dziś główna droga, którą zespół prowadzi producentów, i taki projekt producent widzi także przed weryfikacją mocy produkcyjnych (spec 0077 AC-9).

Decyzje podjęte przy pisaniu (zalecenia, nie pytania):
- **Treść w module TS, nie w `messages/*.json`.** Tylko pl na start. W `messages` brakujące klucze en, de i nl pokazałyby surowe ścieżki, a moduł daje jawny zapas `pl` z notką. Drugie miejsce: klucze w `messages` z kopią polskiego tekstu w innych językach (myląca, bo udaje tłumaczenie).
- **Znaczniki wstrzykiwane do strony przed zdjęciem, nie dorysowywane na obrazie po fakcie.** Pozycja pochodzi z prawdziwego elementu, a przy okazji działa jak test. Drugie miejsce: dorysowanie biblioteką graficzną (`sharp`) według `boundingBox`, co dodaje zależność bez zysku.
- **Pliki w `public/help/`, nie w R2.** Są częścią wydania, wersjonowane razem z kodem, który opisują. Drugie miejsce: R2 (dev i prod dzielą bucket, ale pliki nie wersjonowałyby się z kodem).
- **Powiększenie w `Dialog` z Headless UI**, już używanym w panelu (np. `QuoteFormModal`). Drugie miejsce: link do pliku w nowej karcie (prościej, ale wyrywa z poradnika).
- **Jedno zdarzenie analityczne `help_tutorial_opened`** ze źródłem wejścia, żeby wiedzieć, czy poradniki są używane i skąd. Bez treści wyszukiwania (zbędne dane, ryzyko wpisania danych osobowych).
