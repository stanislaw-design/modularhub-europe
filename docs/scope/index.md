# Scope: ModularHub Europe

ModularHub Europe pomaga inwestorowi (deweloperowi, operatorowi resortu, parku wakacyjnego lub hotelu, firmie potrzebującej zakwaterowania pracowników albo biur) opisać, jak ma wyglądać jego inwestycja, i zbiera dla niego porównywalne oferty od zweryfikowanych producentów w ramach usługi ModularProjects.

**Kierunek nadrzędny:** [kierunek-inwestycje.md](kierunek-inwestycje.md), zatwierdzony 2026-11-23. Gdy opis epiki, funkcja albo spec zakłada klienta indywidualnego kupującego jeden dom z katalogu, wygrywa ten dokument. Obie epiki poniżej powstały przed tym kierunkiem; sprzeczne z nim miejsca mają adnotację „⚠️ Kierunek 2026-11-23”, a nieaktualne specy status `Superseded` lub `Partially superseded`.

Zakres jest podzielony na dwie epiki, po jednej na etap budowy.

## At a glance

| Epika | Zakres | Status |
|---|---|---|
| [Prototyp (Facade)](prototyp.md) | Klikalny interfejs klienta i producenta na danych przykładowych, na realnym brandingu | 11 done, 5 in progress, 1 planned, 1 dropped (18 funkcji) |
| [Produkcja](produkcja.md) | Prawdziwe zaplecze (konta, baza danych, płatności, pliki, silnik zgodności, transport, rodziny produktów) i utwardzenie produkcyjne (RODO, bezpieczeństwo, wydajność, SEO, CI/CD) | 4 done, 6 in progress, 16 planned (26 funkcji) |

## Legend

**Status**: `planned` do `in progress` do `done`, plus `existing` (sprzed workflow) i `dropped` (wypadło z zakresu, zachowane dla historii). Pełna definicja cyklu życia funkcji jest w Legend każdej epiki.

**Kolejność budowy**: najpierw dokończenie epiki Prototyp (fundament UI i wzorce, na których stoi Produkcja), potem epika Produkcja w swojej własnej kolejności (Foundations, potem sloty, potem utwardzenie przed startem), zapisanej w [produkcja.md](produkcja.md). Wewnątrz Produkcji priorytet jest dziś (2026-09-02) na stronie klienta: po fundamentach idzie najpierw dane producenta na realnym zapleczu zasiane ręcznie plus dopracowanie klienta (Slice 1–2), a dopiero potem dawna kolejność automatyzacji strony producenta (oferty, płatności, pliki, zgodność, transport, realizacja, powiadomienia, panel admina, weryfikacja firmy), bo pierwsze oferty i tak robi ręcznie zamawiający, a to klienta oglądają dziś inwestorzy. Od 2026-11-23 kolejność dalszych prac wyznaczają „Kolejne etapy” w [kierunek-inwestycje.md](kierunek-inwestycje.md).
