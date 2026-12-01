# 0094. Bramka akceptacji zapytań przed publikacją

**Date**: 2026-11-30
**Status**: In Progress

## Summary

Zapytanie ModularProjects wysłane przez inwestora, który nie ma zatwierdzonej weryfikacji B2B (NIP i firma), nie trafia od razu do producentów. Dostaje nowy status `pending_review` i czeka na admina, który zatwierdza albo odrzuca całą inwestycję jednym kliknięciem. Po zatwierdzeniu zapytanie staje się zwykłym `open`, dopiero wtedy ma tablicę, maile do producentów i termin ofert (14 dni od zatwierdzenia). Zweryfikowani inwestorzy, ścieżki admina i stare zapytania działają jak dziś. Nowy status jest "zamknięty domyślnie": każda ścieżka producenta czyta listę `open, quoted, published`, więc zapytanie oczekujące jest dla producentów niewidoczne bez żadnej zmiany w ich kodzie.

## Requirements

Dokument nadrzędny: [docs/scope/kierunek-inwestycje.md](../../scope/kierunek-inwestycje.md). Ten spec zmienia proces [0070](../0070-przetarg-duze-zamowienia/index.md): AC-9 (termin liczony od złożenia, dla zapytań z bramką od zatwierdzenia) i AC-24 (mail do producentów "od razu", dla zapytań z bramką po zatwierdzeniu). Rozszerza kreator [0092](../0092-kreator-zapytania-z-inspiracji/index.md) i [0093](../0093-pola-rodziny-w-kreatorze/index.md). Decyzje Stanisława z 2026-11-30 są zapisane w AC poniżej.

**User stories**:
- Jako ModularHub chcę zobaczyć zapytanie nieznanego inwestora, zanim zobaczą je producenci, żeby producenci nie dostawali zapytań bez pokrycia.
- Jako admin chcę przy zatwierdzaniu widzieć, ilu producentów się dopasuje, i móc dodać lub wykluczyć producenta, zanim wyjdą maile.
- Jako zweryfikowany inwestor chcę, żeby moje zapytania trafiały do producentów od razu, jak dziś.
- Jako inwestor czekający na zatwierdzenie chcę wiedzieć, że zapytanie zostało przyjęte i co dalej, oraz móc je anulować.
- Jako producent nigdy nie chcę widzieć zapytania, które nie zostało zatwierdzone.

