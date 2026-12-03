# 0087. Onboarding producenta i inwestora oraz Pomoc w panelach

**Date**: 2026-11-21
**Status**: In Progress

## Summary

Nowy producent i nowy inwestor po założeniu konta nie wiedzą dziś, co zrobić dalej, a gdy coś nie działa, nie mają w panelu żadnej pomocy ani kontaktu. Ta zmiana dodaje cztery rzeczy. Pierwsza to przewodnik „Pierwsze kroki” na pulpicie producenta: podpowiada, ale niczego nie blokuje. Druga to strona startowa inwestora, prowadząca do opisania inwestycji. Trzecia to maile powitalne i alert dla zespołu o nowej rejestracji. Czwarta to strona Pomoc w obu panelach i publicznie (FAQ, „Coś nie działa?”, formularz zgłoszenia problemu). Zgłoszenia trafiają do nowej tabeli, na nowy ekran w panelu admina i na maila zespołu.

## Rationale

Reasoning and options: see [rationale.md](rationale.md).

## Requirements

**User stories**:
- Jako nowy producent chcę po pierwszym logowaniu zobaczyć, co warto zrobić i po co, żeby szybko dojść do zleceń, ale bez przymusu robienia wszystkiego po kolei.
- Jako nowy inwestor chcę wiedzieć, jak opisać swoją inwestycję i co się dzieje potem, żeby nie utknąć na pustej liście zapytań.
- Jako użytkownik, któremu coś nie działa, chcę w jednym miejscu znaleźć odpowiedź albo zgłosić problem tak, żeby zespół od razu wiedział, gdzie i co się stało.
- Jako osoba, która nie może się zalogować, chcę znaleźć pomoc bez konta.
- Jako zespół ModularHub chcę dostać alert o nowym producencie i inwestorze B2B oraz mieć listę zgłoszeń ze statusem, żeby nic nie przepadło.

**Acceptance criteria** (kontrakt, każde kryterium można sprawdzić osobno):

