# Verify: poradniki krok po kroku i wyszukiwarka w Pomocy · spec 0091 · updated 2026-11-23
_Steps derived from spec 0091 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual
- [ ] Zaloguj się jako producent, otwórz `/pl/producer/panel/help` → kolejność: nagłówek i wstęp, wyszukiwarka, „Poradniki krok po kroku” (dwie karty z liczbą kroków i czasem), „Najczęstsze pytania”, „Coś nie działa?”, „Zgłoś problem”        → AC-1
- [ ] Zaloguj się jako inwestor, otwórz `/pl/panel/help` → wyszukiwarka nad FAQ, brak sekcji poradników, blok „Jak to działa” bez zmian        → AC-2
- [ ] Wpisz „oferte” → zostaje karta „Jak złożyć pierwszą ofertę”, karta profilu znika, pasujące pytania FAQ są rozwinięte; wpisz „zloz” → znajduje „złóż”; wpisz dwa słowa → muszą pasować oba        → AC-3, AC-4
- [ ] Wpisz „xyzxyz” → „Nic nie znaleźliśmy” z linkiem do formularza (`#report`), „Coś nie działa?” i „Zgłoś problem” dalej widoczne; Escape i „Wyczyść” przywracają pełny widok        → AC-4
- [ ] Włącz czytnik ekranu (albo sprawdź w DevTools) → po wpisaniu frazy region `aria-live="polite"` ogłasza liczbę wyników        → AC-4
- [ ] Wyłącz JavaScript, odśwież Pomoc → wszystkie karty i pytania widoczne        → AC-5
- [ ] Otwórz `/pl/producer/panel/help/first-offer` → link „Wróć do Pomocy”, tytuł, wstęp, spis 9 kroków z kotwicami `#krok-N`, kroki ze zrzutami, „Co dalej”, link „Coś się nie zgadza? Zgłoś problem” z `from`        → AC-6, AC-7
- [ ] Porównaj nazwy pogrubione w obu poradnikach z panelem (przyciski, pola, menu) i numery czynności ze znacznikami na zrzutach        → AC-7, AC-14, AC-15, AC-16
- [ ] Wejście na `/pl/producer/panel/help/nieznany` → 404; wejście jako inwestor → odesłanie do `/pl/panel`; bez sesji → logowanie        → AC-6
- [ ] Na telefonie (szerokość 390 px) zrzut mieści się w ekranie, klik albo Enter otwiera okno z pełnym obrazem, zamyka je przycisk, Escape i klik obok        → AC-8
- [ ] Otwórz `/en/producer/panel/help/getting-started` (też de, nl) → polski poradnik z notką „This guide is only available in Polish for now.”, napisy interfejsu w wybranym języku        → AC-9
- [ ] Strona projektu ModularHub (`/producer/panel/board/[id]`) → link „Jak złożyć ofertę? Zobacz poradnik” prowadzi do `first-offer`        → AC-17
- [ ] Pulpit producenta z nieukończonym profilem → w karcie „Dokończ profil” link „Poradnik: jak uzupełnić profil” prowadzi do `getting-started`        → AC-18
- [ ] Otwórz poradnik z linku na stronie projektu i w PostHog sprawdź zdarzenie `help_tutorial_opened` z `slug: "first-offer"`, `source: "board"`; wpisana w wyszukiwarce fraza nie występuje w żadnym zdarzeniu        → AC-20

## Commands
- [ ] `npm run help:screenshots -- getting-started` (z `next dev` na :3000 i bazą dev). Poradnik `first-offer` wysyła wariant, więc serwer mailuje wtedy do zespołu, jeśli ma RESEND_API_KEY: skrypt odmawia, dopóki `next dev` nie działa bez klucza (`$env:RESEND_API_KEY=''; npm run dev`) i nie ustawisz `$env:HELP_SCREENSHOTS_DEV_MAIL_OFF='1'` → 15 plików w `public/help/producer/<slug>/<NN>.png`, w logu „Dane tymczasowe usunięte.”        → AC-10, AC-12
- [ ] Przerwij skrypt w trakcie (Ctrl+C albo zmień nazwę przycisku w `scripts/help-screenshots.ts`, żeby krok się nie znalazł) → komunikat z nazwą kroku, brak zapisanego zrzutu bez znaczników, w bazie dev nie zostaje producent „Przykładowa Firma Modułowa” ani projekty „Resort przykładowy, 24 domki” / „Osiedle przykładowe, 12 domów”        → AC-11, AC-12
- [ ] Z `DATABASE_URL` wskazującym bazę produkcyjną skrypt odmawia startu (`assertDevOrStagingDatabase`)        → AC-12
- [ ] `npx vitest run lib/help components/support/HelpSearch.test.tsx` → przechodzą (normalizacja, dopasowanie wielu słów, istnienie plików, zapas języka, filtrowanie, stan pusty, Escape, bloki nigdy nieukryte)        → AC-3, AC-4, AC-9, AC-13
- [ ] `node --env-file=.env.local node_modules/@playwright/test/cli.js test e2e/poradniki-pomocy-0091.spec.ts` (po restarcie `next dev`, bo klucze `messages/*.json` są cache'owane) → 3 testy przechodzą        → AC-1, AC-2, AC-4, AC-6 do AC-9, AC-17, AC-18

## Known deviations from the spec (panel wins, AC-16)
- Poradnik `first-offer` ma 9 kroków zamiast 8: krok „Warunki i wyślij wycenę” rozdzielony na „Ustal warunki” i „Wyślij wycenę”, bo oba nie mieszczą się na jednym zrzucie.
- W poradniku `getting-started` przycisk dodania certyfikatu nazywa się **Dodaj certyfikat** (jest tak samo w formularzu, nie osobne **Zapisz**), zgodnie z panelem.
- AC-19 (mail powitalny): maila jeszcze nie ma w kodzie. Link `getting-started?src=email` jest zapisany w szkicu spec 0087, do dodania razem z mailem.

## Acceptance-criteria coverage
- AC-1 … Pomoc producenta (E2E, ręcznie) · AC-2 … Pomoc inwestora (E2E, ręcznie) · AC-3 … test normalizacji i HelpSearch · AC-4 … HelpSearch test, E2E, `aria-live` ręcznie · AC-5 … ręcznie bez JS, test „na starcie wszystko widoczne”
- AC-6 … E2E (podstrona, 404, inwestor) · AC-7 … E2E, nazwy ręcznie · AC-8 … E2E (okno, Escape), telefon ręcznie · AC-9 … test zapasu języka, E2E `/en`
- AC-10, AC-11, AC-12 … komendy powyżej (ręcznie, skrypt na bazie dev) · AC-13 … test istnienia plików
- AC-14, AC-15, AC-16 … porównanie z panelem ręcznie, zrzuty z prawdziwego panelu
- AC-17, AC-18 … E2E · AC-19 … odłożone do maila 0087 · AC-20 … PostHog ręcznie
