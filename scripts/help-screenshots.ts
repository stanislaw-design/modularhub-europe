// Spec 0091 AC-10 do AC-12: zrzuty ekranu do poradników w Pomocy producenta.
//
//   npm run help:screenshots                  (wszystkie poradniki)
//   npm run help:screenshots -- first-offer   (tylko jeden)
//
// Wymaga działającego `next dev` na localhost:3000 (albo HELP_SCREENSHOTS_BASE_URL) i bazy dev
// w DATABASE_URL (.env.local). Skrypt zakłada fikcyjnego producenta „Przykładowa Firma Modułowa”
// i dwa fikcyjne projekty ModularHub, przechodzi kroki w prawdziwym panelu (w ciemnym motywie,
// okno 1440 × 900), przed każdym zdjęciem rysuje ramki i ponumerowane znaczniki na prawdziwych
// elementach i zapisuje pliki do public/help/<rola>/<slug>/<NN>.png. Na końcu, także po błędzie
// albo Ctrl+C, usuwa wszystko, co założył. Gdy element nie zostanie znaleziony, kończy się błędem
// z nazwą kroku, zamiast zapisać zrzut bez znacznika.
//
// Uwaga o mailach: wysłanie wariantu w poradniku `first-offer` robi, że serwer `next dev` (nie ten
// skrypt) wysyła do zespołu prawdziwy mail o nowej ofercie, jeśli ma ustawiony RESEND_API_KEY.
// Dlatego skrypt odmawia startu tego poradnika, dopóki nie potwierdzisz, że `next dev` działa bez
// klucza (PowerShell: `$env:RESEND_API_KEY=''; npm run dev`, potem
// `$env:HELP_SCREENSHOTS_DEV_MAIL_OFF='1'; npm run help:screenshots -- first-offer`).

import { mkdir } from "node:fs/promises";
import path from "node:path";
import { type Browser, chromium, type Locator, type Page } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { assertDevOrStagingDatabase } from "@/lib/db/dev-database-guard";
import {
  auditLog,
  emailMessage,
  producer,
  producerCapacityProfile,
  producerCertification,
  producerDeliveryCountry,
  producerMember,
  projectNotificationLog,
  projectQuote,
  projectRequest,
  projectRequestProducerOverride,
  projectRequestView,
  sessions,
  users,
} from "@/lib/db/schema";
import { listAllTutorials, type Tutorial, type TutorialSlug } from "@/lib/help/tutorials";
import { THEME_COOKIE_NAME } from "@/lib/theme";

const BASE_URL = process.env.HELP_SCREENSHOTS_BASE_URL ?? "http://localhost:3000";
const VIEWPORT = { width: 1440, height: 900 };
const DAY = 24 * 3_600_000;
const NAV_TIMEOUT = 120_000;
const COMPANY_NAME = "Przykładowa Firma Modułowa";
const PROJECT_TITLE = "Resort przykładowy, 24 domki";
const OLDER_PROJECT_TITLE = "Osiedle przykładowe, 12 domów";
const VARIANT_LABEL = "Pod klucz";

// Wszystko, co skrypt zakłada; sprzątanie usuwa dokładnie te wiersze (AC-12).
const ids = {
  userId: crypto.randomUUID(),
  producerId: crypto.randomUUID(),
  token: crypto.randomUUID(),
  projectId: crypto.randomUUID(),
  olderProjectId: crypto.randomUUID(),
};
const requestIds = [ids.projectId, ids.olderProjectId];

function isoDay(offsetDays: number): string {
  return new Date(Date.now() + offsetDays * DAY).toISOString().slice(0, 10);
}

