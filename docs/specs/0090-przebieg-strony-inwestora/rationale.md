# 0090. Przebieg strony publicznej pod inwestora: uzasadnienie

## Context

Od 2026-11-23 strona publiczna służy inwestorom ([kierunek-inwestycje.md](../../scope/kierunek-inwestycje.md)), ale cały przebieg wciąż prowadzi klienta indywidualnego: karta wyszukiwania w hero, wyniki z cenami i producentem, porównanie, ulubione, zapytanie o 1 do 3 domów przez doradcę (spec 0048, 0066, 0084), osobne zapytanie ilościowe o model (`bulk_product_inquiry`) i osobny formularz ekranów (spec 0083). Zapytanie ModularProjects (spec 0070) wymaga dziś co najmniej 3 domów, więc inwestor z jedną willą ma drogę tylko przez ścieżkę, którą kierunek wyłącza.

Siły, które kształtują decyzję:
- Strona jest na produkcji i pokazywana inwestorom; każda zmiana musi dać się cofnąć.
- Na produkcji nie ma otwartych realnych spraw starej ścieżki (potwierdzone w rozmowie), więc nic nie trzeba przenosić.
- Strony z wartością SEO (kategorie, produkty) nie mogą zniknąć z indeksu.
- Koszyk zapytania, klasy cenowe i rodzaj obiektu to etap 3; stan pośredni musi być spójny bez nich.
- Zespół jest jednoosobowy, więc mechanizmy z dodatkowym utrzymaniem (flagi funkcji, równoległe strony) mają realny koszt.

Bez decyzji każdy nowy ekran z etapu 3 byłby budowany obok starej ścieżki, a strona dalej pokazywałaby dokładne ceny i próg „od 3 domów”.

## Options considered

### Option 1: wyłączyć i przebudować w kawałkach na tych samych adresach

Stara ścieżka znika przez przekierowania 308, ekrany z wartością SEO zmieniają treść na miejscu, pięć kolejnych wdrożeń, kod usuwany osobnym krokiem.

**Pros**: każdy kawałek mały i odwracalny; SEO zachowane; zgodne z kierunkiem od pierwszego kawałka (jedna ścieżka).
**Cons**: stan pośredni bez orientacji cenowej i bez koszyka; martwy kod do kroku porządkowego.

### Option 2: jedno wydanie razem z etapem 3

Nic nie zmienia się na produkcji, dopóki koszyk, klasy cenowe i rodzaj obiektu nie są gotowe.

**Pros**: brak stanów pośrednich, teksty pisane raz.
**Cons**: stara ścieżka i dokładne ceny zostają na stronie przez całą budowę etapu 3; jedno duże wdrożenie trudno zweryfikować i cofnąć.

### Option 3: nowy przebieg obok starego, za flagą funkcji

Nowe ekrany powstają równolegle i są włączane flagą, stare działają do przełączenia.

**Pros**: przełączenie i powrót jednym ustawieniem.
**Cons**: dwa przebiegi do utrzymania i testowania naraz; nie ma ruchu, który uzasadniałby stopniowe włączanie; zmiany to głównie usunięcia, które flaga tylko odkłada.

### Option 4: usunąć starą ścieżkę od razu

Kod, testy, trasy i tabele znikają w tym samym specu.

**Pros**: najczystsze repozytorium od razu.
**Cons**: bardzo duża zmiana (sprawy doradcze, maile, panel, admin, tabele); trudny powrót, gdyby nowy przebieg miał lukę; miesza przebudowę z porządkami.

## Rationale

Option 1 daje jedną ścieżkę już w pierwszym wdrożeniu (zniesienie progu plus przekierowania), czyli to, czego kierunek wymaga najpilniej, a jednocześnie każdy kawałek cofa jeden revert. Brak otwartych spraw usuwa jedyny powód okresu przejściowego. Option 2 zostawiałaby na stronie dokładne ceny i próg przez tygodnie. Option 3 kosztuje podwójne utrzymanie przy jednoosobowym zespole i bez ruchu do stopniowania. Option 4 jest słuszna co do celu, ale należy do osobnego kroku po etapie 3, gdy nowy przebieg jest sprawdzony.

Odstępstwo od kierunku zapisane świadomie: Stanisław zdecydował, żeby nazwa producenta na stronie produktu na razie została, choć kierunek chce ukrywać producenta, żeby chronić przed omijaniem platformy. Na kartach ściany inspiracji producenta nie ma, zgodnie z kierunkiem.

## Analiza SEO (z rozmowy 2026-11-23)

- Mapa strony zgłasza dziś m.in. `/results`, `/sauna`, `/outdoor-kitchen`, `/producers`, `/verified-manufacturers`, w czterech językach, plus wszystkie opublikowane produkty.
- `/results` nie ma własnego tytułu ani opisu (dziedziczy domyślne z układu), więc dziś prawie nic nie wnosi. Słowo w adresie ma mały wpływ na pozycję, liczą się tytuł, nagłówek, treść i linki wewnętrzne. Zmiana na `/inspiration` dałaby czytelność, nie ruch; koszt to przekierowania w czterech językach i chwilowe wahania pozycji. Decyzja: `/results` zostaje i dostaje własne metadane, filtry z `noindex`.
- `/sauna` i `/outdoor-kitchen` mają własny tytuł, canonical i `noindex` na filtrach: to jedyne indeksowane strony pod frazy kategorii. Przekierowanie do `/results` z filtrem oddałoby je do `noindex`. Decyzja: te same adresy, treść jako ściana z ustaloną rodziną.
- Usunięte adresy dostają 308 (przenosi wartość linków) i wypadają z mapy strony.
- Strona produktu bez ceny traci `Offer` w JSON-LD; bez niego Google nie pokaże ceny w wynikach, czego i tak nie chcemy.
- Dzisiejsze opisy SEO mówią starym językiem („przejrzyste ceny”, „filtruj po producencie”, „od 3 domów”); teksty robocze w tym specu, ostateczne w etapie 4.
