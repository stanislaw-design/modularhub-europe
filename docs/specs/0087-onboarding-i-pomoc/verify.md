# Verify: onboarding i pomoc · spec 0087 · updated 2026-11-21

_Steps derived from spec 0087 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._
_Covers Etap 1 (fundament) and Etap 2 (zgłoszenia). Etap 3 (onboarding) and Etap 4 (maile powitalne, retencja) are not built yet; their steps come in a later run._

## UI / manual

- [ ] Open `/pl/help` without a session → page has FAQ for login problems, phone `tel:` link, guest form with email field; HTML has `<meta name="robots" content="noindex, nofollow">` → AC-16
- [ ] `/pl/login` and the "Sprawdź swoją skrzynkę" screen after login, client registration and producer registration each show a link to `/pl/help`; the site footer (Platforma) has "Pomoc" → AC-16
- [ ] Open `/pl/help` with a producer or client session → link "przejdź do Pomocy w swoim panelu" points to that panel's Help → AC-16
- [ ] Guest form: submit empty → errors for email, category, description. Category list has only "Logowanie" and "Inne", no screenshot picker → AC-17
- [ ] Guest form filled with `from=/pl/panel/inquiries?token=x` in the address → success with `ZG-…` number; `support_ticket` row has `actor_kind = guest`, `page_path = /pl/panel/inquiries` (no query), `ip_hash` set on Vercel (null locally) → AC-18, AC-19, AC-21
- [ ] Fill the hidden `website` field (DevTools) and submit → success screen, no row saved, no mail → AC-21
- [ ] Fourth guest ticket from the same email within one hour → message with the phone number, no row → AC-21
- [ ] Producer panel: menu has "Pomoc" at the bottom → `/pl/producer/panel/help?from=<current page>`; page shows producer FAQ (8 questions), "Coś nie działa?" with `tel:` and "w pilnych sprawach", 1 business day promise, form → AC-14, AC-15
- [ ] Producer categories: Logowanie, Produkty, Zlecenia i oferty, Profil i weryfikacja, Pliki, Inne → AC-17
- [ ] Producer ticket with 2 PNG screenshots from `/pl/producer/panel/help?from=/pl/producer/panel/products&errorId=abc123` → success; row has `user_id`, `error_id = abc123`, `page_path = /pl/producer/panel/products`; 2 rows in `support_ticket_attachment` with keys `support/<ticket id>/…` → AC-17, AC-18, AC-20
- [ ] Screenshot over 5 MB or a non image file → rejected in the form before sending → AC-17
- [ ] Client panel: menu "Pomoc" → `/pl/panel/help` with investor FAQ, "Jak to działa" in 4 steps, form with client categories → AC-14, AC-15
- [ ] With `OPERATIONS_NOTIFY_EMAIL` set: after a ticket the author gets "Otrzymaliśmy Twoje zgłoszenie ZG-…" in their language (copy of the description only for a logged in author), and the team gets a Polish mail with full context and a link to `/pl/internal/support/<id>` → AC-19
- [ ] Every transactional email footer has a "Pomoc" link to `/help` (HTML and text) → AC-13
- [ ] Admin: menu "Zgłoszenia" with a count of `new` tickets; `/pl/internal/support` lists newest first, default filter "Otwarte" (new and in progress) → AC-22
- [ ] Admin detail: description, context, screenshots open through a signed link (download), error id (Sentry link when `SENTRY_ORG` is set), "Odpowiedz" opens `mailto:` with the number in the subject; a guest ticket shows an account with the same email if one exists → AC-22
- [ ] Admin changes status to "W toku", then "Rozwiązane", then back → `resolved_at` set, then cleared; each change adds one `audit_log` row (`table_name = support_ticket`, only status, note, resolved_at, actor = admin) → AC-22
- [ ] Producer or client opening `/pl/internal/support` is redirected away → AC-22
- [ ] Client tries to cancel a request that cannot be cancelled (and the other three "Skontaktuj się z ModularHub" cases) → message has a link "Napisz do nas przez Pomoc" to their panel Help with `from` → AC-23
- [ ] Throw an error inside a panel page → panel `error.tsx` shows "Coś poszło nie tak", "Spróbuj ponownie" and "Zgłoś problem"; the report link opens Help with `from` and `errorId`, and the form sends that `error_id` → AC-23
- [ ] All new screens read correctly in en, de and nl (switch language in the panel) → AC-25

## Commands

- [ ] `npx vitest run lib/safe-internal-path.test.ts lib/observability/errors.test.ts` (from PowerShell at `C:\…`) → all pass; `//evil.com`, `/\evil.com`, `https://evil.com`, `javascript:` rejected, `/pl/panel?x=1` accepted → AC-1, AC-6, AC-18
- [ ] `npx vitest run lib/i18n/messages.test.ts` → en, de, nl have the same keys as pl → AC-25
- [ ] Query dev DB: tables `support_ticket`, `support_ticket_attachment`, columns `users.onboarding_guide_hidden_at`, `users.welcome_email_sent_at`, `upload_intent.support_ticket_id`, trigger `support_ticket_audit` exist → AC-5, AC-10, AC-20, AC-22
- [ ] Before release: migrations `0074` and `0075` run on production through CI (`db:migrate`) and `OPERATIONS_NOTIFY_EMAIL` is set on production → AC-19

## Acceptance-criteria coverage

- AC-1, AC-6 (only `safeInternalPath` so far; default `callbackUrl` changes come in Etap 3) · AC-13 · AC-14 · AC-15 (producer "Pokaż przewodnik ponownie" comes in Etap 3) · AC-16 · AC-17 · AC-18 · AC-19 · AC-20 · AC-21 · AC-22 · AC-23 · AC-25 (texts of Etap 1 and 2; event `onboarding_guide_hidden` is wired in Etap 3)
- Not yet covered: AC-2 to AC-5, AC-7 to AC-12, AC-24 (Etap 3 and 4)