**Acceptance criteria**:
- **AC-1**: Przy wysyłce grupy z kreatora (`submitProjectRequestGroup`) serwer ustala stan sam, z sesji, nigdy z danych przeglądarki. Stan `pending_review` dostają wszystkie zapytania grupy, gdy nie ma zalogowanego klienta powiązanego z e mailem kontaktu (`resolveSignedInClientId`) albo jego `client.b2b_verification_status` nie jest `approved`. Inaczej grupa dostaje `open` jak dziś. Gość podający e mail zweryfikowanego klienta jest traktowany jak niezweryfikowany.
- **AC-2**: Zapytanie `pending_review` jest niewidoczne dla producentów na każdej ścieżce: tablica i szczegół tablicy, `submitProjectQuote`, maile o nowym zapytaniu, przypomnienia o terminie, dostęp do plików, podsumowanie panelu producenta, wyniki dopasowania. Listy statusów są dziś zduplikowane w około 15 miejscach, więc spec wprowadza dwie stałe w `lib/project-request-statuses.ts`: `PRODUCER_VISIBLE_STATUSES` (`open`, `quoted`, `published`) i `OWNER_ACTIVE_STATUSES` (to samo plus `pending_review`, dla ścieżek inwestora). Test strukturalny przeszukuje `lib/` i `app/` i zawodzi na każdej innej literalnej liście tych statusów (TypeScript i SQL w kodzie, bez migracji). Dodatkowo test przepuszcza wiersz `pending_review` przez każdą ścieżkę producenta z tej listy.
- **AC-3**: Zapytanie `pending_review` liczy się do limitu 15 aktywnych zapytań na e mail: wyzwalacz bazy `enforce_bulk_request_email_limit` (ostatnio w `drizzle/0079`) i komunikat o pozostałych miejscach (`countActiveRequestsForEmail`). Inwestor może anulować oczekującą grupę (`cancelGroup`) i pojedynczą oczekującą pozycję (`cancelRequest`) tak samo jak aktywną, z powodem `client_cancelled`.
- **AC-4**: Inwestor może dołączyć, usunąć i podpisać pliki w zapytaniu `pending_review`: wyzwalacz `enforce_inquiry_attachment_limits` (obie gałęzie, zapytanie i grupa) oraz blokady po stronie akcji (`isLockedForOwner`, `OWNER_CAN_CHANGE_SQL` w `lib/inquiry-attachment-actions.ts`) przyjmują ten status i dla niego pomijają warunek terminu (`deadline_at` jest tymczasowe, patrz Feature design). Producent nie ma do plików dostępu (AC-2). Gość, który ma tylko zapytania `pending_review`, dostaje link logujący do panelu (`requestPanelLoginLink` czyta `OWNER_ACTIVE_STATUSES`), bo bez niego nie anuluje zapytania.
- **AC-5**: Przy wysyłce z bramką wychodzą dwa maile i nie wychodzi mail do producentów. Zespół dostaje dzisiejszy mail o nowej grupie z nagłówkiem "wymaga zatwierdzenia" i linkiem do zapytania w adminie, bez terminu ofert (data jest tymczasowa). Inwestor dostaje mail "przyjęte, sprawdzamy, producenci zobaczą je po zatwierdzeniu", bez terminu ofert. Wynik akcji niesie `reviewState` (`pending_review` | `published`), a ekran "wysłane" w kreatorze pokazuje odpowiedni tekst i nie pokazuje terminu ofert.
- **AC-6**: Lista `/internal/large-orders` ma status `pending_review` z etykietą "Czeka na zatwierdzenie" i filtrem. Pulpit `/internal` pokazuje licznik czekających inwestycji (grup). Na liście czekające są sortowane od najstarszego, a w kolumnie terminu zamiast "po terminie" stoi "czeka na zatwierdzenie" (`describeDeadline`).
- **AC-7**: Szczegół zapytania `pending_review` w adminie pokazuje blok "Zatwierdzenie": wszystkie pozycje grupy z liczbą dopasowanych producentów, ekran wyjątków `include` i `exclude` (`setProducerOverride`, działa na każdym statusie) oraz przyciski "Zatwierdź" i "Odrzuć". Admin nie edytuje treści zapytania. Dla tego statusu nie ma przycisków "Zamknij" ani "Przedłuż termin" (zamknięcie to odrzucenie z notatką, termin ustala zatwierdzenie).
- **AC-8**: "Zatwierdź" działa na całą grupę jedną akcją (`approveGroup`): wszystkie zapytania grupy w stanie `pending_review` dostają `status = 'open'`, `approved_at = teraz` i `deadline_at = teraz + 14 dni`. Przycisk jest zablokowany, a akcja odmawia, gdy tuż przed zapisem którakolwiek oczekująca pozycja ma zero dopasowanych producentów (admin dodaje wyjątek `include` albo odrzuca; to kontrola chwilowa, nie gwarancja przy równoczesnej zmianie wyjątku w drugiej karcie). Akcja jest idempotentna (drugi klik albo drugi admin dostaje "już rozpatrzone", bez drugiej wysyłki maili) i idzie przez `withAdminActor` (audyt, spec 0064). Pozycje grupy zamknięte wcześniej (np. anulowane przez inwestora) zostają bez zmian.
- **AC-9**: Po zatwierdzeniu wychodzi mail do dopasowanych producentów (`notifyProducersOfNewGroup`, lista pozycji z bazy) i krótki mail do inwestora "opublikowane, oferty do {data}". Błąd wysyłki nie cofa zatwierdzenia i trafia do Sentry. Przypomnienia o terminie (0070 AC-25) liczą się od nowego `deadline_at`.
- **AC-10**: "Odrzuć" wymaga notatki (co najmniej 10 znaków, widocznej dla inwestora, UI mówi to wprost). Akcja `rejectGroup` zamyka wszystkie oczekujące zapytania grupy z istniejącym powodem `staff_closed` (którego klient nie wznawia) i zapisuje notatkę w `review_note`; etykieta "odrzucone przez zespół" i mail biorą się z `review_note`, nie z nowego powodu. Inwestor dostaje mail z notatką, producenci niczego nie dostają. Inwestor może wysłać nowe zapytanie. Akcja jest idempotentna i idzie przez `withAdminActor`.
- **AC-11**: Inwestor widzi stan w panelu: etykieta "Czeka na zatwierdzenie", tekst "termin ofert ruszy po zatwierdzeniu", bez daty terminu. Po zatwierdzeniu i odrzuceniu widzi dzisiejsze stany ("w toku", "zamknięte" z notatką odrzucenia).
- **AC-12**: `addPositionToGroup` nie wprowadza nowej bramki: nowa pozycja dziedziczy stan grupy tylko wtedy, gdy grupa ma jeszcze zapytania `pending_review` (nowa pozycja też jest `pending_review` i czeka razem z nimi, bez maili do producentów). Gdy grupa nie ma oczekujących zapytań, pozycja jest `open` jak dziś. Regułę wykonuje wyzwalacz bazy `assign_project_request_group_position`, który już trzyma blokadę doradczą grupy, a `approveGroup` i `rejectGroup` biorą tę samą blokadę w tym samym `db.batch`, więc równoczesne dodanie pozycji i zatwierdzenie nie zostawia osieroconego wiersza `pending_review`.
- **AC-13**: Bez zmian zostają: zapytania `open`, `quoted`, `published` i zamknięte sprzed wdrożenia (migracja nie zmienia danych), zapytania złożone przez admina w imieniu klienta, projekty własne 0077 i zapytanie o produkt (`bulk_product_inquiry`). Wznowienie (`reopenRequest`) nie jest ścieżką obejścia: zapytanie z `held_for_review = true`, które nigdy nie zostało zatwierdzone (`approved_at IS NULL`), nie podlega wznowieniu, więc inwestor nie opublikuje go, anulując i wznawiając.
- **AC-14**: Zdarzenie serwerowe `project_request_group_submitted` dostaje pole `reviewState`. Nowe zdarzenie `project_request_group_reviewed` ma pola `outcome` (`approved` | `rejected`), `positionCount` i `hoursWaiting`. Bez danych osobowych i bez treści notatki.
- **AC-15**: Proces 0070 (oferta, podsumowanie, wybór, przypomnienia), kreator, panel inwestora i panel producenta działają jak przed zmianą dla zapytań `open`. `npm run build`, `npm run test` i `npm run check:translations` przechodzą po każdym kawałku, wszystkie nowe teksty są w pl, en, de, nl.

