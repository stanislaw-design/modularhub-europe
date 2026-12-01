# Review, kierunek-inwestycje (spec 0091 only), 2026-11-23

**Reviewed by**: Sonnet 5.5 (author on another model)
**Scope**: 31 files (spec 0091 paths, excluding public/help binaries), branch vs 8862b54
**Verdict**: Approve with nits

## Summary
Adds producer Help tutorials (two Polish tutorials, search over a server-built index, tutorial page with zoomable screenshots, Accordion `openIds` mode, `help_tutorial_opened` event) plus a Playwright script that seeds fictional data and shoots the screenshots. Access control, translations (22 identical keys in four locales, valid plurals incl. `=0`), fictional seed data and dev/staging guard are sound. No blockers or majors; the findings are robustness gaps in the screenshot script and the search hydration race.

## Minor
### 🟡 Search input typed before hydration is silently lost, `components/support/HelpSearch.tsx:70-84`
**Problem**: The input is controlled (`value={query}`, state starts ""). Text typed before hydration is not propagated to state; after hydration the field and the filter disagree (field may show text while everything is visible, or the text is reset).
**Why it matters**: Real on slow phones (author saw it once). Acceptable limitation, not data loss, but the "Pomoc" page is exactly what a frustrated user opens.
**Suggested fix**: Cheap: keep a ref to the input and in a mount `useEffect` call `setQuery(ref.current.value)` when it is non-empty (Input must forward refs, or read via `document.getElementById(inputId)`).

### 🟡 Cleanup skipped when `browser.close()` throws, `scripts/help-screenshots.ts:488-491`
**Problem**: `finally { await browser.close(); await cleanOnce(); }`. If `close()` rejects (crashed browser), `cleanOnce()` never runs and the seeded user/producer/sessions stay in the dev DB.
**Suggested fix**: Run cleanup first, or wrap `browser.close()` in `.catch(() => undefined)`.

### 🟡 SIGINT during seeding leaves rows, `scripts/help-screenshots.ts:462-466`
**Problem**: The SIGINT handler runs `cleanup()` immediately and exits 130, but `seed()` may still be mid-flight (inserts continue after the delete steps ran, or the process exits first). Also the handler is registered before `seed` and `main` never awaits the in-flight work.
**Suggested fix**: Have the handler set a flag / await the main promise's finally instead of calling `cleanup` and `process.exit` itself, or make seeding the first step after handler registration and await it before cleanup.

### 🟡 Cleanup does not cover `email_message`, and quote submit sends a real team email, `scripts/help-screenshots.ts:119-140`, `lib/project-quote-actions.ts:342-358`
**Problem**: `emailMessage.producerId` is a NOT NULL FK to `producer` without cascade (`lib/db/schema.ts:2926`). If any step queues a tracked producer email, `producer` delete fails (logged only, rows remain). Separately, submitting the variant triggers `notifyTeamOfNewQuote` to `OPERATIONS_NOTIFY_EMAIL`/`ADVISOR_NOTIFY_EMAIL` if `RESEND_API_KEY` is in `.env.local`, so each screenshot run mails the real team about a fictional offer (producer name and fictional project).
**Suggested fix**: Add an `emailMessage` delete by `producerId` before the producer delete; document or suppress the mail (run with `RESEND_API_KEY` unset, e.g. `RESEND_API_KEY= tsx ...`, or have the script refuse when it is set).

### 🟡 Analytics event fired during render, `app/[locale]/producer/panel/help/[slug]/page.tsx:32-33`
**Problem**: `trackEvent` inside a server component render is re-executed on any re-render of the segment (router refresh, revalidation, double render in dev) and cannot distinguish a view from a bot/prefetch hit with a session. Counts will be inflated slightly.
**Why it matters**: Low; auth-gated so bots are unlikely, and it is the same pattern as other pages. Acceptable, but the event name says "opened" and will be read as unique opens.
**Suggested fix**: Accept and note in the event docs, or fire from a small client effect once per mount.

### 🟡 `action.text` used as React key without a uniqueness test, `components/support/HelpTutorialPage.tsx:91`, `lib/help/tutorials.test.ts:28`
**Problem**: Two actions with identical text in one step would collide. Content is static today, test checks unique step ids but not action texts.
**Suggested fix**: Use `index` combined with step id as key, or add a uniqueness assertion.

## Nits
- ⚪ `components/support/HelpTutorialPage.tsx:49` nav `aria-label` equals the visible h2 inside it, so screen readers announce it twice; drop one.
- ⚪ `components/support/HelpSearch.tsx:111` the live region updates on every keystroke without debounce (chatty for screen readers); also not linked to the input via `aria-describedby`.
- ⚪ `components/ui/Accordion.tsx:34` in `ruled` variant filtered FAQ rows renumber (01, 02...) while searching; fine, but numbering no longer matches the full list.
- ⚪ `app/[locale]/producer/panel/help/[slug]/page.tsx:17` `generateMetadata` runs before the session gate and returns the tutorial title to unauthenticated requests (titles are not sensitive, noindex is set).

## Strengths
- Access control is correct: `requirePanelProducerSession` redirects clients and admins, unknown slug and non-producer tutorial give `notFound()`, event fires only after both checks, with slug and a whitelisted source only (no typed text).
- Accordion `openIds`: key stays stable while a row remains forced open, so user collapse state survives typing; the remount only happens on open/closed transitions and focus is in the search input at that time. Existing uses (no `openIds`) keep original keys and `defaultOpen` behavior unchanged.
- Search: server render shows everything (works without JS), `hidden` is honored (Tailwind v4 preflight uses `!important` for `[hidden]`), diacritics/ł normalization, `useId` ids valid. Index payload is small (two tutorials of text plus eight FAQ entries).
- Seed data is clearly fictional (`example.test`, `example.com`, +48 500 000 000, "Anna Przykładowa"), the guard blocks anything except dev and the staging branch, the script writes only PNGs to disk (no cookies/secrets), fails with a named step instead of shooting without markers, and cleanup logs failures per table. All referenced screenshot files exist.
- Messages: four locales have identical `HelpTutorials` keys; plural categories correct (`one few many other` for pl, `one other` plus `=0` elsewhere).

## Test coverage
Good: component tests for search behavior (including no-JS render, Escape, multi-word, section hiding), Accordion openIds, page route (auth, 404, event payload), tutorial data integrity (image files, marker sequence), and an E2E covering the flow, zoom and lazy images via `expect.poll` on `naturalWidth` rather than fixed sleeps. Untested: the pre-hydration typing case, `action.text` uniqueness, and the screenshot script itself (acceptable for a dev tool).