*Część A: onboarding producenta*
- **AC-1**: Domyślny `callbackUrl` rejestracji producenta to `/${locale}/producer/panel` (pulpit), a nie kreator produktu. Jawnie podany `callbackUrl` dalej ma pierwszeństwo, ale tylko gdy przejdzie wspólną funkcję `safeInternalPath()` (zaczyna się od `/`, nie od `//` ani `/\`, bez schematu). Dziś `registration/page.tsx` sprawdza tylko `startsWith("/")`, co przepuszcza `//evil.com` (przekierowanie na obcą stronę). Ta sama funkcja oczyszcza `from` z AC-18.
- **AC-2**: Pulpit producenta pokazuje kartę „Pierwsze kroki” z pięcioma krokami, każdy z jednym zdaniem „po co”: (1) dane firmy (zrobione, gdy `technology` jest ustawione), link do `settings`; (2) kraje dostaw i profil zdolności (zrobione, gdy profil jest wysłany, czyli status `pending` albo `approved`), link do `capacity`; (3) certyfikat (co najmniej jeden), link do `settings`; (4) pierwszy produkt (co najmniej jeden produkt producenta), link do kreatora `project`; (5) weryfikacja przez ModularHub: krok informacyjny bez linku, pokazuje stan „jeszcze nie wysłano”, „czeka na sprawdzenie”, „zatwierdzony” albo „odrzucony”, a przy odrzuceniu link „Popraw profil” do `capacity`. Kroki można robić w dowolnej kolejności.
- **AC-3**: Przewodnik niczego nie blokuje. Każdy ekran panelu działa niezależnie od postępu. Jedyna istniejąca blokada (tablica ModularProjects wymaga zatwierdzonego profilu zdolności) zostaje bez zmian, a jej komunikat linkuje do kroku 2. Nagłówek karty mówi wprost, że to podpowiedź („Nie musisz robić wszystkiego naraz”).
- **AC-4**: Pod krokami karta ma krótki blok „Co dzieje się dalej” (zespół sprawdza profil ręcznie, po zatwierdzeniu widzisz zlecenia inwestorów i składasz oferty).
- **AC-5**: Przycisk „Ukryj przewodnik” zapisuje `users.onboarding_guide_hidden_at` dla zalogowanej osoby. Ukrycie dotyczy tylko tej osoby, inni członkowie firmy (spec 0057) dalej widzą kartę. Strona Pomoc producenta ma przycisk „Pokaż przewodnik ponownie”, który czyści to pole. Gdy wszystkie pięć kroków jest zrobione, karta znika sama (jak dziś).

*Część B: onboarding inwestora*
- **AC-6**: Domyślny `callbackUrl` rejestracji klienta to `/${locale}/panel` (zamiast strony głównej). Jawny `callbackUrl` (np. z formularza zapytania) ma pierwszeństwo, jeśli przejdzie `safeInternalPath()` (AC-1).
- **AC-7**: `/panel` pokazuje stronę startową, gdy klient nie ma jeszcze żadnego zapytania, czyli gdy suma wierszy `project_request`, `bulk_product_inquiry` i `inquiry` z `client_id` tego klienta (w każdym statusie, także szkic i anulowane) wynosi zero. W przeciwnym razie przekierowuje na `/panel/inquiries` jak dziś. Klient, który ma tylko anulowane zapytanie, nie wraca na stronę startową, a kroki znajdzie w Pomocy (AC-15).
- **AC-8**: Strona startowa ma powitanie i trzy kroki: (1) dane firmy i weryfikacja, ze stanem z `b2bVerificationStatus` (brak, czeka, zatwierdzona, odrzucona) i linkiem do `/panel/verification`; (2) „Opisz swoją inwestycję”, główny przycisk prowadzący do `/project-request`; (3) „Jak to działa” w czterech krokach: zapytanie, dopasowani i zweryfikowani producenci składają oferty, porównanie, wybór i połączenie z producentem. Drugorzędny link „Przeglądaj katalog” prowadzi do `/results`.
- **AC-9**: Puste stany na `/panel/inquiries` i `/panel/quotes` mają główny przycisk „Opisz swoją inwestycję” (`/project-request`), a katalog jest linkiem drugorzędnym.

*Część C: maile i alerty*
- **AC-10**: Po pierwszym logowaniu, które utworzyło konto ze ścieżki rejestracji, użytkownik dostaje jeden mail powitalny w języku, w którym się rejestrował. `pending_registration` zapisuje dziś pięć ścieżek (rejestracja klienta i producenta w `lib/auth-registration.ts`, link gościa w `lib/cases/guest-link.ts`, `lib/panel-login-link-actions.ts`, `lib/stage-client-registration.ts`, a także zaproszenia członka firmy i admina). Dlatego `PendingRegistrationPayload` dostaje pole `source` (`registration`, `guest`, `staged_client`, `member_invite`, `admin_invite`, każda ścieżka zapisuje swoje), a mail powitalny i alert (AC-12) idą tylko dla `source = 'registration'`. Brak pola (stare wiersze) oznacza „nie wysyłaj”. `createUser` nie czeka na wysyłkę: po utworzeniu konta i usunięciu wiersza oczekującego zleca ją przez `waitUntil` (`@vercel/functions`), więc logowanie nie zwalnia. Ostatni zapis kolumny chroni przed wysłaniem dwa razy, ale przy błędzie Resend mail przepada (błąd trafia do Sentry, bez ponawiania). To jest świadomie zaakceptowane. Producent: trzy kroki (dane firmy, profil zdolności, pierwszy produkt), link do pulpitu i do Pomocy, telefon. Inwestor: kroki „dane firmy i weryfikacja” (tylko gdy podał NIP) oraz „opisz inwestycję”, link do panelu i do Pomocy, telefon. Mail idzie najwyżej raz: warunkowy zapis `welcome_email_sent_at` (tylko gdy pole jest puste). Błąd wysyłki trafia do Sentry i nie blokuje logowania.
- **AC-11**: Konto powstałe z zapytania bez logowania (spec 0066) nie dostaje osobnego maila powitalnego. Istniejący mail z linkiem (`GuestLinkNewEmail`) dostaje krótki blok „Co dalej” i link do Pomocy.
- **AC-12**: Przy utworzeniu konta producenta albo klienta z NIP (`b2bVerificationStatus = pending`) zespół dostaje alert na `OPERATIONS_NOTIFY_EMAIL` (zapasowo `ADVISOR_NOTIFY_EMAIL`, jak w `large-order-team.ts`). Alert zawiera: rolę, nazwę firmy, NIP, kraj (producent), skalę produkcji (producent) i link do ekranu w `/internal`. Najwyżej raz na konto, w tym samym warunkowym zapisie co AC-10, i tylko dla `source = 'registration'` (zaproszony członek firmy, admin ani gość nie wywołują alertu). Gdy nie ma adresu, alert jest pomijany bez błędu. Klient bez NIP i nazwy firmy nie wywołuje alertu.
- **AC-13**: Stopka wszystkich maili transakcyjnych (szablon `TransactionalEmail`, blok „Masz pytania albo coś nie zadziałało?”) zawiera link do publicznej `/help`.

*Część D: Pomoc i zgłoszenia*
- **AC-14**: Oba panele mają na dole menu pozycję „Pomoc” prowadzącą do `/producer/panel/help` i `/panel/help`. *(Miejsce zmienia [0088](../0088-pasek-boczny-paneli/index.md) AC-5: Pomoc jest w menu „?” na dole paska.)*
- **AC-15**: Strona Pomoc w panelu ma, w tej kolejności: FAQ dla roli (rozwijane pytania, treść w sekcji *Szkic treści*), blok „Coś nie działa?” (kroki do samodzielnego sprawdzenia, potem telefon `SUPPORT_PHONE` jako link `tel:` z dopiskiem „w pilnych sprawach” i obietnica odpowiedzi w ciągu 1 dnia roboczego) oraz formularz „Zgłoś problem”. Pomoc producenta ma też przycisk z AC-5. Pomoc inwestora ma też blok „Jak to działa” z AC-8.
- **AC-16**: Publiczna strona `/help` (w `(customer)`, `noindex`, poza `sitemap`) ma kroki dla problemów z logowaniem („nie dostałem maila”, „link wygasł”, „zły adres”), telefon i formularz gościa. Linki do niej są na `/login`, na ekranie „Sprawdź swoją skrzynkę” po rejestracji i logowaniu oraz w stopce strony. Zalogowany użytkownik widzi na `/help` link do Pomocy w swoim panelu.
- **AC-17**: Formularz zgłoszenia ma pola: kategoria (lista zależna od roli, patrz model danych), opis (od 10 do 4000 znaków, wymagany), zrzuty ekranu (tylko w panelu: od 0 do 3 obrazów JPEG, PNG albo WebP, każdy do 5 MB). Gość wpisuje też e mail (wymagany) i ma tylko kategorie `login` i `other`, bez zrzutów.
- **AC-18**: Zgłoszenie samo dołącza kontekst: `user_id` i rolę z sesji, `contact_email` z konta, `page_path` z parametru `from` w adresie Pomocy (przez `safeInternalPath()`, bez parametrów zapytania), `error_id` z parametru `errorId` albo, gdy go brak, z ostatniego błędu zgłoszonego w tej karcie przez `captureError` po stronie przeglądarki, tylko jeśli był nie dawniej niż 10 minut temu (po wysłaniu zgłoszenia wartość jest czyszczona, żeby nie przykleiła się do kolejnego, niezwiązanego zgłoszenia), `user_agent` i `locale`. Każdy link do Pomocy z wnętrza panelu dokleja `from` z bieżącą ścieżką.
- **AC-19**: Po wysłaniu wiersz `support_ticket` zapisuje się najpierw, potem idą dwa maile: potwierdzenie do `contact_email` w języku użytkownika (numer zgłoszenia, „odezwiemy się w ciągu 1 dnia roboczego”, telefon; kopia opisu tylko dla zalogowanego, bo adres gościa nie jest potwierdzony, a powtarzanie cudzego tekstu na dowolny adres pozwalałoby wysyłać przez nas spam) i powiadomienie do zespołu (pełny kontekst, link do `/internal/support/<id>`). Błąd maila trafia do Sentry, zgłoszenie zostaje zapisane. Ekran pokazuje numer zgłoszenia i ten sam komunikat.
- **AC-20**: Zrzuty ekranu wgrywają się po zapisaniu zgłoszenia, ścieżką bezpośredniego wgrywania ze spec 0085 (nowy cel `support_attachment`). Wgrać może tylko autor zgłoszenia, najwyżej 3 pliki, w ciągu 1 godziny od utworzenia zgłoszenia. Potwierdzenie sprawdza sygnaturę obrazu. Gdy wgranie się nie uda, zgłoszenie zostaje, a ekran mówi „Zgłoszenie wysłane, ale zrzut nie został dołączony” z możliwością ponowienia.
- **AC-21**: Ochrona przed spamem. Wypełnione ukryte pole pułapki: odpowiedź wygląda na sukces, nic się nie zapisuje i nic nie wychodzi. Limity liczone w bazie: gość 3 zgłoszenia na godzinę z jednego e maila, 10 z jednego `ip_hash` i łącznie 30 zgłoszeń gości na godzinę (ochrona skrzynki zespołu), zalogowany 10 na godzinę na konto. Po przekroczeniu limitu komunikat podaje telefon. `ip_hash` to HMAC adresu IP z `AUTH_SECRET`, a adres bierzemy z nagłówka ustawianego przez Vercel (`x-real-ip`, zapasowo `x-vercel-forwarded-for`), nie z pierwszego wpisu `x-forwarded-for`, który klient może podrobić. Surowy IP nigdzie nie jest zapisywany, a `ip_hash` jest czyszczony (ustawiany na null) po 24 godzinach przez sprzątanie z AC-24, bo skrót IP to nadal dana osobowa.
- **AC-22**: Panel admina ma ekran `/internal/support`: lista (najnowsze na górze, filtr statusu, domyślnie `new` i `in_progress`), licznik nowych zgłoszeń przy pozycji w menu, szczegóły z całym kontekstem, zrzutami przez podpisane linki, identyfikatorem błędu (z linkiem do Sentry, gdy da się go zbudować), zmianą statusu (`new`, `in_progress`, `resolved`, z możliwym powrotem), notatką wewnętrzną i przyciskiem „Odpowiedz” (`mailto:` z numerem zgłoszenia w temacie). Przy zgłoszeniu gościa szczegóły pokazują konto o tym samym e mailu, jeśli istnieje (np. zablokowany producent piszący z publicznej `/help`). Każda zmiana idzie przez `withAdminActor` (audyt, spec 0064). Ekran i akcje są tylko dla roli `admin`.
- **AC-23**: Komunikaty „Skontaktuj się z ModularHub” (`CancelRequestDialog.notCancellable`, `ReopenRequestButton.notReopenable`, `SelectQuoteButton.alreadyConnected`, `QuoteOutcomeControl.alreadyReported`) mają link do Pomocy danej roli z `from`. Panele `app/[locale]/panel/` i `app/[locale]/producer/panel/` dostają własne `error.tsx` (komponent kliencki): przyjazny komunikat, „Spróbuj ponownie” i „Zgłoś problem”. `error.tsx` sam wywołuje `captureError(error)` w przeglądarce (jak dziś `(customer)/error.tsx`), bierze zwrócony identyfikator zdarzenia i wkłada go do linku Pomocy jako `errorId` razem z `from`.
- **AC-24**: Retencja. Zadanie `/api/cron/uploads-cleanup` dodatkowo usuwa z R2 zrzuty zgłoszeń rozwiązanych ponad 90 dni temu (ustawia `purged_at`), czyści `ip_hash` zgłoszeń starszych niż 24 godziny i kasuje zgłoszenia starsze niż 2 lata (zrzuty razem z nimi, najpierw z R2). Błąd jednego obiektu nie przerywa pętli.
- **AC-25**: Wszystkie nowe teksty dla użytkownika (ekrany, FAQ, maile, komunikaty) są w pl, en, de i nl. Ekrany admina i alerty dla zespołu są tylko po polsku. Zdarzenia analityczne: `onboarding_guide_hidden` oraz `support_ticket_submitted` (rola, kategoria, czy był zrzut), bez opisu i bez e maila.

## Decision

**Chosen option**: Option 1: rozbudowa istniejących ekranów plus własna, prosta obsługa zgłoszeń w bazie i panelu admina.

Onboarding powstaje na tym, co już jest (karta listy kroków z spec 0074, panel klienta, szablon maili), a zgłoszenia problemów to tabela `support_ticket` z ekranem w `/internal` i mailem do zespołu, bez zewnętrznego systemu do obsługi zgłoszeń.

**Implementation skills**: `nextjs-app-router-patterns` (`wshobson/agents`, `.agents/skills/nextjs-app-router-patterns/`) · `drizzle` (`bobmatnyc/claude-mpm-skills`, `.agents/skills/drizzle/`) · `neon-postgres` (`neondatabase/agent-skills`, `.agents/skills/neon-postgres/`) · `zod` (`pproenca/dot-skills`, `.agents/skills/zod/`) · `aws-sdk-js-v3-usage` (`aws/agent-toolkit-for-aws`, `.agents/skills/aws-sdk-js-v3-usage/`) · `sentry-nextjs-sdk` (`getsentry/sentry-for-ai`, `.agents/skills/sentry-nextjs-sdk/`) · `posthog-instrumentation` (`posthog/posthog-for-claude`, `.agents/skills/posthog-instrumentation/`) · `headlessui` (`bobmatnyc/claude-mpm-skills`, `.agents/skills/headlessui/`) · `lucide-icons` (`aksuharun/skills`, `.agents/skills/lucide-icons/`) · `vitest` (`antfu/skills`, `.agents/skills/vitest/`) · `playwright-cli` (`microsoft/playwright-cli`, `.agents/skills/playwright-cli/`)

## Feature design

**Data model sketch**:

Nowa tabela `support_ticket`:

| Pole | Typ | Zasada |
|---|---|---|
| `id` | uuid, klucz główny | losowy |
| `reference` | text, NOT NULL, unikalny | krótki numer dla ludzi: `ZG-` plus pierwsze 8 znaków `id` wielkimi literami (np. `ZG-7K3P09AB`), jak `shortReference` w mailach; bez osobnego generatora |
| `user_id` | text, null, klucz obcy do `users`, `on delete set null` | puste dla gościa |
| `actor_kind` | text, NOT NULL, CHECK | `producer`, `client`, `guest`; CHECK: `guest` wtedy i tylko wtedy, gdy `user_id` jest puste przy wstawieniu (sprawdzane w akcji, nie w CHECK, bo `set null` przy kasowaniu konta) |
| `contact_email` | text, NOT NULL | z konta albo z formularza gościa |
| `category` | text, NOT NULL, CHECK | jedna z: `login`, `products`, `orders_offers`, `profile_verification`, `inquiries`, `offers_comparison`, `company_verification`, `files`, `other`. Dozwolony podzbiór per rola sprawdza akcja: producent `login`, `products`, `orders_offers`, `profile_verification`, `files`, `other`; klient `login`, `inquiries`, `offers_comparison`, `company_verification`, `files`, `other`; gość `login`, `other` |
| `description` | text, NOT NULL | od 10 do 4000 znaków (CHECK na długość) |
| `page_path` | text, null | do 500 znaków |
| `error_id` | text, null | do 100 znaków |
| `user_agent` | text, null | do 500 znaków |
| `locale` | text, NOT NULL | `pl`, `en`, `de`, `nl` |
| `ip_hash` | text, null | tylko dla gościa |
| `status` | text, NOT NULL, domyślnie `new`, CHECK | `new`, `in_progress`, `resolved` |
| `admin_note` | text, null | |
| `resolved_at` | timestamptz, null | ustawiane przy przejściu na `resolved`, czyszczone przy powrocie |
| `created_at`, `updated_at` | timestamptz, NOT NULL | |

Indeksy: `(status, created_at desc)` dla listy admina, `(user_id, created_at)`, `(contact_email, created_at)` i `(ip_hash, created_at)` dla limitów.

Nowa tabela `support_ticket_attachment` (zgłoszenie 1 : N zrzuty, najwyżej 3):

| Pole | Typ | Zasada |
|---|---|---|
| `id` | uuid, klucz główny | |
| `ticket_id` | uuid, NOT NULL, klucz obcy do `support_ticket`, `on delete cascade` | |
| `r2_key` | text, NOT NULL, unikalny | prywatny bucket, klucz `support/<ticket_id>/<uuid>` |
| `file_name` | text, NOT NULL | oczyszczona nazwa |
| `mime_type` | text, NOT NULL, CHECK | `image/jpeg`, `image/png`, `image/webp` |
| `size_bytes` | integer, NOT NULL, CHECK | od 1 do 5 242 880 |
| `purged_at` | timestamptz, null | ustawiane przez sprzątanie |
| `created_at` | timestamptz, NOT NULL | |

Zmiana w `upload_intent` (spec 0085): nowa wartość `purpose` = `support_attachment` i nowa kolumna `support_ticket_id` (uuid, null, klucz obcy do `support_ticket`, `on delete cascade`). CHECK celu (`upload_intent_target`, dziś jedno wyrażenie z `OR`) migracja przepisuje w całości: dla `support_attachment` wymagane `support_ticket_id`, `actor_kind = 'client'` albo `'producer'` i `actor_user_id`, a pozostałe cele bez zmian. Istniejący CHECK rozmiaru (do 20 MB) zostaje, a limit 5 MB i typy obrazów pilnuje akcja. Nowy indeks częściowy na `support_ticket_id` (gdy nie jest null) do liczenia limitu. Sprawdzenie zawartości przy potwierdzeniu to `detectImageMimeType`, jak dla obrazów w spec 0085 AC-5.

Zmiana w `users`: `onboarding_guide_hidden_at` (timestamptz, null) i `welcome_email_sent_at` (timestamptz, null). Obie kolumny są puste dla istniejących kont. Istniejące konta nie dostaną więc maila powitalnego, bo mail idzie tylko przy `createUser`.

Zmiana w `PendingRegistrationPayload` (`lib/auth-shared.ts`): nowe pola opcjonalne `source` (patrz AC-10, zapisywane przez każdą ścieżkę tworzącą wiersz) i `locale` (zapisywane przez akcje rejestracji). Brak `locale` oznacza `pl`. Przy rejestracji producenta `createUser` zapisuje ten sam język jako `producer.communication_locale` (kolumna już istnieje), żeby kolejne maile do producenta szły w tym samym języku.

**State transitions**: `support_ticket.status`: `new` → `in_progress` → `resolved`. Admin może też przejść z `new` od razu do `resolved` i wrócić z `resolved` do `in_progress` (wtedy `resolved_at` jest czyszczone). Tylko admin zmienia status.

**API surface** (akcje serwerowe, bez nowych tras HTTP poza istniejącym cronem):

| Akcja | Kto | Wejście | Wyjście | Błędy |
|---|---|---|---|---|
| `setOnboardingGuideHidden(hidden)` | producent z sesją | `hidden: boolean` | `{ ok }` | `unauthorized` |
| `createSupportTicket(formData)` | każdy (sesja opcjonalna) | `category`, `description`, `from?`, `errorId?`, `email` (gość), `website` (pułapka), `locale` | `{ ok, ticketId, reference }` | `invalid` (z polami), `rate_limited`, `generic` |
| `requestSupportAttachmentUpload` | autor zgłoszenia | `ticketId`, `fileName`, `mimeType`, `size` | podpisany PUT jak w 0085 | `no_access`, `too_large`, `invalid_type`, `limit_count`, `expired` (ponad 1 godzinę) |
| `confirmSupportAttachment` | autor zgłoszenia | `intentId` | `{ ok }` | `not_uploaded`, `file_rejected`, `limit_count`, `generic` |
| `updateSupportTicket` | admin | `id`, `status?`, `adminNote?` | `{ ok }` | `unauthorized`, `not_found` |
| `getSupportAttachmentUrl` | admin | `attachmentId` | podpisany GET (krótko ważny) | `unauthorized`, `not_found`, `purged` |

Strony: `app/[locale]/producer/panel/help/page.tsx`, `app/[locale]/panel/help/page.tsx`, `app/[locale]/(customer)/help/page.tsx`, `app/[locale]/internal/support/page.tsx`, `app/[locale]/internal/support/[id]/page.tsx`, `app/[locale]/panel/error.tsx`, `app/[locale]/producer/panel/error.tsx`. `app/[locale]/panel/page.tsx` zmienia przekierowanie na warunkową stronę startową.

Maile (w `lib/notifications/`, każdy jako jedna funkcja na zdarzenie, szablon `TransactionalEmail`): `welcome.ts` (producent i inwestor), `registration-team.ts` (alert dla zespołu), `support-ticket.ts` (potwierdzenie i powiadomienie zespołu). Adresat zespołu jak w `large-order-team.ts`.

Obserwowalność: `captureError` zwraca identyfikator zdarzenia (`string | undefined`, z `Sentry.captureException`). W przeglądarce zapamiętuje też ostatni identyfikator z czasem zgłoszenia (pamięć modułu w karcie). `lib/observability` eksportuje `getRecentErrorId()` (zwraca identyfikator nie starszy niż 10 minut) i `clearRecentErrorId()`. Własna pamięć zamiast `Sentry.lastEventId()`, bo ta druga zwraca ostatnie zdarzenie całej karty bez względu na wiek.

Wspólna funkcja `safeInternalPath(value)` (np. `lib/safe-internal-path.ts`) zwraca ścieżkę albo `undefined` i jest jedynym sposobem przyjmowania `callbackUrl` i `from`.

Strony zmieniane: `app/[locale]/producer/panel/page.tsx` (przewodnik, AC-2 do AC-5), `app/[locale]/panel/inquiries/page.tsx` i `app/[locale]/panel/quotes/page.tsx` (puste stany, AC-9), `app/[locale]/(customer)/registration/page.tsx` (AC-1, AC-6), `app/[locale]/(customer)/login/page.tsx` i ekrany „Sprawdź swoją skrzynkę” (AC-16). Reguła ESLint z spec 0021 zostaje: nikt poza `lib/observability/` nie importuje `@sentry/nextjs`. `EventName` dostaje `onboarding_guide_hidden` i `support_ticket_submitted`.

**Key invariants**:
- Przewodnik producenta nigdy nie blokuje żadnego ekranu ani akcji (AC-3).
- Mail powitalny i alert dla zespołu idą najwyżej raz na konto: `UPDATE users SET welcome_email_sent_at = now() WHERE id = ? AND welcome_email_sent_at IS NULL RETURNING id`, wysyłka tylko gdy wiersz wrócił.
- Zgłoszenie jest zapisane, zanim pójdzie jakikolwiek mail. Błąd maila nie cofa zapisu.
- Zgłoszenie ma najwyżej 3 zrzuty: sprawdzane w prośbie o adres (z liczeniem niezużytych zamiarów jak w 0085) i ostatecznie w poleceniu SQL potwierdzenia (`INSERT ... SELECT ... WHERE (SELECT count(*) ...) < 3`).
- `page_path` nigdy nie jest pełnym adresem innej domeny. Nie zawiera parametrów zapytania (są obcinane, bo mogą nieść tokeny).
- Surowy adres IP nie jest zapisywany nigdzie.

**Security model**:
- Gość: tylko `createSupportTicket` (bez zrzutów) i publiczna `/help`.
- Klient i producent: własne zgłoszenia tworzą, zrzuty wgrywają tylko do zgłoszenia, którego są autorem (`support_ticket.user_id = session.user.id`). Nie mają ekranu z listą swoich zgłoszeń (odpowiedź przychodzi mailem).
- Admin: wszystkie zgłoszenia, zmiany przez `withAdminActor`. Zablokowany producent (spec 0055) nie ma sesji panelu, więc korzysta z publicznej `/help` jak gość.
- Dane osobowe (RODO): opis i zrzuty mogą zawierać dane osobowe, dlatego obowiązuje retencja z AC-24 i dostęp tylko dla admina. Zrzuty leżą w prywatnym buckecie i są wydawane podpisanym linkiem.

**Configuration required**:
- Brak nowych zmiennych. Używane istniejące: `OPERATIONS_NOTIFY_EMAIL` (zapasowo `ADVISOR_NOTIFY_EMAIL`), `AUTH_SECRET` (HMAC adresu IP), `CRON_SECRET`, zmienne R2 prywatnego bucketu (spec 0085). Link do Sentry w adminie powstaje, gdy `lib/observability/sentry-issues.ts` zna organizację i projekt. W przeciwnym razie admin widzi sam identyfikator do skopiowania.

**Critical test scenarios** (each maps to an acceptance criterion in ## Requirements):
- Nowy producent rejestruje się, klika link, ląduje na pulpicie, widzi 5 kroków, ukrywa przewodnik, drugi członek firmy dalej go widzi, przywraca z Pomocy. Weryfikuje **AC-1**, **AC-2**, **AC-5**.
- Producent bez żadnego kroku wchodzi w produkty, ustawienia i zapytania bez przeszkód. Weryfikuje **AC-3**.
- Nowy inwestor bez zapytań wchodzi na `/panel` i widzi stronę startową. Po wysłaniu zapytania `/panel` prowadzi do listy. Weryfikuje **AC-6**, **AC-7**, **AC-8**.
- Test jednostkowy funkcji wysyłki powitalnej: dwa równoległe wywołania dla jednego konta dają jeden mail i jeden alert. Wiersze `source` `guest`, `member_invite`, `admin_invite` i brak `source` nie dają ani maila, ani alertu. Weryfikuje **AC-10**, **AC-11**, **AC-12**.
- `safeInternalPath`: `//evil.com`, `/\evil.com`, `https://evil.com` i `javascript:` są odrzucane, a `/pl/panel?x=1` przechodzi. Weryfikuje **AC-1**, **AC-6**, **AC-18**.
- Rzucony błąd w panelu pokazuje `error.tsx`, a link „Zgłoś problem” niesie `errorId` i `from`. Weryfikuje **AC-23**.
- Na `/login` i na ekranie „Sprawdź skrzynkę” jest link do `/help`. `/help` ma `noindex`. Weryfikuje **AC-16**.
- Wysłanie zgłoszenia i ukrycie przewodnika wywołują zdarzenia analityczne bez opisu i e maila. Weryfikuje **AC-25**.
- Zgłoszenie z panelu z `from` i `errorId`, dwa zrzuty: wiersz ma kontekst, oba maile wyszły, admin widzi zrzuty. Weryfikuje **AC-17**, **AC-18**, **AC-19**, **AC-20**, **AC-22**.
- Mail zgłoszenia nie wychodzi (Resend rzuca błąd): wiersz zostaje, błąd jest w Sentry, użytkownik widzi numer. Weryfikuje **AC-19**.
- Czwarty zrzut i zrzut po godzinie są odrzucane. Klient próbuje wgrać zrzut do cudzego zgłoszenia i dostaje `no_access`. Weryfikuje **AC-20**.
- Gość z wypełnioną pułapką: sukces na ekranie, brak wiersza. Czwarte zgłoszenie z jednego e maila w godzinie dostaje `rate_limited` z telefonem. Weryfikuje **AC-21**.
- Klient wchodzi na `/internal/support` i jest odesłany jak przy innych ekranach admina. Weryfikuje **AC-22**.
- `from=//evil.com` i `from=https://evil.com` nie trafiają do `page_path`. Weryfikuje **AC-18**.
- Sprzątanie: zrzut zgłoszenia rozwiązanego 91 dni temu znika z R2, a zgłoszenie z 2024 jest skasowane. Weryfikuje **AC-24**.

## Szkic treści (PL, do poprawy przy przeglądzie, tłumaczenia przy budowie)

Zasady tonu (ustalenia z 2026-11-20 i 2026-11-21): ModularHub łączy i porównuje, nie jest generalnym wykonawcą. Nie piszemy „za darmo” ani nic o opłatach. Nie obiecujemy terminu weryfikacji ani publikacji produktu. Klient nie widzi ocen zgodności (spec 0082).

**FAQ producenta**
1. *Od czego zacząć?* Na pulpicie masz przewodnik „Pierwsze kroki”. To podpowiedź, nie obowiązek, możesz robić kroki w dowolnej kolejności albo go ukryć.
2. *Kiedy zobaczę zlecenia od inwestorów?* Gdy uzupełnisz profil zdolności (kraje dostaw, moce produkcyjne), a nasz zespół go zatwierdzi. Wtedy w menu „Zlecenia” zobaczysz zapytania dopasowane do Twojej firmy.
3. *Jak wygląda weryfikacja?* Sprawdzamy profil ręcznie. Stan widzisz na pulpicie. Jeśli coś trzeba poprawić, zobaczysz powód i link do profilu.
4. *Czy muszę mieć doświadczenie w eksporcie?* Nie. Mile widziane, ale w sprawach eksportu pomagamy.
5. *Czy muszę dodać produkty, żeby składać oferty?* Nie. Produkty w katalogu pomagają inwestorom poznać Twoją ofertę, ale oferty na zlecenia składasz niezależnie od nich.
6. *Kiedy inwestor zobaczy moje dane kontaktowe?* Gdy wybierze Twoją ofertę, a my połączymy obie strony.
7. *Jak dodać do konta kolejną osobę z firmy?* Napisz do nas przez formularz poniżej (kategoria „Profil i weryfikacja”), dodamy ją.
8. *Nie dostaję maila z linkiem do logowania.* Sprawdź spam i zakładkę „Oferty”. Link działa przez ograniczony czas, po jego wygaśnięciu poproś o nowy na stronie logowania.

**FAQ inwestora**
1. *Jak działa ModularHub?* Opisujesz inwestycję, a my wysyłamy zapytanie do dopasowanych, zweryfikowanych producentów. Zbieramy ich oferty i przygotowujemy porównanie. Gdy wybierzesz producenta, łączymy Was, a dalej współpracujecie bezpośrednio.
2. *Ile trwa zbieranie ofert?* Producenci mają zwykle 14 dni na złożenie oferty. Gdy oferty będą gotowe, damy Ci znać mailem.
3. *Po co weryfikacja firmy?* Dzięki niej możemy połączyć Cię z wybranym producentem. Wystarczą dane firmy i NIP.
4. *Czy ceny w katalogu są ostateczne?* Nie. To ceny „od” i projekty poglądowe. Ostateczną cenę podaje producent w ofercie.
5. *Czy mogę wysłać zapytanie bez konta?* Tak. Konto przyda się, żeby śledzić zapytania i oferty w jednym miejscu.
6. *Czy ModularHub projektuje albo buduje na miejscu?* Tego nie gwarantujemy, ale na życzenie możemy pomóc.
7. *Kto sprawdza przepisy w moim kraju?* Wstępną ocenę dostaniesz razem z ofertą podsumowującą.
8. *Nie dostaję maila z linkiem do logowania.* Jak w FAQ producenta.

**„Coś nie działa?”** (oba panele)
1. Odśwież stronę.
2. Wyloguj się i zaloguj ponownie nowym linkiem z maila.
3. Spróbuj w innej przeglądarce albo w oknie prywatnym.
4. Plik się nie wgrywa? Sprawdź format (PDF, JPEG, PNG, WebP) i rozmiar (do 20 MB).
5. Dalej nie działa? Wyślij zgłoszenie poniżej. Sami dołączymy adres strony i dane techniczne. Odpowiadamy w ciągu 1 dnia roboczego. W pilnych sprawach zadzwoń: +48 505 753 683.

**Publiczna `/help`**: „Nie dostałem maila” (spam, zakładka „Oferty”, poprawność adresu, nowy link po kilku minutach), „Link wygasł” (poproś o nowy na stronie logowania), „Podałem zły adres” (zarejestruj się ponownie albo napisz do nas), potem telefon i formularz.

**Mail powitalny producenta**: temat „Witamy w ModularHub. Od czego zacząć”. Treść: „Twoje konto jest gotowe. Trzy kroki, które przybliżą Cię do zleceń: uzupełnij dane firmy, wypełnij profil zdolności (po jego zatwierdzeniu zobaczysz zlecenia inwestorów), dodaj pierwszy produkt. Nie musisz robić wszystkiego naraz.” Przycisk „Przejdź do pulpitu”, pod nim link „Poradnik: jak uzupełnić profil krok po kroku” (`/producer/panel/help/getting-started?src=email`, spec 0091 AC-19). Pod spodem: Pomoc i telefon.

**Mail powitalny inwestora**: temat „Witamy w ModularHub. Jak zacząć”. Treść: „Opisz swoją inwestycję, a my znajdziemy producentów, zbierzemy ich oferty i pomożemy je porównać.” Przy NIP dodatkowo „Dokończ weryfikację firmy, żebyśmy mogli połączyć Cię z wybranym producentem.” Przycisk „Opisz inwestycję”. Pod spodem: Pomoc i telefon.

**Alert dla zespołu**: temat „Nowy producent: {firma}” albo „Nowy inwestor B2B: {firma}”, dane z AC-12, przycisk do `/internal`.

**Potwierdzenie zgłoszenia**: temat „Otrzymaliśmy Twoje zgłoszenie {numer}”, kopia opisu, „Odezwiemy się w ciągu 1 dnia roboczego. W pilnych sprawach: +48 505 753 683.”

## Build plan

Podejście: pionowe plasterki od końca do końca (Tracer Bullet). `AGENTS.md` zapisuje „Facade” dla etapu prototypu, ale ta funkcja należy do epiki produkcyjnej i pisze do prawdziwej bazy, więc każdy plaster przechodzi przez wszystkie warstwy. Zgłoszenia idą pierwsze, bo dają zespołowi kanał na problemy z resztą wdrożenia.

1. Migracja: `support_ticket`, `support_ticket_attachment`, nowy cel i kolumna w `upload_intent` (z rozszerzonym CHECK), dwie kolumny w `users`. Schemat w `lib/db/schema.ts`, `npm run db:generate`, dev przez `db:migrate`. Spełnia **AC-5**, **AC-10**, **AC-17**, **AC-20**, **AC-22**.
2. `lib/observability`: `captureError` zwraca identyfikator, `getRecentErrorId()` i `clearRecentErrorId()`, nowe `EventName`. Wspólne `safeInternalPath()` i podmiana sprawdzenia w `registration/page.tsx`. Testy jednostkowe. Spełnia **AC-1**, **AC-6**, **AC-18**, **AC-25**.
3. Plaster zgłoszenia od końca do końca w panelu producenta: `createSupportTicket` (walidacja Zod, kategorie per rola, oczyszczanie `from`, numer, limity, pułapka), `lib/notifications/support-ticket.ts` (oba maile), strona `/producer/panel/help` z formularzem i FAQ, pozycja „Pomoc” w `ProducerPanelSidebar`. Spełnia **AC-14**, **AC-15**, **AC-17**, **AC-18**, **AC-19**, **AC-21**.
4. Ekran admina `/internal/support` (lista, szczegóły, status, notatka, `mailto`, licznik w `INTERNAL_NAV`), `updateSupportTicket` przez `withAdminActor`. Spełnia **AC-22**.
5. Pomoc w panelu inwestora (`/panel/help`, pozycja w `ClientPanelSidebar`, FAQ inwestora, blok „Jak to działa”) i publiczna `/help` (formularz gościa, `noindex`, linki z `/login`, ekranu „Sprawdź skrzynkę”, stopki strony i stopki maili). Spełnia **AC-13**, **AC-14**, **AC-15**, **AC-16**.
6. Zrzuty ekranu: `requestSupportAttachmentUpload` i `confirmSupportAttachment` na bazie `lib/storage/direct-upload.ts`, uploader w formularzu (postęp, błąd per plik, komunikat częściowego sukcesu), podpisany podgląd w adminie. Spełnia **AC-20**, **AC-22**.
7. Wejścia do Pomocy z błędów: linki w czterech komunikatach, `error.tsx` w obu panelach z `errorId`. Spełnia **AC-23**.
8. Przewodnik producenta: rozbudowa `ProducerProfileChecklist` (5 kroków, opisy, krok informacyjny, „Co dzieje się dalej”, „Ukryj przewodnik”), `setOnboardingGuideHidden`, przycisk przywracania w Pomocy, link z komunikatu blokady tablicy, zmiana domyślnego `callbackUrl`. Spełnia **AC-1**, **AC-2**, **AC-3**, **AC-4**, **AC-5**.
9. Start inwestora: warunkowa strona `/panel`, nowe puste stany, zmiana domyślnego `callbackUrl` klienta. Spełnia **AC-6**, **AC-7**, **AC-8**, **AC-9**.
10. Maile powitalne i alert: `source` we wszystkich pięciu ścieżkach zapisujących `pending_registration` i `locale` w rejestracji, zapis `producer.communication_locale`, wysyłka zlecana z `createUser` przez `waitUntil` z warunkowym zapisem `welcome_email_sent_at`, `lib/notifications/welcome.ts`, `lib/notifications/registration-team.ts`, blok „Co dalej” w `GuestLinkNewEmail`. Spełnia **AC-10**, **AC-11**, **AC-12**.
11. Retencja w `/api/cron/uploads-cleanup`. Spełnia **AC-24**.
12. Tłumaczenia en, de, nl wszystkich nowych kluczy (restart `next dev` po dodaniu kluczy), zdarzenia analityczne. Spełnia **AC-25**.
13. Testy: jednostkowe akcji (limity, pułapka, `from`, uprawnienia zrzutów, jednorazowość maila), komponentowe przewodnika i strony startowej, E2E: rejestracja producenta do pulpitu, zgłoszenie z panelu do ekranu admina, formularz gościa (specy, które zakładają użytkowników w bazie, uruchamiane z `--env-file=.env.local`). Spełnia wszystkie AC przez scenariusze powyżej.
14. Produkcja: migracja przez CI (`db:migrate`). Ustawienie `OPERATIONS_NOTIFY_EMAIL` na produkcji trzeba sprawdzić przed wydaniem. Spełnia **AC-12**, **AC-19**.

## Consequences

**Positive**:
- Nowy producent i inwestor od pierwszego ekranu wiedzą, co zrobić, a producent nie jest wrzucany od razu w kreator produktu.
- Każde zgłoszenie ma kontekst techniczny (strona, błąd Sentry, przeglądarka), więc zespół mniej dopytuje.
- Zespół od razu wie o nowym producencie i inwestorze B2B, którzy czekają na weryfikację.
- Wszystko w obecnym stosie, bez nowego dostawcy i kosztów.

**Negative / tradeoffs**:
- Odpowiedzi na zgłoszenia idą zwykłym mailem poza systemem, więc historia rozmowy nie jest w panelu admina (tylko status i notatka).
- FAQ jest w plikach `messages`, więc zmiana treści wymaga wdrożenia.
- Obietnica „1 dzień roboczy” i publiczny telefon wymagają, żeby ktoś realnie pilnował skrzynki i telefonu.
- Formularz gościa jest publicznym punktem zapisu do bazy i wysyłki maili. Pułapka i limity powstrzymają prosty spam, ale nie zdeterminowany atak (wtedy Turnstile, patrz Follow-up).
- Nowe kolumny w `users` dla funkcji, która dotyczy jednej roli (`onboarding_guide_hidden_at` ma sens tylko dla producenta).

**Neutral**:
- `captureError` zmienia typ zwracany z `void` na `string | undefined`. Istniejące wywołania działają bez zmian.
- `upload_intent` dostaje trzeci cel, więc CHECK celu trzeba zmienić w migracji (usunięcie i ponowne dodanie ograniczenia).
- Konta istniejące przed wdrożeniem nie dostaną maila powitalnego ani alertu.

## Follow-up

- [ ] Przed wydaniem: przejrzeć *Szkic treści* (FAQ, maile) i potwierdzić termin 14 dni w FAQ inwestora, zgodny z obecnym ustawieniem spec 0070.
- [ ] Ustalić, kto po stronie zespołu pilnuje zgłoszeń i telefonu (obietnica 1 dnia roboczego).
- [ ] Jeśli formularz gościa zacznie dostawać spam mimo limitów: dodać Cloudflare Turnstile (osobna decyzja).
- [ ] Rozważyć później: odpowiedzi w panelu (wątek zgłoszenia widoczny dla użytkownika), jeśli mailowa obsługa przestanie wystarczać.
- [ ] Mail do producenta po zatwierdzeniu albo odrzuceniu profilu zdolności nie jest częścią tej specyfikacji. Sprawdzić, czy już istnieje, bo FAQ mówi „stan widzisz na pulpicie”.
- [ ] `producer.verificationStatus` dalej nie jest używany przez żaden proces (uwaga z spec 0074). Ta specyfikacja opiera krok 5 na statusie profilu zdolności i tego nie zmienia.
- [ ] `/sync` po budowie: dopisać `/help`, `/internal/support` i `support_ticket` do odpowiednich `AGENTS.md` (`app/[locale]/internal/AGENTS.md`, `lib/notifications/AGENTS.md`, `lib/storage/AGENTS.md`).