## Decision

**Chosen option**: Option 1: nowy status `pending_review` w istniejącym enumie statusu zapytania, zatwierdzenie na poziomie grupy.

Zapytanie niezweryfikowanego inwestora dostaje status `pending_review`, który żadna ścieżka producenta nie czyta, a admin przełącza całą grupę na `open` jednym zatwierdzeniem. Dodatkowe kolumny: `approved_at` i `review_note`.

**Implementation skills**: `drizzle` (`bobmatnyc/claude-mpm-skills`, `.agents/skills/drizzle/`) · `nextjs-app-router-patterns` (`wshobson/agents`, `.agents/skills/nextjs-app-router-patterns/`) · `posthog-instrumentation` (`posthog/posthog-for-claude`, `.agents/skills/posthog-instrumentation/`) · `vitest` (`antfu/skills`, `.agents/skills/vitest/`) · `playwright-cli` (`microsoft/playwright-cli`, `.agents/skills/playwright-cli/`)

## Rationale

Reasoning and options: see [rationale.md](rationale.md).

## Feature design

**Stan zapytania** (`project_request.status`, enum `bulk_request_status` dzielony z `bulk_product_inquiry`):

```
(wysyłka z kreatora)
   ├─ klient z B2B approved ────────────────► open ─► quoted ─► published ─► accepted
   └─ gość, klient bez B2B ► pending_review ─┤
                                             ├─ admin zatwierdza ─► open (approved_at, deadline +14 dni)
                                             ├─ admin odrzuca ────► closed (staff_closed, review_note)
                                             └─ inwestor anuluje ─► closed (client_cancelled)
```

`pending_review` nie przechodzi do `quoted`, `published` ani `accepted` inaczej niż przez `open`. `closed` z `pending_review` ma reguły `closed_consistent` (zamknięcie ustawia `closed_at` i `closed_reason`).