async function seed(initialCapacityStatus: "not_submitted" | "approved") {
  const now = Date.now();
  await db.insert(users).values({
    id: ids.userId,
    email: `help-screenshots-${ids.userId}@example.test`,
    phone: "+48000000091",
    role: "producer",
    emailVerified: new Date(),
  });
  await db.insert(producer).values({
    id: ids.producerId,
    userId: ids.userId,
    nip: `HS${ids.producerId.slice(0, 8)}`,
    name: COMPANY_NAME,
    countryCode: "PL",
    technology: "szkielet-drewniany",
  });
  await db.insert(producerMember).values({ producerId: ids.producerId, userId: ids.userId });
  await db.insert(producerCapacityProfile).values({ producerId: ids.producerId, volumeVerificationStatus: initialCapacityStatus });

  const project = {
    isPlatformOwned: true,
    contactName: "Anna Przykładowa",
    contactEmail: "projekty@example.com",
    contactPhone: "+48 500 000 000",
    projectType: "resort" as const,
    families: ["dom" as const],
    status: "open" as const,
  };
  await db.insert(projectRequest).values([
    {
      ...project,
      id: ids.projectId,
      title: PROJECT_TITLE,
      countryCode: "NL",
      unitCount: 24,
      floorAreaM2Min: 45,
      floorAreaM2Max: 60,
      completionStandard: "pod-klucz",
      locationDetail: "Zelandia, przy plaży",
      startWindowFrom: isoDay(90),
      startWindowTo: isoDay(120),
      deliveryWindowFrom: isoDay(210),
      deliveryWindowTo: isoDay(270),
      createdAt: new Date(now - 2 * 3_600_000),
      deadlineAt: new Date(now + 14 * DAY),
    },
    {
      ...project,
      id: ids.olderProjectId,
      title: OLDER_PROJECT_TITLE,
      countryCode: "DE",
      unitCount: 12,
      completionStandard: "deweloperski",
      createdAt: new Date(now - 6 * DAY),
      deadlineAt: new Date(now + 9 * DAY),
    },
  ]);
  await db.insert(projectRequestProducerOverride).values(
    requestIds.map((projectRequestId) => ({
      projectRequestId,
      producerId: ids.producerId,
      mode: "include" as const,
      createdByUserId: ids.userId,
    })),
  );
  // Starszy projekt już otwarty, więc etykieta „Nowe” stoi tylko przy nowym.
  await db.insert(projectRequestView).values({ projectRequestId: ids.olderProjectId, userId: ids.userId });
  await db.insert(sessions).values({ sessionToken: ids.token, userId: ids.userId, expires: new Date(now + DAY) });
}

