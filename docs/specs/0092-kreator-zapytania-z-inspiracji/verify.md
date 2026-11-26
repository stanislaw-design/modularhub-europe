# Verify: kreator zapytania z inspiracji · spec 0092 · updated 2026-11-26
_Kroki z kryteriów akceptacji specu 0092. `/check verify` je uruchamia, `/test` utrwala te trwałe._

## Kawałek 1: baza i serwer grupy (bez interfejsu)

Kawałek 1 nie ma ekranu. Nic w interfejsie nie woła jeszcze `submitProjectRequestGroup`, więc kroki poniżej sprawdzają bazę, akcję i maile przez testy oraz zapytania SQL na bazie dev (projekt modularhub-dev).

### Komendy
- [ ] `npm run db:migrate` (z `.env.local`, baza dev) → brak nowych migracji do uruchomienia, 0079 jest już zastosowana → AC-14
- [ ] SQL na dev: `select count(*) from information_schema.columns where table_name = 'project_request' and column_name in ('group_id','position_index','inspiration_product_id','inspiration_name','inspiration_image_url','position_note')` → 6 → AC-14, AC-15
- [ ] SQL na dev: `select tgname from pg_trigger where tgrelid = 'project_request'::regclass and not tgisinternal` → jest `project_request_group_position` obok `project_request_email_limit` → AC-14, AC-26
- [ ] SQL na dev: `select position('>= 15' in pg_get_functiondef('enforce_bulk_request_email_limit'::regproc)) > 0` → true → AC-16
- [ ] `npx vitest run lib/db/project-request-group-schema.test.ts` (PowerShell, ścieżka `C:\...`) → przechodzi: pozycje 1..N w kolejności batcha, jedenasta pozycja odrzucona (`project_request_group_full`), z dwóch równoczesnych dodań przy 9 pozycjach przechodzi jedno, limit 15 na e mail, błąd limitu w środku `db.batch` cofa grupę i wszystkie zapytania → AC-14, AC-16, AC-17, AC-26
- [ ] Ten sam plik → pliki wspólne grupy: 10 przechodzi, 11. odrzucony; limit 60 MB liczony tylko z plików grupy; grupa przyjmuje pliki, dopóki przyjmuje je choć jedno zapytanie, admin zawsze; pliki zapytania i `bulk_product_inquiry` działają jak przed zmianą; dopisek ponad 200 znaków odrzucony → AC-10, AC-18, AC-28
- [ ] `npx vitest run lib/project-request-group-actions.test.ts` → przechodzi: jedna grupa i N zapytań z kopią danych ogólnych, nadpisania okna i standardu na pozycji, nazwa i okładka inspiracji z bazy, nazwa z przeglądarki bez zdjęcia dla usuniętego produktu, przy limicie `email_limit` z `remaining` i nic nie zapisane, błąd maila nie zmienia wyniku, zdarzenie bez e maila → AC-13, AC-14, AC-15, AC-17, AC-27
- [ ] `npx vitest run lib/inquiry-attachment-actions.test.ts lib/inquiry-attachment-token.test.ts` → przechodzi: token `group` otwiera tylko grupę, token zapytania nie otwiera grupy, właściciel to klient któregokolwiek zapytania grupy, producent nie widzi plików grupy po jej id, wgranie i usunięcie pliku wspólnego ustawia `attachments_changed_at` we wszystkich zapytaniach grupy → AC-10, AC-18
- [ ] `npx vitest run lib/notifications/large-order-group.test.ts lib/notifications/templates` → przechodzi: inwestor dostaje jeden mail w języku strony z listą pozycji i liczbą sztuk, zespół jeden mail z liczbą dopasowanych producentów przy każdej pozycji, każdy producent jeden mail tylko ze swoimi zapytaniami, w swoim języku → AC-19, AC-20, AC-21
- [ ] `npm run build`, `npm run test`, `npm run check:translations` → przechodzą → AC-28

### Ręcznie (opcjonalnie, mail na żywo)
- [ ] Z `RESEND_API_KEY` i `OPERATIONS_NOTIFY_EMAIL` ustawionymi na własne adresy wywołać `submitProjectRequestGroup` ze skryptu `tsx --env-file=.env.local` z dwiema pozycjami (dom i sauna) na własny e mail → jeden mail do inwestora z dwiema miniaturami, jeden mail do zespołu; potem usunąć wiersze testowe z dev → AC-19, AC-20

## Acceptance-criteria coverage (kawałek 1)
- AC-10: pliki z etykietą i dopiskiem, limit 10 plików wspólnych
- AC-13, AC-14: atomowy `db.batch`, grupa i N zapytań, numer pozycji z bazy
- AC-15: nazwa i okładka inspiracji z bazy, nazwa awaryjna bez zdjęcia
- AC-16, AC-17: limit 15, `remaining`, nic nie powstaje po odrzuceniu
- AC-18: plik wspólny grupy, znacznik zmian we wszystkich zapytaniach grupy (ukrycie przez admina w adminie dopiero w kawałku 3)
- AC-19, AC-20, AC-21: trzy maile zbiorcze
- AC-26: pełna grupa i wyścig na poziomie bazy (`addPositionToGroup` w kawałku 4)
- AC-27: zdarzenie serwerowe `project_request_group_submitted`
- AC-28: dotychczasowe zapytania, pliki i limity działają, build, testy i tłumaczenia przechodzą

Kroki dla kawałków 2 do 4 (kreator, producent i admin, panel inwestora) dopisze `/develop` przy ich budowie.