**Data model sketch**:

`bulk_request_status` (enum): nowa wartość `pending_review`. `bulk_product_inquiry` używa tego samego enumu, ale nigdy jej nie dostaje. Powód zamknięcia przy odrzuceniu to istniejące `staff_closed` (nie ma w liście wznawialnych), więc `bulk_close_reason` się nie zmienia.

`project_request` (migracja `drizzle/0082_request_review_gate.sql`, tylko dodaje, nic nie używa nowej wartości enumu):
- `approved_at` timestamptz NULL: chwila zatwierdzenia (NULL dla oczekujących i dla wszystkiego, co nie przeszło bramki).
- `review_note` text NULL: notatka odrzucenia, widoczna dla inwestora.
- `held_for_review` boolean NOT NULL DEFAULT false: prawda dla zapytania, które przy wysyłce trafiło do bramki. Pozwala odróżnić zapytanie nigdy niezatwierdzone od zwykłego `open` bez backfillu starych wierszy (AC-13).

Migracja `drizzle/0083_request_review_gate_triggers.sql` (osobny plik, bo Postgres nie pozwala użyć wartości enumu w transakcji, która ją dodała, patrz `lib/db/AGENTS.md`), trzy `CREATE OR REPLACE`: `enforce_bulk_request_email_limit` (`pending_review` liczy się do 15), `enforce_inquiry_attachment_limits` (obie gałęzie przyjmują `pending_review` przy wgrywaniu przez klienta i dla niego pomijają warunek `deadline_at >= now()`), `assign_project_request_group_position` (gdy grupa ma wiersz `pending_review`, a nowy wiersz ma `status = 'open'` i `held_for_review = false`, ustawia `status = 'pending_review'` i `held_for_review = true`, pod istniejącą blokadą doradczą grupy). Reszta funkcji bez zmian względem `drizzle/0079`. Trigger "reopen" z `drizzle/0056` ma `WHEN OLD.status IN ('closed','accepted')`, więc przejście `pending_review` → `open` go nie uruchamia i zatwierdzenie nie łamie limitu 15 (test tego warunku jest w scenariuszach).

`deadline_at` zostaje NOT NULL: przy wysyłce dostaje tymczasowe `teraz + 14 dni`, przy zatwierdzeniu jest nadpisywane. Dla `pending_review` nikt nie traktuje tej daty jako terminu: blokady inwestora i wyzwalacz plików ją pomijają (AC-4), lista admina pisze "czeka na zatwierdzenie" (AC-6), maile nie drukują terminu (AC-5), inwestor jej nie widzi (AC-11).

**Reguła bramki** (jedna funkcja, `lib/project-request-review-gate.ts`):

```ts
reviewStateFor(client: { b2bVerificationStatus: string } | null): "pending_review" | "open"
// client null (gość albo e mail inny niż sesji) lub status inny niż "approved" => "pending_review"
```

Wywoływana tylko w `submitProjectRequestGroup`. Wartość zapisuje się w `status` przy `insert`, a `held_for_review = true`, gdy wynik to `pending_review`. `addPositionToGroup` nie sprawdza stanu grupy w kodzie: dziedziczenie robi wyzwalacz bazy (AC-12), bo odczyt i zapis w osobnych zapytaniach (`neon-http` bez transakcji) dawałby wyścig z zatwierdzeniem.

**API surface**:

| Akcja (server action) | Wejście | Wyjście | Dostęp | Błędy |
|---|---|---|---|---|
| `submitProjectRequestGroup` (zmiana) | bez zmian | dodaje `reviewState`; maile według AC-5 | publiczna, jak dziś | bez nowych |
| `addPositionToGroup` (zmiana) | bez zmian | jak dziś; stan z grupy (AC-12) | właściciel grupy | bez nowych |
| `approveGroup` (nowa) | `groupId: uuid` | `{ ok: true, approved: n }` | admin | `not_admin`, `nothing_pending` (UI: "już rozpatrzone", także dla grupy odrzuconej lub anulowanej), `zero_matches` (z listą pozycji) |
| `rejectGroup` (nowa) | `groupId: uuid`, `note: string` (10 do 1000 znaków) | `{ ok: true, closed: n }` | admin | `not_admin`, `nothing_pending`, `note_required` |
| `cancelGroup`, `cancelRequest` (zmiana) | bez zmian | listy statusów z `OWNER_ACTIVE_STATUSES` | właściciel | bez nowych |
| `reopenRequest` (zmiana) | bez zmian | odmawia, gdy `held_for_review` i `approved_at IS NULL` | właściciel | `not_reopenable` |

