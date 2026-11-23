# Kierunek: strona pod inwestycje (ModularProjects)

**Data**: 2026-11-23
**Status**: Zatwierdzony (Stanisław, 2026-11-23)
**Ranga**: nadrzędny wobec starszych speców i opisów scope. Gdy spec, plik scope albo komentarz w kodzie zakłada klienta indywidualnego kupującego jeden dom z katalogu, wygrywa ten dokument. Każda zmiana tego kierunku wymaga decyzji Stanisława i aktualizacji tego pliku.

## Jednym zdaniem

ModularHub Europe pomaga inwestorowi opisać, jak ma wyglądać jego inwestycja, i zbiera dla niego porównywalne oferty od zweryfikowanych producentów. Usługa nazywa się **ModularProjects**.

## Dla kogo

- Deweloperzy.
- Operatorzy obiektów: resorty, parki wakacyjne, hotele (np. De Lek).
- Firmy z potrzebą: zakwaterowanie pracowników, biura.
- Także pojedyncze, większe zamówienie (np. willa), ale **tą samą ścieżką** co duża inwestycja, bez osobnego przepływu.

Instytucje publiczne nie są celem na start.

## Rola ModularHub

- Rozsyłamy zapytanie, zbieramy oferty, przygotowujemy podsumowanie i łączymy inwestora z wybranym producentem. Inwestor ocenia oferty handlowo i dalej działa z producentem.
- Nie jesteśmy generalnym wykonawcą. Projektu ani budowy na miejscu nie gwarantujemy; „na życzenie możemy pomóc”.
- Nie piszemy „bezpłatnie dla inwestora”: model opłat jest otwarty (patrz Otwarte).

## Marka

**ModularHub Europe** jest marką strony. **ModularProjects** to nazwa usługi (zapytanie, przetarg, realizacje) pod tą marką, nie osobna marka.

## Zasada główna: jedna ścieżka

Każda wizyta inwestora prowadzi do jednego miejsca: **zapytania ModularProjects** (proces ze spec 0070). Nie ma osobnej ścieżki zakupu pojedynczego domu ani progu „od 3 domów”. Katalog nie jest celem, tylko materiałem do pokazania wizji.

## Przebieg

```
                 Co planujesz?
 ┌──────────────────────┐  ┌───────────────────────────┐
 │ Mam projekt/rysunki  │  │ Szukam pomysłu            │
 │ → od razu zapytanie  │  │ → 3 pytania: rodzaj       │
 │   z plikami          │  │   inwestycji, liczba,     │
 │                      │  │   wielkość jednostki      │
 │                      │  │ → ściana inspiracji       │
 └──────────┬───────────┘  └────────────┬──────────────┘
            │                           │ „Dodaj do zapytania”
            ▼                           ▼
        ┌──────────────────────────────────────┐
        │ Twoje zapytanie (zawsze widoczne)    │
        │ inspiracje · liczba · kraj · metraż  │
        │ standard · terminy · budżet · pliki  │
        │ → szacunek budżetu                   │
        │ → dane kontaktowe (ostatni krok)     │
        └───────────────────┬──────────────────┘
                            ▼
              producenci składają oferty (0070)
```

- **Dwoje drzwi, jeden cel.** Realni inwestorzy przychodzą albo z gotowymi rysunkami (De Lek, Belgia 340), albo z samą potrzebą. Obie grupy kończą w tym samym zapytaniu.
- **Zapytanie działa jak koszyk**: przez całą wizytę widać pasek „Twoje zapytanie (N inspiracji)”. Odpowiedzi z pierwszych pytań przechodzą do formularza, nic nie wpisuje się dwa razy.
- **Kontakt na końcu**, po pokazaniu szacunku budżetu, nigdy przed.
- Zapytanie jest krokowe (formularz ma więcej niż 6 pól). Każde pytanie musi albo wpływać na szacunek, albo być potrzebne producentowi do wyceny.

## Wyszukiwarka = ściana inspiracji

