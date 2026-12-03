# 0091. Poradniki krok po kroku i wyszukiwarka w Pomocy

**Date**: 2026-11-23
**Status**: In Progress

## Summary

Pomoc w panelu producenta to dziś tylko lista pytań (FAQ) i formularz zgłoszenia. Producent nie ma nigdzie pokazane, co dokładnie kliknąć, żeby uzupełnić profil i złożyć ofertę. Ta zmiana dodaje na górze Pomocy wyszukiwarkę, pod nią dwa poradniki krok po kroku (profil firmy oraz oferta na projekt ModularHub), a dopiero niżej FAQ i resztę. Każdy krok ma prawdziwy zrzut ekranu z panelu z ponumerowanymi miejscami do kliknięcia. Zrzuty robi skrypt na bazie dev, więc po zmianie wyglądu panelu można je odświeżyć jednym poleceniem.

## Rationale

Reasoning and options: see [rationale.md](rationale.md).

## Requirements

**User stories**:
- Jako nowy producent chcę zobaczyć krok po kroku, co kliknąć, żeby poprawnie wypełnić profil firmy, żeby nie zgadywać, które pola są ważne.
- Jako producent przypisany do projektu ModularHub chcę instrukcji ze zrzutami, jak złożyć ofertę (wariant), żeby zrobić to dobrze za pierwszym razem.
- Jako producent albo inwestor chcę wpisać słowo w Pomocy i od razu zobaczyć pasujące poradniki i pytania, zamiast przewijać całą stronę.
- Jako zespół ModularHub chcę odświeżać zrzuty jednym poleceniem, żeby poradniki nie rozjechały się z panelem.

**Acceptance criteria**:

*Układ strony Pomoc*
- **AC-1**: Pomoc producenta (`/producer/panel/help`) ma w tej kolejności: nagłówek i wstęp, wyszukiwarkę, sekcję „Poradniki krok po kroku” z dwiema kartami, „Najczęstsze pytania” (FAQ), a dalej wszystko, co jest dziś (bloki ze spec 0087, m.in. „Coś nie działa?” i „Zgłoś problem”), bez zmian w treści. Karta poradnika pokazuje tytuł, jedno zdanie, o czym jest, oraz liczbę kroków i przybliżony czas (np. „6 kroków · ok. 10 min”). Cała karta jest linkiem do podstrony poradnika.
- **AC-2**: Pomoc inwestora (`/panel/help`) dostaje tę samą wyszukiwarkę nad FAQ, ale bez sekcji poradników (jest pomijana, gdy rola nie ma poradników). Reszta strony inwestora bez zmian (blok „Jak to działa” zostaje).

*Wyszukiwarka*
- **AC-3**: Wyszukiwarka działa w przeglądarce, bez zapytań do serwera, i filtruje na bieżąco podczas pisania. Przeszukuje: tytuł, opis i treść kroków poradników oraz pytania i odpowiedzi FAQ. Porównanie nie zależy od wielkości liter ani polskich znaków (wpisanie „oferte” znajduje „ofertę”, „zloz” znajduje „złóż”). Kilka słów oznacza, że każde musi wystąpić.
- **AC-4**: Przy wpisanym tekście: karty poradników, które nie pasują, znikają; pytania FAQ, które nie pasują, znikają, a pasujące są rozwinięte; nagłówek sekcji bez żadnego wyniku znika. Gdy nic nie pasuje, strona pokazuje „Nic nie znaleźliśmy” z linkiem do formularza zgłoszenia (`#report`). Przycisk „Wyczyść” (i klawisz Escape w polu) przywraca pełny widok. Liczba wyników jest ogłaszana czytnikom ekranu (`aria-live="polite"`). Bloki „Coś nie działa?” i „Zgłoś problem” nigdy nie są ukrywane.
- **AC-5**: Bez JavaScriptu (albo przed hydracją, czyli zanim strona „ożyje” w przeglądarce) strona pokazuje wszystko jak bez wpisanego tekstu. Wyszukiwarka niczego nie ukrywa na starcie.