`approveGroup` i `rejectGroup` wysyłają do bazy jeden `db.batch`: `SELECT pg_advisory_xact_lock(hashtext('project_request_group:' || id))`, potem `UPDATE ... WHERE group_id = ? AND status = 'pending_review' RETURNING id` (przez `withAdminActor`). Ta sama blokada chroni wyzwalacz dodawania pozycji.
| `getPendingReviewSummary` (nowa, odczyt) | brak | liczba czekających grup i najstarsza data | admin | |

Powiadomienia (`lib/notifications/large-order-group.ts`): `notifyTeamOfNewGroup` i `notifyClientOfGroupReceived` dostają parametr `reviewState` i wariant tekstu. Nowe: `notifyClientOfGroupApproved`, `notifyClientOfGroupRejected` (w pl, en, de, nl, język z `contactLocale`). `notifyProducersOfNewGroup` bez zmian, wywoływana z `approveGroup` na pozycjach odczytanych z bazy.

**Miejsca, które mapują status na tekst** (`tsc` wskaże je przez `Record<Status, …>`): `LARGE_ORDER_STATUSES` i `LARGE_ORDER_STATUS_LABEL` w adminie, `LargeOrderStatusPill`, panel inwestora (przegląd grupy), `platform-links.ts` rozmów. Każde dostaje `pending_review`.

**Listy statusów** (`lib/project-request-statuses.ts`, AC-2): `PRODUCER_VISIBLE_STATUSES` zastępuje literalne listy w `lib/db/queries.ts` (`BOARD_OPEN_STATUSES`), `lib/producer-panel-summary.ts`, `lib/large-order-reminders.ts`, `lib/db/inquiry-attachment-access.ts`, `lib/large-order-connection.ts`, `lib/project-quote-actions.ts` i pozostałe miejsca z tą trójką. `OWNER_ACTIVE_STATUSES` zastępuje listy po stronie inwestora: `lib/inquiry-attachment-actions.ts` (`isLockedForOwner`, `OWNER_CAN_CHANGE_SQL`), `lib/panel-login-link-actions.ts`, `lib/project-request-group-actions.ts` (`ACTIVE_STATUSES`, `countActiveRequestsForEmail`), `lib/project-request-actions.ts` (`cancelRequest`).

**Key invariants**:
- Status `pending_review` nie występuje na żadnej liście statusów producenta (`PRODUCER_VISIBLE_STATUSES`). Dodanie go tam jest błędem; test strukturalny i test na wierszu oczekującym to sprawdzają.
- Stan początkowy ustala serwer z sesji i B2B klienta; przeglądarka nie ma pola, które na to wpływa.
- Zatwierdzenie i odrzucenie zmieniają tylko wiersze, które w momencie `UPDATE` mają status `pending_review` (`WHERE status = 'pending_review' RETURNING id`); maile idą tylko, gdy zwrócono wiersze.
- `deadline_at` zapytania po zatwierdzeniu jest zawsze późniejsze niż `approved_at` o 14 dni.
- `review_note` jest pusta poza zapytaniami zamkniętymi odrzuceniem (`staff_closed`).
- Zapytanie z `held_for_review = true` i `approved_at IS NULL` nigdy nie wraca do statusu aktywnego inaczej niż przez `approveGroup`.

**Security model**: bez zmian względem 0070 i 0055. `approveGroup` i `rejectGroup` sprawdzają `session.user.role === 'admin'` i idą przez `withAdminActor` (audyt, 0064). `review_note` widzi inwestor (właściciel zapytania) i admin, producent nigdy. Ostrzeżenie w UI: notatka trafia do inwestora, nie wpisuj danych innych osób. Zdarzenia nie zawierają danych osobowych ani treści notatki.

**Configuration required**: brak nowych zmiennych.