// Kolejność jak w e2e/pulpit-producenta-0089.spec.ts, plus tabele, do których piszą kroki poradników.
async function cleanup() {
  const steps: Array<[string, () => Promise<unknown>]> = [
    ["sessions", () => db.delete(sessions).where(eq(sessions.sessionToken, ids.token))],
    ["projectRequest refs", () => db.update(projectRequest).set({ selectedQuoteId: null, platformMarkedQuoteId: null }).where(inArray(projectRequest.id, requestIds))],
    ["projectNotificationLog", () => db.delete(projectNotificationLog).where(inArray(projectNotificationLog.projectRequestId, requestIds))],
    ["projectRequestView", () => db.delete(projectRequestView).where(inArray(projectRequestView.projectRequestId, requestIds))],
    ["projectQuote", () => db.delete(projectQuote).where(inArray(projectQuote.projectRequestId, requestIds))],
    ["projectRequestProducerOverride", () => db.delete(projectRequestProducerOverride).where(inArray(projectRequestProducerOverride.projectRequestId, requestIds))],
    ["projectRequest", () => db.delete(projectRequest).where(inArray(projectRequest.id, requestIds))],
    ["emailMessage", () => db.delete(emailMessage).where(eq(emailMessage.producerId, ids.producerId))],
    ["producerCertification", () => db.delete(producerCertification).where(eq(producerCertification.producerId, ids.producerId))],
    ["producerDeliveryCountry", () => db.delete(producerDeliveryCountry).where(eq(producerDeliveryCountry.producerId, ids.producerId))],
    ["producerCapacityProfile", () => db.delete(producerCapacityProfile).where(eq(producerCapacityProfile.producerId, ids.producerId))],
    ["producerMember", () => db.delete(producerMember).where(eq(producerMember.producerId, ids.producerId))],
    ["producer", () => db.delete(producer).where(eq(producer.id, ids.producerId))],
    ["auditLog", () => db.delete(auditLog).where(eq(auditLog.actorUserId, ids.userId))],
    ["users", () => db.delete(users).where(eq(users.id, ids.userId))],
  ];
  const failures: string[] = [];
  for (const [name, run] of steps) {
    try {
      await run();
    } catch (error) {
      failures.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (failures.length > 0) {
    console.error(`[help-screenshots] Sprzątanie niepełne (użytkownik ${ids.userId}):\n  ${failures.join("\n  ")}`);
  } else {
    console.log("[help-screenshots] Dane tymczasowe usunięte.");
  }
}

// ---------------------------------------------------------------------------------------------
// Nakładka znaczników (AC-11)

class StepError extends Error {}

type MarkerBox = { x: number; y: number; width: number; height: number; n: number };
const BADGE = 30;
const PAD = 4;

// Znacznik stoi na lewo od ramki (nie zasłania etykiety pola). Gdy tam nie ma miejsca albo
// wchodzi na inną ramkę (np. sąsiednie przyciski Popraw i Wycofaj), próbujemy prawej strony,
// a na końcu miejsca nad lewym górnym rogiem.
function placeBadges(boxes: MarkerBox[]): Array<MarkerBox & { badgeLeft: number; badgeTop?: number }> {
  const rings = boxes.map((box) => ({ x: box.x - PAD, y: box.y - PAD, w: box.width + PAD * 2, h: box.height + PAD * 2 }));
  const overlaps = (x: number, y: number) =>
    rings.some((ring) => x < ring.x + ring.w && x + BADGE > ring.x && y < ring.y + ring.h && y + BADGE > ring.y);
  return boxes.map((box, index) => {
    const ring = rings[index]!;
    const top = Math.max(4, ring.y + Math.min(ring.h, 38) / 2 - BADGE / 2);
    const leftX = ring.x - BADGE - 8;
    if (leftX >= 4 && !overlaps(leftX, top)) return { ...box, badgeLeft: leftX };
    const rightX = ring.x + ring.w + 8;
    if (rightX + BADGE <= VIEWPORT.width - 4 && !overlaps(rightX, top)) return { ...box, badgeLeft: rightX };
    return { ...box, badgeLeft: Math.max(4, ring.x - BADGE / 2), badgeTop: Math.max(4, ring.y - BADGE / 2) };
  });
}


async function markAndShoot(page: Page, tutorial: Tutorial, stepId: string, targets: Locator[]) {
  const index = tutorial.steps.findIndex((step) => step.id === stepId);
  const step = tutorial.steps[index];
  if (!step) throw new StepError(`${tutorial.slug}/${stepId}: kroku nie ma w lib/help/tutorials.ts`);
  const expectedMarkers = Math.max(0, ...step.actions.map((action) => action.marker ?? 0));
  if (targets.length !== expectedMarkers) {
    throw new StepError(`${tutorial.slug}/${stepId}: treść ma ${expectedMarkers} znaczników, plan zrzutu ${targets.length}`);
  }

  const boxes: MarkerBox[] = [];
  for (const [i, target] of targets.entries()) {
    try {
      await target.waitFor({ state: "visible", timeout: 30_000 });
    } catch {
      throw new StepError(`${tutorial.slug}/${stepId}: nie znaleziono elementu dla znacznika ${i + 1} (${target.toString()})`);
    }
    const box = await target.boundingBox();
    if (!box || box.y < 0 || box.y + Math.min(box.height, 40) > VIEWPORT.height || box.x < 0 || box.x > VIEWPORT.width) {
      throw new StepError(`${tutorial.slug}/${stepId}: znacznik ${i + 1} jest poza oknem (${JSON.stringify(box)})`);
    }
    // Element może być w oknie, a mimo to schowany za krawędzią przewijanego okna dialogowego.
    const uncovered = await target.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.left + Math.min(rect.width / 2, 24), rect.top + Math.min(rect.height / 2, 12));
      const row = element.closest("tr");
      // Wiersz listy ma link rozciągnięty na całość (after:absolute), więc trafienie w ten sam wiersz jest w porządku.
      return Boolean(hit) && (hit === element || element.contains(hit) || Boolean(hit?.contains(element)) || (row !== null && hit?.closest("tr") === row));
    });
    if (!uncovered) {
      throw new StepError(`${tutorial.slug}/${stepId}: znacznik ${i + 1} jest zasłonięty (${target.toString()})`);
    }
    boxes.push({ ...box, n: i + 1 });
  }

  const placed = placeBadges(boxes);
  await page.evaluate((items) => {
    const color = getComputedStyle(document.documentElement).getPropertyValue("--brand-orange").trim() || "#fca311";
    const layer = document.createElement("div");
    layer.id = "help-screenshot-markers";
    layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647;";
    for (const item of items) {
      const pad = 4;
      const ring = document.createElement("div");
      ring.style.cssText = `position:fixed;left:${item.x - pad}px;top:${item.y - pad}px;width:${item.width + pad * 2}px;height:${item.height + pad * 2}px;border:3px solid ${color};border-radius:8px;box-shadow:0 0 0 2px rgba(0,0,0,.55);`;
      const badge = document.createElement("div");
      const top = Math.max(4, item.y - pad + Math.min(item.height + pad * 2, 38) / 2 - 15);
      const left = item.badgeLeft;
      const badgeTop = item.badgeTop ?? top;
      badge.textContent = String(item.n);
      badge.style.cssText = `position:fixed;left:${left}px;top:${badgeTop}px;width:30px;height:30px;border-radius:999px;background:${color};color:#000;font:700 16px/30px Inter,Arial,sans-serif;text-align:center;box-shadow:0 0 0 2px #000;`;
      layer.append(ring, badge);
    }
    document.body.append(layer);
  }, placed);

  const file = path.join(process.cwd(), "public", step.image.src);
  await mkdir(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file });
  await page.evaluate(() => document.getElementById("help-screenshot-markers")?.remove());
  console.log(`[help-screenshots] ${tutorial.slug} krok ${index + 1} (${stepId}) -> ${step.image.src}`);
}

