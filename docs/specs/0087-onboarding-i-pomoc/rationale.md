# 0087. Onboarding i Pomoc: uzasadnienie

## Context

Rejestracja działa od spec 0023 i 0040, a pulpit producenta od spec 0074, ale nic nie prowadzi nowego użytkownika dalej. Producent po kliknięciu linku z maila ląduje w kreatorze produktu (domyślny `callbackUrl` w `app/[locale]/(customer)/registration/page.tsx`), zanim zobaczy pulpit. Lista „Dokończ profil” na pulpicie ma cztery zadania bez wyjaśnienia, po co są. Jedyna prawdziwa blokada w panelu producenta to tablica zleceń, otwierana dopiero po zatwierdzeniu profilu zdolności.

Inwestor po rejestracji wraca na stronę główną. `/panel` przekierowuje od razu na listę zapytań, a puste stany odsyłają do katalogu domów. Od 2026-11-20 strona idzie w stronę inwestycji B2B (ModularHub łączy z producentami i porównuje oferty), więc katalog nie jest już głównym celem.

Żaden panel nie ma pomocy, FAQ ani kontaktu. Cztery komunikaty błędów mówią „Skontaktuj się z ModularHub” bez linku, a panele nie mają własnych ekranów błędu. Nie ma maila powitalnego, a zespół nie dowiaduje się o nowym producencie ani o inwestorze, który czeka na weryfikację firmy. Przy kilku producentach i pierwszych inwestorach każde zgubione zgłoszenie albo porzucona rejestracja to realna strata, a zespół jest mały.

Ograniczenia: stos jest ustalony (Next.js 16, Drizzle i Neon, Resend, Sentry, R2, next-intl w czterech językach), istnieje mechanizm bezpośredniego wgrywania (spec 0085), audyt zmian admina (spec 0064) i reguła, że tylko `lib/observability/` dotyka Sentry (spec 0021). Opis i zrzuty ekranu mogą zawierać dane osobowe (RODO).

## Options considered

### Option 1: rozbudowa istniejących ekranów i własna obsługa zgłoszeń

Przewodnik powstaje z obecnej karty `ProducerProfileChecklist`, strona startowa inwestora z `/panel`, maile z szablonu `TransactionalEmail`. Zgłoszenia trafiają do tabeli `support_ticket`, na ekran `/internal/support` i na maila zespołu. Odpowiedź idzie zwykłym mailem.

**Pros**:
- Bez nowego dostawcy, kosztów i umowy powierzenia danych.
- Kontekst (sesja, ścieżka, błąd Sentry) dołączany bez integracji z zewnętrznym narzędziem.
- Reużywa gotowych elementów: wgrywanie z 0085, audyt z 0064, sprzątanie cronem.

**Cons**:
- Odpowiedzi poza systemem, brak historii rozmowy w adminie.
- Własny kod do utrzymania (limity, ekran admina, retencja).

### Option 2: tylko mail do zespołu, bez tabeli

Formularz wysyła mail z kontekstem, nic nie zapisuje.

**Pros**:
- Najmniej kodu, gotowe w jeden dzień.

**Cons**:
- Brak statusów i historii, zgłoszenie znika w skrzynce.
- Błąd wysyłki maila oznacza utracone zgłoszenie.
- Limity antyspamowe i tak potrzebują jakiegoś zapisu.

### Option 3: zewnętrzny system zgłoszeń (helpdesk z widżetem)

Gotowa skrzynka zgłoszeń z widżetem czatu albo formularza osadzonym w panelach.

**Pros**:
- Gotowa skrzynka z historią, odpowiedziami, szablonami i aplikacją mobilną.

**Cons**:
- Nowy dostawca, koszt miesięczny, osobne logowanie dla zespołu, umowa powierzenia danych.
- Skrypt zewnętrzny w panelach (wydajność, zgody na pliki cookie).
- Kontekst (rola, błąd Sentry) trzeba przekazywać przez ich API.
- Przy obecnej liczbie użytkowników to więcej narzędzia niż potrzeby.

### Option 4: wątki zgłoszeń w panelu użytkownika

Jak opcja 1, ale zespół odpisuje w adminie, a użytkownik widzi odpowiedź w swojej Pomocy.

**Pros**:
- Cała rozmowa w systemie, użytkownik widzi historię.

**Cons**:
- Mniej więcej dwa razy więcej pracy (wątki, powiadomienia, nieprzeczytane), a podobny mechanizm już istnieje w sprawach doradczych (spec 0048), więc groziłby drugi, równoległy system wiadomości.

