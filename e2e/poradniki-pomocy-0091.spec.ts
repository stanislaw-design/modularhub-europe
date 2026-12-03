import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { assertDevOrStagingDatabase } from "@/lib/db/dev-database-guard";
import {
  auditLog,
  client,
  producer,
  producerCapacityProfile,
  producerMember,
  projectRequest,
  projectRequestProducerOverride,
  sessions,
  users,
} from "@/lib/db/schema";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// Spec 0091: poradniki krok po kroku i wyszukiwarka w Pomocy. Producent bez produktów pasuje tylko
// do projektu własnego ModularHub z wierszem `include`, więc dane innych testów go nie dotyczą.
test.describe("spec 0091: poradniki w Pomocy", () => {
  const producerUserId = crypto.randomUUID();
  const clientUserId = crypto.randomUUID();
  const producerId = crypto.randomUUID();
  const clientId = crypto.randomUUID();
  const projectId = crypto.randomUUID();
  const producerToken = crypto.randomUUID();
  const clientToken = crypto.randomUUID();
  const tag = producerId.slice(0, 6);
  const projectTitle = `E2E 0091 ${tag}`;

  test.beforeAll(async () => {
    await assertDevOrStagingDatabase();
    const now = Date.now();
    await db.insert(users).values([
      { id: producerUserId, email: `e2e-0091-p-${producerUserId}@example.test`, phone: "+48000000911", role: "producer", emailVerified: new Date() },
      { id: clientUserId, email: `e2e-0091-c-${clientUserId}@example.test`, phone: "+48000000912", role: "client", emailVerified: new Date() },
    ]);
    await db.insert(producer).values({ id: producerId, userId: producerUserId, nip: `E91${producerId.slice(0, 8)}`, name: `E2E Pomoc ${tag}`, countryCode: "PL", technology: "szkielet-drewniany" });
    await db.insert(producerMember).values({ producerId, userId: producerUserId });
    await db.insert(producerCapacityProfile).values({ producerId, volumeVerificationStatus: "approved" });
    await db.insert(client).values({ id: clientId, userId: clientUserId, b2bVerificationStatus: "approved" });
    await db.insert(projectRequest).values({
      id: projectId,
      isPlatformOwned: true,
      title: projectTitle,
      contactName: "E2E 0091",
      contactEmail: `e2e-0091-${projectId}@example.test`,
      countryCode: "PL",
      projectType: "resort",
      families: ["dom"],
      unitCount: 10,
      status: "open",
      createdAt: new Date(now - HOUR),
      deadlineAt: new Date(now + 10 * DAY),
    });
    await db.insert(projectRequestProducerOverride).values({ projectRequestId: projectId, producerId, mode: "include", createdByUserId: producerUserId });
    await db.insert(sessions).values([
      { sessionToken: producerToken, userId: producerUserId, expires: new Date(now + HOUR) },
      { sessionToken: clientToken, userId: clientUserId, expires: new Date(now + HOUR) },
    ]);
  });

  test.afterAll(async () => {
    await db.delete(sessions).where(inArray(sessions.sessionToken, [producerToken, clientToken]));
    await db.delete(projectRequestProducerOverride).where(eq(projectRequestProducerOverride.projectRequestId, projectId));
    await db.delete(projectRequest).where(eq(projectRequest.id, projectId));
    await db.delete(producerCapacityProfile).where(eq(producerCapacityProfile.producerId, producerId));
    await db.delete(producerMember).where(eq(producerMember.producerId, producerId));
    await db.delete(producer).where(eq(producer.id, producerId));
    await db.delete(client).where(eq(client.id, clientId));
    await db.delete(auditLog).where(inArray(auditLog.actorUserId, [producerUserId, clientUserId]));
    await db.delete(users).where(inArray(users.id, [producerUserId, clientUserId]));
  });

  const cookie = (value: string) => ({ name: "authjs.session-token", value, url: "http://localhost:3000", httpOnly: true, sameSite: "Lax" as const });

  test("Pomoc producenta: układ, wyszukiwarka, podstrona, powiększenie, 404, język", async ({ page, context }) => {
    test.setTimeout(300_000);
    await context.addCookies([cookie(producerToken)]);

    // AC-1: wyszukiwarka, dwie karty poradników, FAQ, „Coś nie działa?”, formularz, w tej kolejności.
    await page.goto("/pl/producer/panel/help");
    const search = page.getByRole("searchbox", { name: "Szukaj w Pomocy" });
    await expect(search).toBeVisible({ timeout: 120_000 });
    const headings = await page.getByRole("heading", { level: 2 }).allInnerTexts();
    expect(headings.slice(0, 4)).toEqual(["Poradniki krok po kroku", "Najczęstsze pytania", "Coś nie działa?", "Zgłoś problem"]);
    const guideCards = page.locator("[data-help-card]");
    await expect(guideCards).toHaveCount(2);
    await expect(guideCards.nth(1)).toContainText("Jak złożyć pierwszą ofertę");
    await expect(guideCards.nth(1)).toContainText(/\d+ kro/);
    await expect(guideCards.nth(1)).toContainText("ok. 15 min");

    // AC-3, AC-4: „oferte” zostawia poradnik o ofercie, ukrywa profil; „xyzxyz” nic nie znajduje.
    await search.fill("oferte");
    await expect(page.locator("[data-help-card='first-offer']")).toBeVisible();
    await expect(page.locator("[data-help-card='getting-started']")).toBeHidden();
    await expect(page.getByRole("heading", { name: "Coś nie działa?" })).toBeVisible();
    await search.fill("xyzxyz");
    await expect(page.getByText("Nic nie znaleźliśmy")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Poradniki krok po kroku" })).toBeHidden();
    await expect(page.getByRole("link", { name: "Zgłoś problem" })).toHaveAttribute("href", "#report");
    await expect(page.getByRole("heading", { name: "Zgłoś problem" })).toBeVisible();
    await search.press("Escape");
    await expect(search).toHaveValue("");
    await expect(page.locator("[data-help-card]")).toHaveCount(2);
    await expect(page.getByRole("heading", { name: "Najczęstsze pytania" })).toBeVisible();

    // AC-6, AC-7: podstrona poradnika.
    await page.locator("[data-help-card='first-offer']").click();
    await expect(page).toHaveURL(/\/producer\/panel\/help\/first-offer/, { timeout: 120_000 });
    await expect(page.getByRole("heading", { level: 1, name: "Jak złożyć pierwszą ofertę" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Wróć do Pomocy" })).toBeVisible();
    const toc = page.getByRole("navigation", { name: "Kroki" });
    await expect(toc.getByRole("link")).toHaveCount(9);
    await expect(page.locator("#krok-5").getByRole("img")).toBeVisible();
    await expect(page.locator("#krok-4")).toContainText("Dodaj wariant");
    await expect(page.getByRole("heading", { name: "Co dalej" })).toBeVisible();
    const report = page.getByRole("link", { name: /Zgłoś problem/ }).last();
    await expect(report).toHaveAttribute("href", /help\?from=%2Fpl%2Fproducer%2Fpanel%2Fhelp%2Ffirst-offer#report$/);

    // Każdy zrzut ma niepusty alt i naprawdę się ładuje.
    const images = page.locator("section[id^='krok-'] img");
    expect(await images.count()).toBe(9);
    for (let i = 0; i < 9; i++) {
      await images.nth(i).scrollIntoViewIfNeeded();
      // Zrzuty ładują się leniwie, więc czekamy, aż po przewinięciu naprawdę się załadują.
      await expect.poll(() => images.nth(i).evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : 0)), { timeout: 30_000 }).toBe(1440);
      expect((await images.nth(i).getAttribute("alt"))?.length ?? 0).toBeGreaterThan(20);
    }

    // AC-8: kliknięcie zrzutu otwiera okno z pełnym obrazem, Escape je zamyka.
    await page.locator("#krok-1").getByRole("button", { name: /Powiększ zrzut ekranu/ }).click();
    // Korzeń okna nie ma własnych wymiarów (dzieci są `fixed`), więc sprawdzamy jego zawartość.
    const zoom = page.getByRole("dialog");
    await expect(zoom.getByRole("img")).toBeVisible();
    await expect(zoom.getByRole("button", { name: "Zamknij" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(zoom).toHaveCount(0);

    // AC-6: nieznany slug daje 404.
    const unknown = await page.goto("/pl/producer/panel/help/nieznany");
    expect(unknown?.status()).toBe(404);

    // AC-9: panel w innym języku pokazuje polski poradnik z notką, napisy interfejsu po angielsku.
    await page.goto("/en/producer/panel/help/getting-started");
    await expect(page.getByRole("heading", { level: 1, name: "Jak zacząć: uzupełnij profil firmy" })).toBeVisible({ timeout: 120_000 });
    await expect(page.getByText("This guide is only available in Polish for now.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to Help" })).toBeVisible();
  });

  test("wejścia: strona projektu ModularHub i pulpit prowadzą do poradników", async ({ page, context }) => {
    test.setTimeout(240_000);
    await context.addCookies([cookie(producerToken)]);

    // AC-17
    await page.goto(`/pl/producer/panel/board/${projectId}`);
    const offerGuide = page.getByRole("link", { name: "Jak złożyć ofertę? Zobacz poradnik" });
    await expect(offerGuide).toBeVisible({ timeout: 120_000 });
    await expect(offerGuide).toHaveAttribute("href", "/pl/producer/panel/help/first-offer?src=board");
    await offerGuide.click();
    await expect(page.getByRole("heading", { level: 1, name: "Jak złożyć pierwszą ofertę" })).toBeVisible({ timeout: 120_000 });

    // AC-18: profil nieukończony, więc karta „Dokończ profil” ma link do poradnika.
    await page.goto("/pl/producer/panel");
    const profileGuide = page.getByRole("link", { name: "Poradnik: jak uzupełnić profil" });
    await expect(profileGuide).toBeVisible({ timeout: 120_000 });
    await expect(profileGuide).toHaveAttribute("href", "/pl/producer/panel/help/getting-started?src=dashboard");
  });

  test("Pomoc inwestora: wyszukiwarka nad FAQ, bez sekcji poradników; producent z drugiej strony nie wejdzie w poradnik", async ({ page, context }) => {
    test.setTimeout(240_000);
    await context.addCookies([cookie(clientToken)]);

    // AC-2
    await page.goto("/pl/panel/help");
    await expect(page.getByRole("searchbox", { name: "Szukaj w Pomocy" })).toBeVisible({ timeout: 120_000 });
    await expect(page.getByRole("heading", { name: "Najczęstsze pytania" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Poradniki krok po kroku" })).toHaveCount(0);
    await expect(page.locator("[data-help-card]")).toHaveCount(0);

    // AC-6: inwestor dostaje odesłanie do własnego panelu, jak przy innych stronach panelu producenta.
    await page.goto("/pl/producer/panel/help/first-offer");
    await expect(page).toHaveURL(/\/pl\/panel/, { timeout: 120_000 });
  });
});