async function settle(page: Page) {
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.waitForTimeout(500);
}

async function goto(page: Page, pathname: string, ready: Locator) {
  await page.goto(`${BASE_URL}${pathname}`, { timeout: NAV_TIMEOUT });
  await ready.waitFor({ state: "visible", timeout: NAV_TIMEOUT });
  await settle(page);
}

// Przewija tak, żeby element był blisko góry okna (z zapasem na znacznik).
async function scrollToTop(locator: Locator, offset = 120) {
  await locator.evaluate((element, gap) => {
    // Bez nazwanych funkcji w środku: tsx dokleja do nich `__name`, którego w przeglądarce nie ma.
    let scroller: Element | null = null;
    for (let el = element.parentElement; el && !scroller; el = el.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight) scroller = el;
    }
    const rect = element.getBoundingClientRect();
    if (scroller) {
      scroller.scrollTop += rect.top - scroller.getBoundingClientRect().top - gap / 2;
    } else {
      window.scrollBy(0, rect.top - gap);
    }
  }, offset);
  await locator.page().waitForTimeout(400);
}

function sidebar(page: Page) {
  return page.getByRole("navigation", { name: "Panel producenta" });
}

function mainArea(page: Page) {
  return page.locator("main");
}

// ---------------------------------------------------------------------------------------------
// Poradnik „Jak zacząć: uzupełnij profil firmy” (AC-14)