- **Wynik to wizualizacja, nie karta techniczna.** Karta: duże zdjęcie, rodzaj obiektu, metraż, klasa cenowa z zakresem €/m², przycisk „Dodaj do zapytania”.
- **Na karcie nie pokazujemy producenta ani dokładnej ceny.** Chodzi o to, jak inwestycja ma wyglądać, a nie od kogo ją kupić (to też chroni przed omijaniem platformy).
- **Trzy filtry**, językiem inwestora:
  1. rodzaj obiektu (domek wypoczynkowy, dom całoroczny, willa, zakwaterowanie pracowników, biuro, sauna, kuchnia ogrodowa; lista do domknięcia w projekcie),
  2. wielkość (kilka przedziałów m²),
  3. styl / bryła, wąska lista ok. 6 pozycji: nowoczesna kostka, dwuspadowa/stodoła, A-frame, drewniana skandynawska, mobilna/chalet, kontener.
- **Parametry techniczne nie są filtrami** (źródło ciepła, wentylacja, klasa energetyczna, kondygnacje). W dużej inwestycji to inwestor stawia warunki, więc trafiają do zapytania jako wymagania.
- **Kraj i liczba jednostek nie zawężają inspiracji**, wpływają tylko na szacunek i na zapytanie (zgodnie ze spec 0082: kraj to informacja, nie filtr).
- **Styl to nowe pole danych.** Jednorazowe otagowanie katalogu (ok. 300 produktów): AI proponuje tag ze zdjęć i z `roof_type`, Stanisław zatwierdza. Każdy nowy import dostaje tag razem z danymi.

## Ceny

- **Klasy cenowe zamiast stawki na standard.** Dane katalogu pokazują, że cenę za m² wyznacza bardziej producent niż standard wykończenia (deweloperski: od ok. 1 040 €/m² u Logbar do ok. 2 440 €/m² u Perfect Cube; „pod klucz” bywa tańsze od „deweloperskiego”). Jedna stawka na standard myliłaby się nawet dwukrotnie.
- Każdy produkt dostaje jedną z trzech klas według swojej ceny za m². Progi startowe (do kalibracji):

  | Klasa | Zakres |
  |---|---|
  | € Ekonomiczna | ok. 800–1 200 €/m² |
  | €€ Standard | ok. 1 200–1 800 €/m² |
  | €€€ Premium | 1 800+ €/m² |

- **Zawsze zakres, nigdy jedna liczba.** Jedna liczba czyta się jak obietnica; pierwsza droższa oferta wygląda wtedy jak oszustwo.
- **Szacunek w zapytaniu**: liczba jednostek × metraż × zakres klasy wybranych inspiracji (albo klasy wskazanej przez inwestora, gdy nie wybrał inspiracji). Zawsze z dopiskiem: „bez transportu, montażu, fundamentów i przyłączy; to nie jest oferta”.
- **Kalibracja**: progi klas poprawiamy na podstawie prawdziwych ofert z przetargów 0070 (pierwszy punkt odniesienia: Budman dla De Lek, 47 700 € netto za dom 50,2 m² + taras, stan surowy zamknięty z montażem).
- **Ceny producentów nie są pokazywane inwestorowi** na stronie. Producent podaje cenę w ofercie.

## Zapytanie (brief)

Formularz 0070 ma dziś: rodzaj inwestycji, liczbę jednostek, metraż od–do, standard, okna startu i dostawy, kraj i lokalizację, uwagi, załączniki, dane kontaktowe.

Dochodzi:
- **Inspiracje**: produkty dodane ze ściany inspiracji, powiązane z zapytaniem i widoczne dla producenta.
- **Budżet**: pole **opcjonalne**, wybór z gotowych przedziałów.
- **Szacunek budżetu** liczony na żywo (patrz Ceny).

Zmienia się:
- **Standard wykończenia** zostaje w trzech poziomach (surowy zamknięty, deweloperski, pod klucz), ale **tylko jako wymaganie**, nie jako podstawa ceny. Każdy poziom dostaje jednozdaniową definicję, co obejmuje, bo bez niej oferty nie są porównywalne (polskie „pod klucz” to nie niemieckie „schlüsselfertig”).

Bez zmian (spec 0070): dopasowanie producentów według reguł, oferty widzą tylko zweryfikowani i dopasowani producenci, termin 14 dni, oferty ukryte do publikacji przez admina, podsumowanie dla inwestora.

## Czego nie robimy