**Critical test scenarios**:
- Gość wysyła grupę: wszystkie zapytania `pending_review`, nie ma maila do producentów, tablica producenta pusta, `submitProjectQuote` odrzuca, verifies **AC-1**, **AC-2**, **AC-5**
- Zalogowany klient z B2B `approved` wysyła grupę: `open`, mail do producentów jak dziś; z B2B `pending` albo `not_submitted`: `pending_review`, verifies **AC-1**
- Gość podaje e mail zweryfikowanego klienta: `pending_review`, verifies **AC-1**
- Przeglądarka próbuje podać status albo `reviewState` w wejściu: ignorowane (pola nie ma w schemacie), verifies **AC-1**
- Wiersz `pending_review` przechodzi przez każdą ścieżkę producenta (tablica, szczegół, podsumowanie panelu, dostęp do plików, przypomnienia, odbiorcy maili): nigdzie go nie ma, verifies **AC-2**
- Test strukturalny: żadna literalna lista `open, quoted, published` poza `lib/project-request-statuses.ts` (TypeScript i SQL w `lib/` i `app/`), verifies **AC-2**
- 15 oczekujących wierszy blokuje 16. wysyłkę tego e maila; anulowanie oczekującej grupy i pojedynczej pozycji zwalnia limit; komunikat o limicie liczy oczekujące, verifies **AC-3**
- Inwestor dołącza, usuwa i podpisuje plik w oczekującej grupie, także po 15 dniach od wysyłki (tymczasowy termin minął): przyjęte; producent po zatwierdzeniu plik widzi, przed nie, verifies **AC-4**
- Gość z samymi zapytaniami `pending_review` dostaje link logujący, verifies **AC-4**
- Inwestor anuluje oczekującą grupę, potem próbuje ją wznowić: `not_reopenable`; zwykły `open` z `held_for_review = false` anulowany i wznowiony działa jak dziś, verifies **AC-13**
- Zatwierdzenie `pending_review` → `open` przy 15 aktywnych zapytaniach tego e maila nie wywołuje wyzwalacza reopen, verifies **AC-3**, **AC-8**
- Równoczesne `addPositionToGroup` i `approveGroup`: nie zostaje wiersz `pending_review` w grupie zatwierdzonej (wyzwalacz i blokada), verifies **AC-12**
- Szczegół zapytania `pending_review` w adminie nie ma przycisków "Zamknij" i "Przedłuż termin"; lista nie pisze "po terminie", verifies **AC-6**, **AC-7**
- Zatwierdzenie grupy z jedną pozycją bez dopasowanych producentów: zablokowane z listą pozycji; po `include` przechodzi, verifies **AC-8**
- Dwa równoczesne zatwierdzenia: jedno zmienia wiersze i wysyła maile, drugie dostaje "już zatwierdzone", verifies **AC-8**, **AC-9**
- Zatwierdzenie po anulowaniu jednej pozycji przez inwestora: anulowana zostaje zamknięta, reszta `open`, verifies **AC-8**
- Odrzucenie bez notatki albo z notatką poniżej 10 znaków: błąd; z notatką: zamknięcie, mail do inwestora, brak maila do producentów, verifies **AC-10**
- Nowa pozycja w grupie z oczekującymi zapytaniami jest `pending_review`; w grupie bez nich `open`, verifies **AC-12**
- Stare zapytania `open` i `published`, zapytanie admina w imieniu klienta, projekt własny, zapytanie o produkt: bez zmian, verifies **AC-13**
- Zdarzenia `project_request_group_submitted` z `reviewState` i `project_request_group_reviewed` bez danych osobowych, verifies **AC-14**

## Build plan

Projektowe podejście z `AGENTS.md` to Facade (etap prototypu), ale ten spec zmienia działający proces na produkcji, więc plan idzie wzorem 0092 i 0093: kawałki po kolei, każdy kończy się buildem, testami i `check:translations` oraz commitem, jedno `/check verify` i jedno wdrożenie na końcu (migracje 0082 i 0083 na prod przed wdrożeniem, bo kod czyta nowy status).

