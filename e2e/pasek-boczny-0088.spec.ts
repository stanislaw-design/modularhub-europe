import { expect, test, type Page } from "@playwright/test";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { assertDevOrStagingDatabase } from "@/lib/db/dev-database-guard";
import {
  auditLog,
  client,
  producer,
  producerCapacityProfile,
  producerDeliveryCountry,
  producerMember,
  product,
  projectQuote,
  projectRequest,
  projectRequestView,
  sessions,
  users,
} from "@/lib/db/schema";

// Spec 0088: dolny rząd paska (konto i „?”), liczniki tylko dla nowości, ustawienia inwestora,
// przycisk konta admina. Uruchamiać z DATABASE_URL (patrz AGENTS.md, testy E2E z bazą).
test.describe("spec 0088: pasek boczny paneli", () => {
  const ownerId = crypto.randomUUID();
  const memberId = crypto.randomUUID();
  const clientUserId = crypto.randomUUID();
  const adminId = crypto.randomUUID();
  const producerId = crypto.randomUUID();
  const clientId = crypto.randomUUID();
  const requestA = crypto.randomUUID();
  const requestB = crypto.randomUUID();
  const requestQuoted = crypto.randomUUID();
  const quoteId = crypto.randomUUID();
  const ownerToken = crypto.randomUUID();
  const memberToken = crypto.randomUUID();
  const clientToken = crypto.randomUUID();
  const adminToken = crypto.randomUUID();
  const companyName = `E2E Pasek ${producerId.slice(0, 6)}`;
  const requestIds = [requestA, requestB, requestQuoted];
  const userIds = [ownerId, memberId, clientUserId, adminId];
  const tokens = [ownerToken, memberToken, clientToken, adminToken];

  const requestValues = (id: string) => ({
    id,
    clientId,
    contactName: "E2E Pasek Inwestor",
    contactEmail: `e2e-0088-investor-${id}@example.test`,
    countryCode: "PL",
    projectType: "resort" as const,
    families: ["dom" as const],
    unitCount: 12,
    status: "open" as const,
  });

  test.beforeAll(async () => {
    await assertDevOrStagingDatabase();
    await db.insert(users).values([
      { id: ownerId, name: "Ola Właścicielka", email: `e2e-0088-o-${ownerId}@example.test`, phone: "+48000000881", role: "producer", emailVerified: new Date() },
      { id: memberId, email: `e2e-0088-m-${memberId}@example.test`, phone: "+48000000882", role: "producer", emailVerified: new Date() },
      { id: clientUserId, name: "Iwo Inwestor", email: `e2e-0088-c-${clientUserId}@example.test`, phone: "+48000000883", role: "client", emailVerified: new Date() },
      { id: adminId, name: "Ada Admin", email: `e2e-0088-a-${adminId}@example.test`, phone: "+48000000884", role: "admin", emailVerified: new Date() },
    ]);
    await db.insert(producer).values({ id: producerId, userId: ownerId, nip: `E88${producerId.slice(0, 8)}`, name: companyName, countryCode: "PL", technology: "szkielet-drewniany" });
    await db.insert(producerMember).values([
      { producerId, userId: ownerId },
      { producerId, userId: memberId },
    ]);
    await db.insert(producerCapacityProfile).values({ producerId, volumeVerificationStatus: "approved" });
    await db.insert(producerDeliveryCountry).values({ producerId, countryCode: "PL" });
    await db.insert(product).values({ producerId, family: "dom", status: "published", name: "E2E 0088 produkt" });
    await db.insert(client).values({ id: clientId, userId: clientUserId, b2bVerificationStatus: "not_submitted" });
    await db.insert(projectRequest).values(requestIds.map(requestValues));
    await db.insert(projectQuote).values({
      id: quoteId,
      projectRequestId: requestQuoted,
      producerId,
      totalPriceCents: 90_000_000,
      scopeIncluded: "Stan deweloperski",
      validUntil: "2027-12-31",
      publishedToClientAt: new Date(),
    });
    await db.insert(sessions).values(tokens.map((sessionToken, index) => ({ sessionToken, userId: userIds[index], expires: new Date(Date.now() + 3600_000) })));
  });

  test.afterAll(async () => {
    await db.delete(sessions).where(inArray(sessions.sessionToken, tokens));
    await db.delete(projectRequestView).where(inArray(projectRequestView.projectRequestId, requestIds));
    await db.delete(projectQuote).where(eq(projectQuote.id, quoteId));
    await db.delete(projectRequest).where(inArray(projectRequest.id, requestIds));
    await db.delete(client).where(eq(client.id, clientId));
    await db.delete(product).where(eq(product.producerId, producerId));
    await db.delete(producerDeliveryCountry).where(eq(producerDeliveryCountry.producerId, producerId));
    await db.delete(producerCapacityProfile).where(eq(producerCapacityProfile.producerId, producerId));
    await db.delete(producerMember).where(eq(producerMember.producerId, producerId));
    await db.delete(producer).where(eq(producer.id, producerId));
    await db.delete(auditLog).where(inArray(auditLog.actorUserId, userIds));
    await db.delete(users).where(inArray(users.id, userIds));
  });

  async function signIn(page: Page, token: string) {
    await page.context().addCookies([{ name: "authjs.session-token", value: token, url: "http://localhost:3000", httpOnly: true, sameSite: "Lax" }]);
  }

  // Liczba z aria-label licznika ModularProjects (inne ogłoszenia z bazy dev też się liczą,
  // więc testy porównują zmianę, a nie wartość bezwzględną). Brak licznika = 0.
  async function boardCount(page: Page): Promise<number> {
    const badge = page.locator("aside").getByRole("img", { name: /ModularProjects/ });
    if ((await badge.count()) === 0) return 0;
    const label = (await badge.getAttribute("aria-label")) ?? "";
    return Number(label.match(/(\d+)\s*$/)?.[1] ?? "0");
  }

  test("producent: licznik spada po otwarciu, osobno dla członka firmy, etykieta Nowe", async ({ page, browser }) => {
    test.setTimeout(240_000);
    await signIn(page, ownerToken);
    await page.goto("/pl/producer/panel/board");
    await expect(page.locator("aside").getByRole("link", { name: /ModularProjects/ })).toBeVisible({ timeout: 90_000 });
    const before = await boardCount(page);
    expect(before).toBeGreaterThanOrEqual(2);

    const rowA = page.getByRole("row").filter({ has: page.locator(`a[href$="/board/${requestA}"]`) });
    const rowB = page.getByRole("row").filter({ has: page.locator(`a[href$="/board/${requestB}"]`) });
    // Etykieta AC-16. Sygnał zaufania nie nazywa się już „Nowe” („Dane kontaktowe niepełne”), więc
    // w wierszu jest tylko jedno „Nowe”.
    const newPill = (row: typeof rowA) => row.getByText("Nowe", { exact: true });
    await expect(newPill(rowA)).toBeVisible();
    await expect(newPill(rowB)).toBeVisible();

    // AC-15: wejście w szczegół zapisuje „otwarte” po zamontowaniu; link powrotny widoczny (AC-21).
    await page.goto(`/pl/producer/panel/board/${requestA}`);
    await expect(page.getByRole("link", { name: "Wróć do ModularProjects" })).toBeVisible({ timeout: 60_000 });
    await expect
      .poll(async () => (await db.select().from(projectRequestView).where(and(eq(projectRequestView.projectRequestId, requestA), eq(projectRequestView.userId, ownerId)))).length, { timeout: 30_000 })
      .toBe(1);

    await page.goto("/pl/producer/panel/board");
    await expect(newPill(rowB)).toBeVisible({ timeout: 60_000 });
    await expect(newPill(rowA)).toHaveCount(0);
    expect(await boardCount(page)).toBe(before - 1);

    // AC-14: członek tej samej firmy dalej widzi oba ogłoszenia jako nowe.
    const memberContext = await browser.newContext();
    const memberPage = await memberContext.newPage();
    await signIn(memberPage, memberToken);
    await memberPage.goto("/pl/producer/panel/board");
    await expect(memberPage.locator("aside").getByRole("link", { name: /ModularProjects/ })).toBeVisible({ timeout: 90_000 });
    expect(await boardCount(memberPage)).toBe(before);
    await memberContext.close();
  });

  test("producent: nawigacja, menu konta, motyw, język i pomoc", async ({ page, context }) => {
    test.setTimeout(240_000);
    await signIn(page, ownerToken);
    page.on("console", (message) => {
      if (message.type() === "error") console.log("[console error]", message.text().slice(0, 300));
    });
    await page.goto("/pl/producer/panel");
    const aside = page.locator("aside");
    const nav = aside.getByRole("navigation");
    await expect(nav.getByRole("link")).toHaveText([/Pulpit/, /ModularProjects/, /Zapytania/, /Produkty/, /Moce produkcyjne/], { timeout: 90_000 });
    // AC-1, AC-6: bez zwijania, bez starych elementów dołu paska.
    await expect(aside.getByRole("button", { name: /Zwiń/ })).toHaveCount(0);
    await expect(aside.getByRole("button", { name: "Wyloguj" })).toHaveCount(0);

    // AC-2, AC-18: menu konta, Escape zamyka i oddaje fokus.
    const accountButton = aside.getByRole("button", { name: `Menu konta: ${companyName}` });
    await accountButton.click();
    await expect(page.getByRole("link", { name: "Ustawienia firmy" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Wyloguj" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("link", { name: "Ustawienia firmy" })).toHaveCount(0);
    await expect(accountButton).toBeFocused();

    // Motyw: jeden przełącznik „Ciemny motyw” (decyzja 2026-11-21 zamiast trzech opcji AC-3).
    // Klawiatura, bo w trybie dev wskaźnik Next.js w lewym dolnym rogu przykrywa przycisk.
    await accountButton.focus();
    await page.keyboard.press("Enter");
    const darkSwitch = page.getByRole("switch", { name: "Ciemny motyw" });
    const wasDark = (await darkSwitch.getAttribute("aria-checked")) === "true";
    await darkSwitch.click();
    await expect(darkSwitch).toHaveAttribute("aria-checked", String(!wasDark));
    expect((await context.cookies()).find((cookie) => cookie.name === "theme")?.value).toBe(wasDark ? "light" : "dark");

    // AC-4, AC-19: język zapisuje communication_locale i przenosi na ten sam adres.
    await page.getByRole("button", { name: /Język/ }).click();
    await expect(page.getByText("Maile do firmy też będą w tym języku")).toBeVisible();
    await page.getByRole("button", { name: "Deutsch" }).click();
    await expect(page).toHaveURL(/\/de\/producer\/panel$/, { timeout: 60_000 });
    const [saved] = await db.select({ locale: producer.communicationLocale }).from(producer).where(eq(producer.id, producerId));
    expect(saved.locale).toBe("de");

    // AC-5: menu „?” z telefonem.
    await page.goto("/pl/producer/panel");
    await page.locator("aside").getByRole("button", { name: "Pomoc" }).click();
    await expect(page.getByRole("menuitem", { name: "Pomoc i FAQ" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("menuitem", { name: "Zgłoś problem" })).toHaveAttribute("href", /#report$/);
    await expect(page.getByRole("menuitem", { name: /Zadzwoń: Stanisław/ })).toHaveAttribute("href", /^tel:\+48/);
  });

  test("producent na telefonie: belka z tytułem i kropką, szuflada z rzędem konta", async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 320, height: 700 });
    await signIn(page, memberToken);
    await page.goto(`/pl/producer/panel/board/${requestB}`);
    // AC-9: tytuł pozycji nadrzędnej, przycisk menu mówi o nowościach.
    const menuButton = page.getByRole("button", { name: "Otwórz menu, są nowości" });
    await expect(menuButton).toBeVisible({ timeout: 90_000 });
    await expect(menuButton.locator("..").getByText("ModularProjects", { exact: true })).toBeVisible();
    await menuButton.click();
    const drawer = page.getByRole("dialog");
    await drawer.getByRole("button", { name: /Menu konta/ }).click();
    const settingsLink = page.getByRole("link", { name: "Ustawienia firmy" });
    await expect(settingsLink).toBeVisible();
    const box = await settingsLink.boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 320).toBe(true);
  });

  test("inwestor: przekierowania, licznik i etykieta nowej wyceny, kropka weryfikacji", async ({ page }) => {
    test.setTimeout(240_000);
    await signIn(page, clientToken);
    await page.goto("/pl/panel");
    await expect(page).toHaveURL(/\/pl\/panel\/quotes/, { timeout: 90_000 });
    const aside = page.locator("aside");
    await expect(aside.getByRole("navigation").getByRole("link")).toHaveText([/ModularProjects/, /Zapytania/, /Ulubione/, /Przeglądaj katalog/], { timeout: 90_000 });
    await expect(aside.getByRole("img", { name: "Nowe wyceny ModularProjects: 1" })).toBeVisible();
    await expect(page.locator("main").getByText("Nowa", { exact: true })).toBeVisible();
    // AC-27, AC-28: kropka na przycisku konta i komunikat nad listą.
    await expect(aside.getByRole("img", { name: "Potwierdź firmę, żeby korzystać z ModularProjects" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Przejdź do danych firmy" })).toHaveAttribute("href", /\/panel\/settings#firma$/);

    // AC-25: po zamontowaniu wycena jest obejrzana; kolejne wejście bez etykiety i licznika.
    await expect
      .poll(async () => (await db.select({ at: projectQuote.clientViewedAt }).from(projectQuote).where(eq(projectQuote.id, quoteId)))[0]?.at, { timeout: 30_000 })
      .not.toBeNull();
    await page.reload();
    await expect(aside.getByRole("link", { name: /ModularProjects/ })).toBeVisible({ timeout: 60_000 });
    await expect(page.locator("main").getByText("Nowa", { exact: true })).toHaveCount(0);
    await expect(aside.getByRole("img", { name: /Nowe wyceny ModularProjects/ })).toHaveCount(0);

    // AC-26: stare adresy prowadzą do Ustawień konta.
    await page.goto("/pl/panel/verification");
    await expect(page).toHaveURL(/\/pl\/panel\/settings#firma$/, { timeout: 60_000 });
    await expect(page.getByRole("heading", { name: "Ustawienia konta", level: 1 })).toBeVisible();
    await page.goto("/pl/panel/profile");
    await expect(page).toHaveURL(/\/pl\/panel\/settings$/, { timeout: 60_000 });
  });

  test("admin: przycisk konta, także w zwiniętym pasku", async ({ page }) => {
    test.setTimeout(180_000);
    await signIn(page, adminToken);
    await page.goto("/pl/internal");
    const aside = page.locator("aside");
    const accountButton = aside.getByRole("button", { name: "Menu konta: Ada Admin" });
    await expect(accountButton).toBeVisible({ timeout: 90_000 });
    await expect(accountButton).toContainText("Admin");
    await aside.getByRole("button", { name: "Zwiń panel boczny" }).click();
    // Zwinięty przycisk leży w lewym dolnym rogu, pod wskaźnikiem Next.js w trybie dev: klawiatura.
    await accountButton.focus();
    await page.keyboard.press("Enter");
    const signOut = page.getByRole("button", { name: "Wyloguj" });
    await expect(signOut).toBeVisible();
    await expect(page.getByRole("switch", { name: "Ciemny motyw" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Język/ })).toHaveCount(0);
    const box = await signOut.boundingBox();
    const viewport = page.viewportSize();
    expect(box && viewport && box.x >= 0 && box.x + box.width <= viewport.width && box.y >= 0 && box.y + box.height <= viewport.height).toBe(true);
  });
});