- Osobnej ścieżki zakupu pojedynczego domu (dzisiejsze `/inquiry`, przepływ doradczy 0048 w roli osobnej drogi). Ścieżka jest **w 100% wyłączona** z nawigacji i przebiegu; czy usuwamy kod, rozstrzygamy przy projektowaniu przebiegu.
- Progu „od 3 domów” (spec 0037, 0070).
- Ulubionych, porównywania domów i panelu klienta w roli zakupów indywidualnych (spec 0024, 0044).
- Filtrów technicznych w wyszukiwarce (spec 0026).
- Ocen zgodności „zgodne/niezgodne” dla inwestora; wstępna ocena trafia do oferty podsumowującej (decyzja z 2026-11-05, spec 0082).
- **Liczby pasujących producentów** pokazywanej inwestorowi.
- Publicznej listy zapytań i wyboru widoczności przez inwestora.
- Dokładnych cen producentów na stronie.
- Obietnic „za darmo”, realizacji pod klucz po naszej stronie i gwarancji projektu/budowy.

## Co zostaje bez zmian

- Proces przetargu ze spec 0070 i nazwa ModularProjects ze spec 0076 (strona `/modularprojects` z realizacjami).
- Strona dla producentów `/producer` i pozyskiwanie producentów (druga strona rynku, wąskie gardło).
- Kraj jako informacja (spec 0082), sześć krajów rynku w `lib/countries.ts`.
- Cztery języki (PL/EN/DE/NL).
- Katalog produktów i rodziny (domy, sauny, kontenery, kuchnie ogrodowe, outdoor TV): zmienia się jego rola (inspiracje), nie dane.

## Ton copy

Krótko, konkretnie, z liczbami, w duchu strony `/producer` („Twoja hala. Nasze zamówienia.”). Tryb „łączymy i porównujemy”, bez obietnic realizacji i bez „za darmo”. Teksty piszemy po ustaleniu przebiegu ekranów, nie przed.

## Otwarte (nie blokują startu prac)

- Model opłat od inwestora (rozmowa z szefem). Do tego czasu copy nie mówi nic o opłatach.
- Ostateczne progi klas cenowych (po pierwszej kalibracji) i treść definicji trzech standardów.
- Ostateczna lista rodzajów obiektu i stylów.
- Usunięcie czy tylko wyłączenie kodu ścieżki indywidualnej.
- Przedziały budżetu w polu opcjonalnym.

## Kolejne etapy

1. **Sprzątanie źródeł**: nowe zdanie otwierające w `docs/scope/index.md`; specy sprzeczne z tym dokumentem dostają status `Superseded` z jednym zdaniem dlaczego (bez kasowania); jedna obowiązująca wersja wytycznych marki; przegląd wspomnień agenta. Bez zmian w kodzie.
2. **Przebieg strony** (`/architect`): które ekrany zostają, zmieniają rolę, znikają; strona główna (dziś SearchCard, PopularHomes, CompareHomesTeaser, ComplianceEngineShowcase).
3. **Silnik inspiracji i zapytania** (`/architect`): pole stylu i klasy cenowej, ściana inspiracji, koszyk zapytania, szacunek, rozszerzenie formularza 0070.
4. **Copy** dla nowych ekranów, cztery języki.
5. **Wdrożenie** w małych kawałkach, każdy z weryfikacją.

## Na czym to stoi

- Brainstorm pivotu B2B (2026-11-20/21) i rozmowa 2026-11-23.
- Dane katalogu (baza dev, 2026-11-23): mediany €/m² per producent i standard, rozrzut p10–p90 w standardzie deweloperskim ok. 1 000–2 600 €/m².
- Rynek: niemieckie domy modułowe „schlüsselfertig” 2 200–3 500 €/m² (fertighaus.de, Schwäbisch Hall); polscy producenci są wyraźnie tańsi, ale zakres usługi jest inny.
- Podobne platformy (PrefabFind, Prefabstarter, PrefabMarket, Architizer, Houzz): wszystkie celują w klienta indywidualnego i pokazują dokładne ceny; Prefabstarter ma model dwojga drzwi (własne wymagania / gotowy projekt); nikt nie obsługuje inwestorów i parków.