async function shootGettingStarted(page: Page, tutorial: Tutorial) {
  await goto(page, "/pl/producer/panel", page.getByRole("heading", { level: 1 }));
  const accountButton = page.getByRole("button", { name: `Menu konta: ${COMPANY_NAME}` }).filter({ visible: true }).first();
  await accountButton.click();
  const settingsLink = page.getByRole("link", { name: "Ustawienia firmy" }).filter({ visible: true }).first();
  await settingsLink.waitFor({ state: "visible" });
  await page.waitForTimeout(300);
  await markAndShoot(page, tutorial, "settings-open", [accountButton, settingsLink]);
  await settingsLink.click();

  await page.getByRole("heading", { name: "Dane firmy" }).waitFor({ state: "visible", timeout: NAV_TIMEOUT });
  await settle(page);
  const companyName = page.getByLabel("Nazwa firmy");
  const technology = page.locator('button[aria-haspopup="listbox"]').first();
  const saveCompany = page.getByRole("button", { name: "Zapisz zmiany" });
  await markAndShoot(page, tutorial, "company-data", [companyName, technology, saveCompany]);
  await saveCompany.click();
  await page.getByText("Zapisano.").first().waitFor({ state: "visible", timeout: 60_000 });

  const certName = page.getByLabel("Nazwa certyfikatu");
  const certIssuer = page.getByLabel("Wystawca (opcjonalnie)");
  const addCert = page.getByRole("button", { name: "Dodaj certyfikat" });
  await scrollToTop(page.getByRole("heading", { name: "Certyfikaty firmy" }), 200);
  await certName.fill("ISO 9001");
  await certIssuer.fill("Przykładowa jednostka certyfikująca");
  await markAndShoot(page, tutorial, "certificate", [certName, certIssuer, addCert]);
  await addCert.click();
  await page.getByText("Deklaracja producenta, niepotwierdzona").first().waitFor({ state: "visible", timeout: 60_000 });

  const capacityLink = sidebar(page).getByRole("link", { name: /^Moce produkcyjne/ });
  await page.evaluate(() => window.scrollTo(0, 0));
  await capacityLink.click();
  const countries = page.getByRole("group", { name: "Kraje dostawy" });
  await countries.waitFor({ state: "visible", timeout: NAV_TIMEOUT });
  await settle(page);
  for (const country of [/Polska/, /Niemcy/, /Holandia/]) {
    await countries.getByRole("checkbox", { name: country }).check();
  }
  await markAndShoot(page, tutorial, "capacity-countries", [capacityLink, countries]);

  const units = page.getByLabel(/Moc przerobowa/);
  const lines = page.getByLabel("Linie produkcyjne");
  const addTier = page.getByRole("button", { name: "Dodaj przedział" });
  await units.fill("8");
  await lines.fill("2");
  await page.getByLabel("Maksymalny rozmiar modułu (m²)").fill("45");
  await addTier.click();
  await page.getByLabel("Liczba sztuk").last().fill("24");
  await page.getByLabel("Tygodnie").last().fill("16");
  await scrollToTop(units, 220);
  await markAndShoot(page, tutorial, "capacity-fields", [units, lines, addTier]);

  await page.getByRole("checkbox", { name: "Pod klucz" }).check();
  await page.getByRole("checkbox", { name: "Organizuję transport" }).check();
  await page.getByRole("checkbox", { name: "Wykonuję montaż" }).check();
  await page.getByLabel("Opis zdolności produkcyjnej").fill("Hala 4000 m², domy szkieletowe do 45 m² w jednym module.");
  await page.getByLabel("Referencje (zrealizowane projekty)").fill("Osiedle 18 domów, Niemcy, 2025\nPark wypoczynkowy 30 domków, Holandia, 2024");
  const submitReview = page.getByRole("button", { name: "Wyślij do weryfikacji" });
  const saveProfile = page.getByRole("button", { name: "Zapisz profil" });
  await scrollToTop(page.getByLabel("Referencje (zrealizowane projekty)"), 300);
  await markAndShoot(page, tutorial, "submit-review", [submitReview, saveProfile]);
  await submitReview.click();
  await page.getByText("Profil wysłany do weryfikacji.").first().waitFor({ state: "visible", timeout: 60_000 });
}

// ---------------------------------------------------------------------------------------------
// Poradnik „Jak złożyć pierwszą ofertę” (AC-15)