## Rationale

Opcja 1, bo pasuje do skali i do tego, co już działa. Zespół jest mały, użytkowników jest kilkudziesięciu, a najważniejsze jest to, żeby zgłoszenie nie przepadło i niosło kontekst. Zapis w bazie przed mailem rozwiązuje pierwsze, a automatyczne dołączanie ścieżki i identyfikatora błędu rozwiązuje drugie. Opcja 2 gubi zgłoszenie przy pierwszym błędzie Resend i nie daje statusów. Opcja 3 dodaje dostawcę i koszty, a kontekstu technicznego i tak trzeba by dopinać przez integrację. Opcja 4 ma sens dopiero wtedy, gdy mailowa obsługa przestanie wystarczać, i wtedy lepiej oprzeć ją na wiadomościach ze spec 0048 niż budować drugi system.

Przewodnik producenta jest podpowiedzią, nie bramką, bo tak zdecydował użytkownik („żeby można było swobodnie korzystać, ale żeby coś prowadziło”). Główna obawa producentów to strata czasu, a wymuszona kolejność kroków by ją potęgowała. Krok 5 (weryfikacja) opiera się na statusie profilu zdolności, bo to jedyny status, który dziś realnie coś odblokowuje. `producer.verificationStatus` nie jest używany przez żaden proces. Ukrycie przewodnika jest zapisywane dla osoby, nie dla firmy, bo konto producenta może mieć kilku członków o różnej wiedzy (spec 0057). Zapis jest na koncie, a nie w przeglądarce, żeby działał na każdym urządzeniu.

Strona startowa inwestora pokazuje się tylko do pierwszego zapytania, bo potem najczęstszą czynnością jest przegląd zapytań i ofert. Nie potrzeba więc żadnej flagi: stan wynika z danych. Mail powitalny wysyłamy tylko ze ścieżki rejestracji, a konto gościa ze spec 0066 dostaje blok „Co dalej” w istniejącym mailu, żeby nie było dwóch maili w ciągu minuty. Jednorazowość maila i alertu pilnuje warunkowy zapis jednej kolumny, bo dwa kliknięcia linku mogą biec równolegle.

Zrzuty wgrywają się po zapisaniu zgłoszenia, a nie przed, bo wtedy zamiar wgrania ma od razu cel (`support_ticket_id`), tak jak w spec 0085. Nie ma sierot do sprzątania ani etapu „dokończ zgłoszenie”. Ceną jest to, że mail do zespołu wychodzi, zanim zrzuty są gotowe, dlatego mail linkuje do ekranu admina, zamiast dołączać pliki. Gość nie wgrywa zrzutów, bo anonimowe wgrywanie do R2 to największe ryzyko nadużyć, a problemy gościa to prawie zawsze logowanie.

Ochrona formularza to pułapka i limity w bazie, a nie Turnstile, bo nie dodaje zależności ani kluczy, a przy obecnym ruchu wystarczy. IP jest zapisywane wyłącznie jako HMAC, bo do limitu wystarczy porównanie, a surowy IP to dana osobowa bez potrzeby. Identyfikator błędu bierzemy z wartości zwracanej przez `captureError` i z jego własnej pamięci ostatniego błędu z ostatnich 10 minut. Nie używamy `Sentry.lastEventId()`, bo zwraca ostatnie zdarzenie całej karty bez względu na wiek i przyklejałby stary błąd do niezwiązanego zgłoszenia. To najmniejsza zmiana, która zachowuje regułę ESLint ze spec 0021.

Poprawki po krzyżowym sprawdzeniu (2026-11-21, inny model): `pending_registration` zapisuje pięć ścieżek, nie tylko rejestrację, więc mail powitalny i alert rozpoznają ścieżkę po nowym polu `source` (inaczej gość, zaproszony członek firmy i admin dostaliby mail powitalny). Wysyłka idzie przez `waitUntil`, żeby nie spowalniać logowania. `callbackUrl` i `from` przechodzą przez jedną funkcję `safeInternalPath()`, bo obecne sprawdzenie `startsWith("/")` przepuszcza `//evil.com`. Formularz gościa dostał łączny limit na godzinę, adres IP z nagłówka Vercel, czyszczenie skrótu IP po dobie i potwierdzenie bez kopii opisu (żeby nie dało się przez nas wysyłać dowolnego tekstu na dowolny adres).