*Podstrona poradnika*
- **AC-6**: Poradniki mają adresy `/producer/panel/help/getting-started` i `/producer/panel/help/first-offer`. Wymagają sesji producenta (`requirePanelProducerSession`, jak Pomoc), mają `noindex`. Nieznany slug daje 404.
- **AC-7**: Podstrona ma: link „Wróć do Pomocy”, tytuł, wstęp (co przygotować, ile to trwa), spis kroków z linkami do kotwic `#krok-N`, a potem kroki jeden pod drugim. Każdy krok ma numer, tytuł, instrukcję oraz zrzut ekranu. Instrukcja to ponumerowana lista czynności, a nazwy przycisków, pól i pozycji menu są pogrubione i brzmią dokładnie tak jak w panelu (z `messages/pl.json`). Numery czynności odpowiadają numerom na zrzucie. Na końcu jest blok „Co dalej” i link „Coś się nie zgadza? Zgłoś problem” do `help#report` z parametrem `from` (bieżąca ścieżka, jak w spec 0087 AC-18).
- **AC-8**: Zrzut ma `alt` opisujący, co jest na ekranie i gdzie kliknąć. Na telefonie zrzut zmniejsza się do szerokości ekranu. Kliknięcie (albo Enter) otwiera go w pełnym rozmiarze w oknie (Headless UI `Dialog`), zamykanym przyciskiem, Escape i kliknięciem obok.
- **AC-9**: Treść poradników jest po polsku. Gdy panel jest w innym języku, podstrona i karty pokazują polską treść z widoczną notką „Ten poradnik jest na razie dostępny tylko po polsku”. Napisy interfejsu (wyszukiwarka, nagłówek sekcji, „Wróć do Pomocy”, notka, „Nic nie znaleźliśmy”, przycisk powiększenia) są w pl, en, de i nl.

*Zrzuty ekranu*
- **AC-10**: Zrzuty robi skrypt `npm run help:screenshots` (Playwright) z działającego `next dev` na `localhost:3000`, w ciemnym motywie (cookie motywu ustawione na `dark`), w oknie 1440 × 900. Pliki trafiają do `public/help/producer/<slug>/<NN>.png` i są commitowane do repo. Kolejne uruchomienie nadpisuje pliki.
- **AC-11**: Przed każdym zdjęciem skrypt znajduje prawdziwe elementy (po roli i nazwie, jak w testach E2E), rysuje na nich ramkę i okrągły znacznik z numerem (wstrzykniętą nakładką w stronie) i dopiero wtedy robi zdjęcie. Gdy element nie zostanie znaleziony, skrypt kończy się błędem z nazwą kroku, zamiast zapisać zrzut bez znacznika.
- **AC-12**: Skrypt najpierw wywołuje `assertDevOrStagingDatabase()`, potem zakłada tymczasowe dane: producenta „Przykładowa Firma Modułowa” (konto, członkostwo, sesja), projekt ModularHub z wierszem `include` dla tego producenta, z fikcyjnym kontaktem i bez prawdziwych danych klientów. Po zakończeniu, także po błędzie (`finally`), usuwa wszystko, co założył, w kolejności jak w `e2e/pulpit-producenta-0089.spec.ts`. Na zrzutach nie ma żadnych danych prawdziwych firm ani osób.
- **AC-13**: Każdy plik zrzutu wskazany w treści poradników istnieje w `public/`. Pilnuje tego test jednostkowy, więc brakujący albo źle nazwany plik zatrzymuje CI.