async function shootFirstOffer(page: Page, tutorial: Tutorial) {
  await goto(page, "/pl/producer/panel/board", page.getByRole("heading", { name: "ModularProjects", level: 1 }));
  const projectLink = mainArea(page).getByRole("link", { name: PROJECT_TITLE }).first();
  await projectLink.waitFor({ state: "visible", timeout: NAV_TIMEOUT });
  await markAndShoot(page, tutorial, "board-open", [
    sidebar(page).getByRole("link", { name: /^ModularProjects/ }),
    mainArea(page).getByRole("link", { name: /^Dostępne zapytania/ }),
    mainArea(page).getByText("Nowe", { exact: true }).first(),
    mainArea(page).getByRole("columnheader", { name: /Termin ofert/ }),
  ]);
  await markAndShoot(page, tutorial, "project-open", [projectLink]);
  await projectLink.click();

  await page.getByRole("heading", { name: PROJECT_TITLE, level: 1 }).waitFor({ state: "visible", timeout: NAV_TIMEOUT });
  await settle(page);
  await markAndShoot(page, tutorial, "project-details", [
    page.getByRole("heading", { name: "Kontakt ModularHub" }),
    page.getByRole("heading", { name: "Zakres zamówienia" }),
    page.getByRole("heading", { name: "Termin i lokalizacja" }),
  ]);

  const variantsHeading = page.getByRole("heading", { name: "Twoje warianty oferty" });
  const addVariant = page.getByRole("button", { name: "Dodaj wariant" });
  await scrollToTop(variantsHeading, 300);
  await markAndShoot(page, tutorial, "add-variant", [variantsHeading, addVariant]);
  await addVariant.click();

  const dialog = page.getByRole("dialog");
  const variantName = dialog.getByLabel(/Nazwa wariantu/);
  await variantName.waitFor({ state: "visible", timeout: 30_000 });
  await page.waitForTimeout(400);
  const net = dialog.locator("label").filter({ hasText: /^Netto$/ });
  const totalPrice = dialog.getByLabel(/Cena całkowita/);
  const vat = dialog.getByLabel("Stawka VAT (%)");
  const scopeIncluded = dialog.getByLabel(/Co jest w cenie/);
  await variantName.fill(VARIANT_LABEL);
  await totalPrice.fill("2 880 000");
  await dialog.getByLabel(/Cena za sztukę/).fill("120 000");
  await vat.fill("21");
  await scopeIncluded.fill("24 domki 45 m² pod klucz: konstrukcja, elewacja, dach, stolarka, instalacje, łazienka i aneks kuchenny.");
  await dialog.getByLabel("Co jest poza ceną").fill("Fundamenty, przyłącza mediów, przygotowanie działki i pozwolenia.");
  await scrollToTop(variantName, 120);
  await markAndShoot(page, tutorial, "variant-form", [variantName, net, totalPrice, vat, scopeIncluded]);

  const transport = dialog.getByRole("group", { name: "Transport" });
  const assembly = dialog.getByRole("group", { name: "Montaż" });
  const crane = dialog.getByRole("group", { name: "Dźwig" });
  const transportAmount = transport.getByRole("radio", { name: "Transport: Kwota" });
  const assemblyRange = assembly.getByRole("radio", { name: "Montaż: Widełki" });
  const craneTbd = crane.getByRole("radio", { name: "Dźwig: Do późniejszej wyceny" });
  await transportAmount.check();
  await transport.getByLabel("Kwota (EUR)").fill("36 000");
  await assemblyRange.check();
  await assembly.getByLabel("Od (EUR)").fill("48 000");
  await assembly.getByLabel("Do (EUR)").fill("60 000");
  await craneTbd.check();
  await scrollToTop(transport, 90);
  await markAndShoot(page, tutorial, "logistics", [transportAmount, assemblyRange, craneTbd]);

  const validUntil = dialog.getByLabel(/Oferta ważna do/);
  const deliveryFrom = dialog.getByLabel("Okno dostawy od");
  await deliveryFrom.fill(isoDay(210));
  await dialog.getByLabel("Okno dostawy do").fill(isoDay(270));
  await dialog.getByLabel("Gwarancja").fill("5 lat na konstrukcję, 2 lata na wykończenie");
  const missing = dialog.getByRole("region", { name: "Aby wysłać ofertę, uzupełnij:" });
  const submit = dialog.getByRole("button", { name: "Wyślij wycenę" });
  const warranty = dialog.getByLabel("Gwarancja");
  await scrollToTop(validUntil, 120);
  await markAndShoot(page, tutorial, "terms", [validUntil, deliveryFrom, warranty]);
  await submit.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await markAndShoot(page, tutorial, "submit", [missing, submit]);
  await validUntil.fill(isoDay(60));
  await submit.click();
  await dialog.getByText("Wycena wysłana.").waitFor({ state: "visible", timeout: 60_000 });
  await page.keyboard.press("Escape");

  const row = page.getByRole("row", { name: new RegExp(VARIANT_LABEL) });
  await row.waitFor({ state: "visible", timeout: 60_000 });
  await settle(page);
  await scrollToTop(variantsHeading, 300);
  await markAndShoot(page, tutorial, "variants-table", [
    row.getByRole("cell").first(),
    row.getByRole("button", { name: "Popraw" }),
    row.getByRole("button", { name: "Wycofaj" }),
    page.getByRole("button", { name: "Dodaj wariant" }),
  ]);
}