**Kawałek 1: baza i bramka (najcieńszy przebieg od wysyłki do producenta, który go nie widzi)**
- [x] 1. Migracja `0082_request_review_gate.sql` (wartość enumu `pending_review`, `approved_at`, `review_note`, `held_for_review`), migracja `0083_request_review_gate_triggers.sql` (limit 15, pliki, numeracja pozycji z dziedziczeniem stanu), zmiany w `lib/db/schema.ts`; sprawdzone na gałęzi Neon dev, satisfies **AC-3**, **AC-4**, **AC-12**
- [x] 2. `lib/project-request-statuses.ts` z dwiema stałymi i podmiana wszystkich literalnych list w kodzie, plus test strukturalny; `tsc` i testy zielone przed dalszym ciągiem, satisfies **AC-2**
- [x] 3. `lib/project-request-review-gate.ts` (`reviewStateFor`) i zapis statusu oraz `held_for_review` w `submitProjectRequestGroup`; wynik niesie `reviewState`, satisfies **AC-1**
- [x] 4. `addPositionToGroup` bez własnej bramki (dziedziczy przez wyzwalacz), `reopenRequest` odmawia dla niezatwierdzonego zapytania z bramki, satisfies **AC-12**, **AC-13**
- [x] 5. Test "zamknięty domyślnie": wiersz `pending_review` przez tablicę, szczegół, `submitProjectQuote`, podsumowanie panelu, dostęp do plików, odbiorców maili i przypomnień, satisfies **AC-2**
- [x] 6. Strona inwestora: blokady plików i akcji (`isLockedForOwner`, `OWNER_CAN_CHANGE_SQL`), link logujący gościa, `cancelGroup`, `cancelRequest` i komunikat o limicie na `OWNER_ACTIVE_STATUSES`, satisfies **AC-3**, **AC-4**
- [x] 7. Maile przy wysyłce: wariant zespołu (bez terminu) i inwestora, brak maila do producentów przy bramce, satisfies **AC-5**

**Kawałek 2: admin**
- [x] 8. `approveGroup` i `rejectGroup` (jeden `db.batch` z blokadą grupy, idempotentne, `withAdminActor`, kontrola zera dopasowań tuż przed zapisem, notatka), `closeLargeOrder` z `fromStatuses` obejmującym `pending_review` i powodem `staff_closed`, satisfies **AC-8**, **AC-10**
- [x] 9. Maile po decyzji: `notifyProducersOfNewGroup` z zatwierdzenia, `notifyClientOfGroupApproved`, `notifyClientOfGroupRejected`, satisfies **AC-9**, **AC-10**
- [x] 10. Lista i pulpit admina: status, etykieta, filtr, sortowanie od najstarszego, "czeka na zatwierdzenie" zamiast terminu, licznik (`getPendingReviewSummary`); blok "Zatwierdzenie" w szczególe zapytania z dopasowaniami i wyjątkami, bez przycisków "Zamknij" i "Przedłuż termin" dla oczekującego, satisfies **AC-6**, **AC-7**

**Kawałek 3: widok inwestora, zdarzenia, testy**
- [x] 11. Ekran "wysłane" w kreatorze i panel inwestora: stan, tekst o terminie, brak daty przy oczekującym, etykieta odrzucenia z notatką (z `review_note`), satisfies **AC-5**, **AC-11**
- [x] 12. Zdarzenia analityczne (`reviewState`, `project_request_group_reviewed`) w `lib/observability/types.ts`, satisfies **AC-14**
- [x] 13. Teksty w pl, en, de, nl (etykiety, maile, błędy akcji), `npm run check:translations`, satisfies **AC-15**
- [x] 14. E2E: gość wysyła grupę, producent jej nie widzi, admin zatwierdza, producent widzi z terminem; drugi scenariusz z odrzuceniem; zweryfikowany klient omija bramkę (sesja i B2B przez seed jak w specach 0070); anulowanie i próba wznowienia; dopisanie `verify.md`, satisfies **AC-13**, **AC-15**
15. `/check verify`, migracje 0082 i 0083 na prod, jedno wdrożenie, satisfies **AC-15**

## Migration plan

