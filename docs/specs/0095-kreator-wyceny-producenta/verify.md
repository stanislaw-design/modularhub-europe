# Verify: Kreator wyceny producenta · spec 0095 · updated 2026-12-01

_Steps derived from spec 0095 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual: ścieżka „sam PDF”, oferta bez ceny, analityka (kroki 9-11)

- [ ] Nowa oferta bez szkicu: wejście na `/producer/panel/board/[id]/quote` pokazuje dwie karty; „Wypełnij formularz” otwiera krok 1 z `?step=1`, odświeżenie zostaje w kreatorze → AC-22
- [ ] Link „Wolę wysłać sam PDF” w stopce kroku 1 wraca do wyboru, a po „Zapisz i dokończ później” szkic dalej istnieje i otwiera się od razu w kroku (bez wyboru) → AC-22
- [ ] „Sam PDF”: bez pliku przycisk „Wyślij ofertę PDF” nieaktywny; plik inny niż PDF albo ponad 20 MB daje czytelny błąd → AC-23
- [ ] Wybór pliku i jedno kliknięcie: pasek postępu, ekran „Wycena wysłana”; w bazie oferta `kind = 'pdf_only'` bez ceny, jeden `document` pod `quote-pdfs/…`, `upload_intent.consumed_at` ustawione, zapytanie `quoted`, szkic usunięty → AC-24, AC-25, AC-12
- [ ] Projekt własny: nowy wariant bez nazwy pokazuje błąd; poprawka wariantu ma nazwę tylko do odczytu i zastępuje tylko ten wariant; szósty wariant daje komunikat o limicie → AC-23, AC-9
- [ ] Termin mija (albo oferta zostaje opublikowana) przy otwartym ekranie PDF: wysyłka nie tworzy oferty, nie zostawia pliku, pokazuje powód → AC-24
- [ ] Cudze `intentId` albo `intentId` z innego zapytania w `submitPdfOnlyQuote` daje `no_access` → AC-24
- [ ] Rozpoczęte wgrania oferty PDF nie zajmują limitu załączników zapytania u inwestora → AC-24
- [ ] Admin: lista ofert i karta pokazują „Cena w PDF” bez „netto” i „do późniejszej wyceny”; porównanie 0077 ma „w PDF” w polach formularza; pobranie działa; publikacja jak zwykle → AC-26
- [ ] Inwestor po publikacji: porównanie jednej oferty `form` i jednej `pdf_only` pokazuje „Szczegóły w PDF” i plik, nigdzie „0 EUR” → AC-26
- [ ] Miękko usunięty `document` oferty `pdf_only`: widoki pokazują „Plik niedostępny, skontaktuj się z ModularHub” → AC-26
- [ ] „Moje wyceny” i panel wariantów pokazują „Cena w PDF” z pobraniem; mail do zespołu ma „Oferta w PDF” → AC-25, AC-26
- [ ] Poprawka `pdf_only`: ekran wyboru; formularz startuje z pustymi polami → AC-10, AC-27
- [ ] Krok 5 przy poprawce `pdf_only`: domyślnie stary plik zostaje, nowa wersja ma własny `r2_key`; „Usuń plik” wysyła bez pliku; inny plik zastępuje; „Przywróć poprzedni plik” wraca → AC-27
- [ ] PostHog (staging): `quote_wizard_started`, `quote_draft_saved` (tylko pierwszy zapis), `quote_wizard_step_viewed`, `project_quote_submitted` z `source`, `isRevision`, `fromDraft`, `kind`; bez kwot i treści → AC-28

## UI / manual: kroki 1-8

- [ ] Wypełnij krok 1, przejdź do kroku 3, zamknij kartę, wróć w innej przeglądarce: krok 3 z danymi; wyślij: oferta jak z dawnego formularza, szkic usunięty → AC-2, AC-7, AC-8, AC-12
- [ ] Pasek kroków, lista braków, krok 5 z kartami, kolumna zapytania, widok na telefonie → AC-3 do AC-6
- [ ] Dwie karty: `conflict` i `gone`; nowa wersja oferty daje ostrzeżenie z dwoma wyjściami; wyjście z niezapisaną zmianą ostrzega → AC-11, AC-20, AC-21
- [ ] Zamknięcie zapytania przy otwartym kreatorze: następny zapis przełącza w tryb tylko do odczytu → AC-14, AC-15
- [ ] Szkice w „Moich wycenach”, na stronach zapytań i w panelu wariantów; blok „W trakcie wyceny” u admina → AC-16, AC-17
- [ ] Dymki ⓘ: Tab pokazuje, Esc zamyka i wraca fokus, na dotyku stuknięcie → AC-19

## Krok 12: sprzątanie i regresja (zrobione 2026-12-01)

- [x] `QuoteForm`, `QuoteFormModal` i `QuoteForm.test.tsx` usunięte, nieużywane klucze `QuoteForm.close`, `submittedMessage`, `heading`, `intro` usunięte we wszystkich językach
- [x] e2e przepisane na kreator: 0070 (oferta i termin, publikacja, zapytanie o produkt, cała ścieżka), 0063 (PDF), 0094 (link zamiast przycisku), wspólny pomocnik `e2e/quote-wizard-helper.ts`
- [x] Nowe e2e w `e2e/kreator-wyceny-0095.spec.ts`: szkic (zapis, powrót, wysłanie) i „sam PDF”; `components/ui/InfoTip.test.tsx` (dostępność)
- [ ] Znane, spoza 0095: `przetarg-cala-sciezka-0070` pada na kroku klienta (pozycje inwestycji zwinięte, spec 0092) i `bramka-akceptacji-0094` pierwszy test (`czeka na zatwierdzenie`); do osobnej poprawki
- [ ] Przy poprawce oferty zmienia się walidacja: data ważności z przeszłości jest blokowana już w kreatorze, więc e2e sprawdza nieaktywny przycisk zamiast błędu serwera

## Commands

- [x] `npx tsc --noEmit` czysto, `npm run build` przechodzi, `npm run check:translations` bez braków; `npm run lint` ma tylko błędy w `_docs/*/render.cjs` (spoza 0095) → AC-29
- [ ] `npm run build`, `npm run test`, `npm run check:translations` (po kroku 12) → AC-29

## Acceptance criteria coverage

Pokryte wyżej: AC-2 do AC-12, AC-14 do AC-17, AC-19 do AC-29. AC-1 (dostęp i 404), AC-13 (odrzucanie szkicu) i AC-18 (niewidoczność szkicu w licznikach) sprawdzić według sekcji „Critical test scenarios” w spec.