*Treść poradników*
- **AC-14**: Poradnik „Jak zacząć: uzupełnij profil firmy” (`getting-started`) prowadzi przez: (1) otwarcie menu konta na dole paska i wybór **Ustawienia firmy**, (2) **Nazwa firmy** i **Technologia**, potem **Zapisz zmiany**, (3) **Dodaj certyfikat** (nazwa, wystawca, **Zapisz**), z uwagą, że do potwierdzenia przez platformę certyfikat jest oznaczony jako deklaracja, (4) **Moce produkcyjne** w pasku: **Kraje dostawy**, (5) moc przerobowa (wymagana) i pozostałe pola (linie, rozmiar modułu, **Czasy realizacji** z **Dodaj przedział**, standardy wykończenia, usługi, opis, referencje), (6) **Wyślij do weryfikacji** i co oznacza status na górze formularza. „Co dalej”: zespół sprawdza profil ręcznie, status widać na tej samej stronie; projekty ModularHub, do których zostaniesz przypisany, widzisz w **ModularProjects** także przed weryfikacją; produkty w katalogu są opcjonalne i nie są potrzebne do składania ofert.
- **AC-15**: Poradnik „Jak złożyć pierwszą ofertę” (`first-offer`) dotyczy projektu ModularHub (warianty) i prowadzi przez: (1) **ModularProjects** w pasku i zakładkę **Dostępne zapytania** (etykieta **Nowe**, kolumna **Termin ofert**), (2) otwarcie projektu z listy, (3) przeczytanie szczegółów (**Zakres zamówienia**, **Termin i lokalizacja**, pliki inwestora, **Kontakt ModularHub**), (4) **Dodaj wariant**, (5) wypełnienie formularza: **Nazwa wariantu**, cena (**Netto**/**Brutto**, **Stawka VAT (%)**, **Cena całkowita (EUR)**), **Co jest w cenie** i **Co jest poza ceną**, (6) **Logistyka**: transport, montaż i dźwig jako **Kwota**, **Widełki** albo **Do późniejszej wyceny**, (7) **Warunki** (m.in. **Oferta ważna do**, okno dostawy, gwarancja) i **Wyślij wycenę**, z wyjaśnieniem listy „Aby wysłać ofertę, uzupełnij:”, (8) wariant w tabeli **Twoje warianty oferty**: **Popraw**, **Wycofaj**, kolejny **Dodaj wariant** (do pięciu). „Co dalej”: warianty można poprawiać do terminu ofert, ModularHub porównuje oferty i daje znać o wyborze, status widać na liście w kolumnie **Twoja oferta** i w zakładce **Moje wyceny**.
- **AC-16**: Kroki, nazwy i pola w treści zgadzają się z panelem w chwili budowy. `/develop` sprawdza je z kodem i zrzutami. Różnica między listą z AC-14 i AC-15 a panelem rozstrzyga się na korzyść panelu, a spec jest poprawiany.

*Wejścia do poradników*
- **AC-17**: Strona projektu ModularHub (`/producer/panel/board/[id]`, gdy `isPlatformOwned`) ma przy sekcji wariantów link „Jak złożyć ofertę? Zobacz poradnik” do `first-offer`.
- **AC-18**: Karta przewodnika na pulpicie producenta (dziś `ProducerProfileChecklist`, po spec 0087 AC-2 karta „Pierwsze kroki”) ma link „Poradnik: jak uzupełnić profil” do `getting-started`.
- **AC-19**: Mail powitalny producenta (spec 0087 AC-10) zawiera link do `getting-started` obok linku do pulpitu. Jeśli mail powstanie po tym specu, link jest częścią jego treści (szkic w 0087 jest już uzupełniony).
- **AC-20**: Otwarcie podstrony poradnika wysyła zdarzenie analityczne `help_tutorial_opened` z polami `slug` i `source` (`help`, `board`, `dashboard`, `email`, `direct`, z parametru `src` w linku). Wyszukiwarka nie wysyła treści wpisanej frazy.

## Decision

**Chosen option**: Option 1: poradniki jako dane w kodzie, zrzuty robione skryptem na bazie dev, wyszukiwanie w przeglądarce.

Treść poradników żyje w typowanym module TypeScript (z polską wersją jako zapasową), zrzuty są plikami w repo generowanymi przez skrypt Playwright, a wyszukiwarka to komponent kliencki filtrujący dane przekazane z serwera.

**Implementation skills**: `nextjs-app-router-patterns` (`wshobson/agents`, `.agents/skills/nextjs-app-router-patterns/`) · `headlessui` (`bobmatnyc/claude-mpm-skills`, `.agents/skills/headlessui/`) · `lucide-icons` (`aksuharun/skills`, `.agents/skills/lucide-icons/`) · `playwright-cli` (`microsoft/playwright-cli`, `.agents/skills/playwright-cli/`) · `posthog-instrumentation` (`posthog/posthog-for-claude`, `.agents/skills/posthog-instrumentation/`) · `vitest` (`antfu/skills`, `.agents/skills/vitest/`)

## Feature design

**Data model sketch** (bez zmian w bazie, tylko typy w kodzie, np. `lib/help/tutorials.ts`):

```ts
type HelpRole = "producer" | "client";
type TutorialSlug = "getting-started" | "first-offer";

interface TutorialAction {
  // Jedna czynność; **pogrubienie** w tekście oznacza nazwę z panelu.
  text: string;
  // Numer znacznika na zrzucie; brak = czynność bez znacznika (np. „przeczytaj”).
  marker?: number;
}

interface TutorialStep {
  id: string;            // stabilny, np. "settings-open"; z niego kotwica #krok-N i nazwa pliku
  title: string;
  actions: TutorialAction[];
  note?: string;         // krótka uwaga pod krokiem
  image: { src: string; alt: string; width: 1440; height: 900 };
}

interface Tutorial {
  slug: TutorialSlug;
  role: HelpRole;
  title: string;
  summary: string;       // jedno zdanie na karcie
  minutes: number;       // przybliżony czas
  intro: string;
  steps: TutorialStep[];
  next: string[];        // „Co dalej”
}
```

- `getTutorials(role, locale)` i `getTutorial(slug, locale)` są asynchroniczne (zasada z `AGENTS.md`) i zwracają `{ tutorial, isFallbackLocale }`. Dziś istnieje tylko `pl`. Inny język dostaje polską treść i `isFallbackLocale = true` (notka z AC-9).
- Indeks wyszukiwania budowany na serwerze z tych samych danych i z FAQ (`ProducerHelpFaq` / `ClientHelpFaq`): `{ kind: "tutorial" | "faq", id, text }`, gdzie `text` to złączony, znormalizowany tekst (małe litery, bez znaków diakrytycznych przez `normalize("NFD")` i usunięcie znaków łączących, plus jawna zamiana `ł`→`l`, bo `ł` nie rozkłada się w NFD).
- Plan zrzutów w skrypcie odwołuje się do tych samych `step.id`, więc nazwa pliku i treść nie mogą się rozjechać (AC-13).

**Komponenty**:
- `HelpPageContent` (serwerowy, istniejący) dostaje sekcję poradników i owija listy w nowy komponent kliencki `HelpSearch`, który dostaje indeks i renderuje pole, licznik i stan „Nic nie znaleźliśmy”. Widoczność kart i pytań steruje kontekst React z zestawem pasujących `id`. FAQ potrzebuje sterowania rozwinięciem z zewnątrz: `Accordion` dostaje opcjonalne `openIds` (kontrolowane) obok dzisiejszego trybu niekontrolowanego.
- `HelpTutorialCard`, `HelpTutorialPage` (serwerowy), `TutorialScreenshot` (kliencki, `next/image` plus `Dialog` do powiększenia).
- Strona `app/[locale]/producer/panel/help/[slug]/page.tsx` z `generateStaticParams` nie jest potrzebna (strona wymaga sesji), `notFound()` dla nieznanego sluga.

**Skrypt zrzutów** (`scripts/help-screenshots.ts`, uruchamiany przez `node --env-file=.env.local` jak specy E2E z bazą):
- Seed jak `e2e/pulpit-producenta-0089.spec.ts`: `users`, `producer`, `producerMember`, `producerCapacityProfile` (status zależnie od kroku: `not_submitted` dla poradnika profilu, `approved` dla oferty), `projectRequest` z `isPlatformOwned: true`, `projectRequestProducerOverride` `include`, `sessions`. Cookie `authjs.session-token` i cookie motywu (`THEME_COOKIE_NAME` z `lib/theme`) na `dark`.
- Kroki, które zmieniają stan (zapis profilu, wysłanie wariantu), skrypt wykonuje naprawdę w przeglądarce, żeby kolejne zrzuty pokazywały wynik (np. wariant w tabeli).
- Nakładka znaczników: element `div` z `position: fixed`, `pointer-events: none`, wysokim `z-index`, ramka i kółko z numerem w kolorze akcji z tokenów, wstawiony przez `page.evaluate` według `boundingBox()` elementu; usuwany po zdjęciu.
- Dane przykładowe stałe (nazwa projektu np. „Resort przykładowy, 24 domki”, kraj NL, daty liczone od dziś), żeby zrzuty były czytelne i powtarzalne.

**API surface**: brak nowych akcji serwerowych ani tras API. Nowa trasa stron: `/[locale]/producer/panel/help/[slug]`. Nowy skrypt npm: `help:screenshots`.

**Key invariants**:
- Treść poradnika i plan zrzutów używają tych samych `step.id`, a każdy wskazany plik istnieje (test, AC-13).
- Skrypt nigdy nie działa na bazie produkcyjnej (`assertDevOrStagingDatabase`) i zawsze sprząta swoje dane (`finally`).
- Wyszukiwarka nigdy nie ukrywa bloków „Coś nie działa?” i „Zgłoś problem”, a bez JavaScriptu nic nie jest ukryte.
- Nazwy przycisków w treści pochodzą z `messages/pl.json` (przy budowie `/develop` porównuje je z plikiem).

**Security model**: poradniki są tylko dla zalogowanego producenta (ta sama bramka co Pomoc). Pliki zrzutów w `public/` są publicznie dostępne pod znanym adresem, dlatego nie mogą zawierać danych prawdziwych firm ani osób (AC-12). Zdarzenie analityczne nie zawiera wpisanej frazy ani danych osobowych.

**Configuration required**: brak nowych zmiennych. Skrypt używa istniejącego `DATABASE_URL` z `.env.local` (baza dev).

**Critical test scenarios**:
- Producent wchodzi w Pomoc: wyszukiwarka, dwie karty poradników, FAQ, „Coś nie działa?”, formularz, w tej kolejności. Weryfikuje **AC-1**.
- Inwestor wchodzi w Pomoc: wyszukiwarka nad FAQ, brak sekcji poradników. Weryfikuje **AC-2**.
- Wpisanie „oferte” zostawia kartę „Jak złożyć pierwszą ofertę” i pasujące pytania (rozwinięte), ukrywa resztę; „xyzxyz” pokazuje „Nic nie znaleźliśmy” z linkiem do formularza; Escape przywraca wszystko. Weryfikuje **AC-3**, **AC-4**.
- Test jednostkowy normalizacji: „ZŁÓŻ” i „zloz” dają ten sam tekst, „ł” zamienia się na „l”. Weryfikuje **AC-3**.
- Render serwerowy bez JS pokazuje wszystkie karty i pytania. Weryfikuje **AC-5**.
- `/producer/panel/help/first-offer` pokazuje spis kroków, kroki ze zrzutami, „Co dalej”, link do zgłoszenia z `from`; `/producer/panel/help/nieznany` daje 404; inwestor dostaje odesłanie jak przy innych stronach panelu producenta. Weryfikuje **AC-6**, **AC-7**.
- Kliknięcie zrzutu otwiera okno z pełnym obrazem, Escape je zamyka. Weryfikuje **AC-8**.
- Panel w `en` pokazuje polski poradnik z notką. Weryfikuje **AC-9**.
- Test jednostkowy: każdy `image.src` z poradników istnieje w `public/`. Weryfikuje **AC-13**.
- Uruchomienie skryptu na dev tworzy pliki, a po nim w bazie nie ma żadnego wiersza z jego znacznikiem (także gdy przerwiemy go błędem). Weryfikuje **AC-10**, **AC-11**, **AC-12** (sprawdzenie ręczne w `verify.md`).
- Strona projektu ModularHub ma link do poradnika, pulpit ma link w karcie przewodnika. Weryfikuje **AC-17**, **AC-18**.
- Otwarcie poradnika z linku na stronie projektu wysyła `help_tutorial_opened` z `source: "board"`. Weryfikuje **AC-20**.

## Build plan

Podejście: pionowe plasterki od końca do końca (Tracer Bullet), jak w spec 0087, bo to epika produkcyjna. Pierwszy plaster to jeden poradnik w całości (dane, strona, skrypt, zrzuty), bo skrypt zrzutów jest największym ryzykiem. Potem układ Pomocy, wyszukiwarka i drugi poradnik.

1. [x] Model danych poradników (`lib/help/tutorials.ts`, typy, `getTutorials`, `getTutorial`, zapas `pl`) i treść poradnika `first-offer` (AC-15), z nazwami sprawdzonymi w `messages/pl.json`. Satisfies **AC-9**, **AC-15**, **AC-16**.
2. [x] Skrypt `scripts/help-screenshots.ts` i `npm run help:screenshots`: seed, cookie sesji i motywu, nakładka znaczników, zdjęcia kroków `first-offer`, sprzątanie w `finally`; wygenerowanie i commit plików. Satisfies **AC-10**, **AC-11**, **AC-12**.
3. [x] Podstrona `app/[locale]/producer/panel/help/[slug]/page.tsx`, `HelpTutorialPage`, `TutorialScreenshot` z powiększeniem, notka języka, link do zgłoszenia z `from`; test istnienia plików. Satisfies **AC-6**, **AC-7**, **AC-8**, **AC-9**, **AC-13**.
4. [x] Nowy układ Pomocy: sekcja „Poradniki krok po kroku” i `HelpTutorialCard` w `HelpPageContent` (tylko gdy rola ma poradniki). Satisfies **AC-1**, **AC-2**.
5. [x] Wyszukiwarka: normalizacja tekstu (z testem), indeks z poradników i FAQ, `HelpSearch`, kontrolowane `openIds` w `Accordion`, stan pusty, `aria-live`, Escape; w obu rolach. Satisfies **AC-2**, **AC-3**, **AC-4**, **AC-5**.
6. [x] Treść poradnika `getting-started` (AC-14) i jego zrzuty w tym samym skrypcie (stan profilu `not_submitted`, kroki przez Ustawienia firmy i Moce produkcyjne). Satisfies **AC-14**, **AC-16**, **AC-10**.
7. [x] Wejścia: link na stronie projektu ModularHub, link w karcie przewodnika na pulpicie, link w mailu powitalnym (jeśli mail z 0087 już istnieje; inaczej zostaje w jego szkicu). Parametr `src` w linkach i zdarzenie `help_tutorial_opened` (nowa wartość `EventName`). Satisfies **AC-17**, **AC-18**, **AC-19**, **AC-20**.
8. [x] Napisy interfejsu w en, de i nl (restart `next dev` po dodaniu kluczy). Satisfies **AC-9**.
9. [x] Testy: jednostkowe (normalizacja, dopasowanie wielu słów, istnienie plików, zapas języka), komponentowe (`HelpSearch`: filtrowanie, stan pusty, Escape, bloki nigdy nieukryte), E2E (Pomoc producenta i inwestora, podstrona, 404, powiększenie). Spisanie `verify.md` z ręcznym sprawdzeniem skryptu. Satisfies wszystkie AC przez scenariusze powyżej.

## Consequences

**Positive**:
- Producent dostaje instrukcję ze zrzutami dokładnie tam, gdzie się waha (Pomoc, strona projektu, pulpit, mail).
- Zrzuty i znaczniki odświeża jedno polecenie, a skrypt przy okazji wykrywa zmienione albo usunięte przyciski (pada, gdy nie znajdzie elementu).
- Wyszukiwarka pomaga też inwestorom, prawie bez dodatkowego kosztu.
- Brak zmian w bazie i nowych usług.

**Negative / tradeoffs**:
- Każda zmiana wyglądu albo nazw w panelu wymaga ręcznego uruchomienia skryptu i commita nowych zrzutów. Nic tego nie wymusza automatycznie poza testem istnienia plików, więc zrzuty mogą się zestarzeć.
- Treść poradników jest w kodzie, więc każda poprawka tekstu wymaga wdrożenia.
- Zrzuty tylko w ciemnym motywie: producent w jasnym motywie zobaczy ciemne obrazy.
- Około 15 plików PNG w repo (kilkaset KB każdy), a każde odświeżenie dodaje ich kolejne wersje do historii git.
- Inne języki dostają na razie polską treść.

**Neutral**:
- `Accordion` dostaje tryb kontrolowany (opcjonalny), istniejące użycia działają bez zmian.
- Szkic maila powitalnego w spec 0087 zostaje uzupełniony o link do poradnika.

## Follow-up

- [ ] Tłumaczenia treści poradników na en, de, nl (wtedy też komplet zrzutów w każdym języku, skrypt dostaje parametr `--locale`).
- [ ] Poradnik dla zwykłego zapytania inwestora (przycisk „Złóż ofertę”, jedna oferta) i ewentualnie poradniki dla inwestora.
- [ ] Rozważyć sprawdzenie w CI, czy zrzuty są aktualne (np. porównanie obrazów po zmianie plików panelu), jeśli rozjazdy zaczną się zdarzać.
- [ ] Jeśli zespół będzie często poprawiał teksty: przenieść treść poradników do bazy z edycją w panelu admina (osobna decyzja).
- [ ] Przy przejściu karty „Dokończ profil” na przewodnik „Pierwsze kroki” (spec 0087 AC-2) zachować link do poradnika z AC-18.
- [ ] `/sync` po budowie: dopisać skrypt `help:screenshots` i katalog `public/help/` do `AGENTS.md`.