const SHOOTERS: Record<TutorialSlug, (page: Page, tutorial: Tutorial) => Promise<void>> = {
  "getting-started": shootGettingStarted,
  "first-offer": shootFirstOffer,
};

// ---------------------------------------------------------------------------------------------

let activeBrowser: Browser | null = null;
let seeding: Promise<void> | null = null;
let cleaned = false;

async function cleanOnce() {
  if (cleaned) return;
  cleaned = true;
  await cleanup();
}

// Ctrl+C: najpierw zatrzymujemy przeglądarkę (żeby kroki przestały pisać do bazy), potem czekamy,
// aż trwające zakładanie danych się skończy, i dopiero wtedy sprzątamy. Samo sprzątanie z handlera
// w trakcie `seed()` zostawiałoby wiersze, które powstają już po usunięciu.
async function abortAndCleanUp() {
  console.error("[help-screenshots] Przerwano, sprzątam…");
  await activeBrowser?.close().catch(() => undefined);
  await seeding?.catch(() => undefined);
  await cleanOnce();
}

function assertTeamMailIsOff(tutorials: Tutorial[]) {
  const sendsTeamMail = tutorials.some((tutorial) => tutorial.slug === "first-offer");
  if (sendsTeamMail && process.env.HELP_SCREENSHOTS_DEV_MAIL_OFF !== "1") {
    throw new StepError(
      "Poradnik first-offer wysyła wariant, a serwer next dev mailuje wtedy do zespołu o fikcyjnej ofercie, jeśli ma RESEND_API_KEY. " +
        "Uruchom next dev bez klucza (PowerShell: $env:RESEND_API_KEY=''; npm run dev), potem ustaw HELP_SCREENSHOTS_DEV_MAIL_OFF=1 i uruchom skrypt ponownie.",
    );
  }
}

async function main() {
  const only = process.argv[2];
  const tutorials = listAllTutorials().filter((tutorial) => !only || tutorial.slug === only);
  if (tutorials.length === 0) throw new Error(`Nieznany poradnik: ${only}`);

  await assertDevOrStagingDatabase();
  assertTeamMailIsOff(tutorials);
  const startsWithProfile = tutorials.some((tutorial) => tutorial.slug === "getting-started");
  process.once("SIGINT", () => {
    void abortAndCleanUp().finally(() => process.exit(130));
  });

  const browser = await chromium.launch();
  activeBrowser = browser;
  try {
    seeding = seed(startsWithProfile ? "not_submitted" : "approved");
    await seeding;
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, locale: "pl-PL", colorScheme: "dark" });
    await context.addCookies([
      { name: "authjs.session-token", value: ids.token, url: BASE_URL, httpOnly: true, sameSite: "Lax" },
      { name: THEME_COOKIE_NAME, value: "dark", url: BASE_URL, sameSite: "Lax" },
    ]);
    // Wskaźnik `next dev` w rogu nie należy do panelu.
    await context.addInitScript(() => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal{display:none!important}";
      document.addEventListener("DOMContentLoaded", () => document.head.append(style));
    });
    const page = await context.newPage();

    for (const tutorial of tutorials) {
      if (tutorial.slug === "first-offer") {
        await db
          .update(producerCapacityProfile)
          .set({ volumeVerificationStatus: "approved" })
          .where(eq(producerCapacityProfile.producerId, ids.producerId));
      }
      await SHOOTERS[tutorial.slug](page, tutorial);
    }
    await context.close();
  } finally {
    // Sprzątanie idzie niezależnie od tego, czy zamknięcie przeglądarki się uda (spec 0091 AC-12).
    try {
      await browser.close();
    } catch {
      // przeglądarka mogła już paść; dane i tak trzeba usunąć
    } finally {
      await cleanOnce();
    }
  }
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error instanceof StepError ? `[help-screenshots] ${error.message}` : error);
    process.exit(1);
  },
);