**Strategy**: strangler (nowe wartości i kolumny obok starych, stare zapytania działają bez zmian).
**Phases**:
1. Migracje 0082 i 0083 na prod (dodają wartość enumu i kolumny z domyślną wartością, wyzwalacze rozszerzają listy statusów i dodają dziedziczenie stanu pozycji). Stary kod działa z nimi dalej, bo nikt jeszcze nie zapisuje `pending_review`.
2. Wdrożenie kodu kawałków 1 do 3 w jednym kroku, żeby inwestor nie dostał "czekamy na zatwierdzenie" bez ekranu zatwierdzania w adminie.
**Rollback**: cofnięcie wdrożenia na Vercel. Zapytania `pending_review` utworzone w międzyczasie zostają w bazie bez producentów, widoczne tylko dla admina i inwestora; admin zatwierdza je ręcznym SQL (`UPDATE ... SET status = 'open', approved_at = now(), deadline_at = now() + interval '14 days'`) albo je odrzuca. Dodanych wartości enumu nie usuwa się.
**Risks**: pominięty producent (zapytanie czeka dłużej, niż inwestor oczekuje) przy wolnym zatwierdzaniu, więc licznik i mail do zespołu są częścią zakresu; zapomniana lista statusów w nowej ścieżce producenta (pokrywa test AC-2); zmiana pliku wyzwalacza przez `CREATE OR REPLACE` musi zachować resztę funkcji z 0079.

## Consequences

**Positive**:
- Producenci dostają tylko zapytania, na które admin spojrzał, więc mniej szumu i wyższa jakość.
- Admin decyduje przed wysyłką maili, komu zapytanie pójdzie, zamiast korygować po fakcie.
- Zapytania zweryfikowanych inwestorów nie zwalniają.
- Nowy status jest bezpieczny domyślnie, bez zmian w kodzie producenta.

**Negative / tradeoffs**:
- Pierwsze zapytanie nowego inwestora jest wolniejsze o czas reakcji admina, a przy jednym adminie bez przypomnień dla zespołu (tylko mail i licznik) może leżeć dłużej niż dzień.
- Inwestor może obejść bramkę, dodając pozycje (`addPositionToGroup`) do grupy, która nie ma już oczekujących zapytań (świadoma decyzja zakresu, patrz Follow-up).
- Odrzucenie zamyka całość grupy; nie ma zwrotu do poprawy ani zatwierdzenia pojedynczych pozycji.
- Wartość enumu `pending_review` jest też widoczna dla `bulk_product_inquiry`, który jej nie używa.
- Zamiana około 15 literalnych list statusów na dwie stałe dotyka wielu plików naraz (mechanicznie, ale szeroko), więc robi ją osobny, zielony krok przed resztą.
- `review_note` to wolny tekst admina czytany przez inwestora; pomyłka w treści idzie do klienta.

**Neutral**:
- Spec 0070: AC-9 (termin od złożenia) i AC-24 (mail do producentów od razu) mają wyjątek dla zapytań z bramką.
- Zapytania `open` mogą mieć `approved_at` NULL (wszystko sprzed wdrożenia i zapytania zweryfikowanych).
- Nowe pola zdarzeń w `lib/observability/types.ts`.

## Follow-up

- [ ] Wskazówka dla inwestora, jak ominąć bramkę: link do weryfikacji B2B (`panel/verification`, formularz `ClientB2bDetailsForm`) w ekranie "wysłane" i mailu oczekującego (gość ma najpierw założyć konto). Decyzja o treści i miejscu osobno.
- [ ] Przypomnienie dla zespołu, gdy zapytanie czeka dłużej niż doba (punkt w zadaniu `large-orders-reminders`, jeden raz dzięki `project_notification_log`). Nie wybrane w tym specu, do rozważenia, gdy ruch wzrośnie.
- [ ] Rozstrzygnąć, czy `addPositionToGroup` do zatwierdzonej grupy niezweryfikowanego inwestora też ma przechodzić bramkę (dziś nie, AC-12).
- [ ] Osobny `/architect`: dopasowanie jako filtr (0093 Follow-up) zmienia zakres bloku "Zatwierdzenie" (dopasowani i spoza profilu).
- [ ] Spec 0070 i 0092: dopisać w ich statusie, które AC zmienia ten spec.
- [ ] `/sync`: reguła w `AGENTS.md`, że `pending_review` jest stanem zamkniętym domyślnie i nigdy nie trafia na listy statusów producenta, a zatwierdzenie żyje w `approveGroup`.
- [ ] Wiersz w `docs/scope/produkcja.md` dla tej funkcji (brak wiersza, spec jest samodzielny do czasu `/scope`).
