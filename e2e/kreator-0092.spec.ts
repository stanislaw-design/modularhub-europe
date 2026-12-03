import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { assertDevOrStagingDatabase } from "@/lib/db/dev-database-guard";
import { producer, product, projectRequest, projectRequestGroup, users } from "@/lib/db/schema";
import { finishRequest, startOwnProjectRequest } from "./request-wizard";

// Spec 0092 kawałek 2 (AC-1 do AC-9, AC-11, AC-14, AC-17): koszyk na ścianie, pasek, „Co planujesz?”,
// ?inspiration=, kreator i wysyłka grupy, limit 15 aktywnych zapytań. Zapytania lądują w bazie dev,
// więc serwer uruchamiać bez maili (RESEND_API_KEY puste). Uruchamiać:
// node --env-file=.env.local node_modules/@playwright/test/cli.js test e2e/kreator-0092.spec.ts
test.describe("spec 0092: koszyk i kreator zapytania", () => {
  const id = crypto.randomUUID().slice(0, 8);
  const producerUserId = crypto.randomUUID();
  const producerId = crypto.randomUUID();
  const productId = crypto.randomUUID();
  const slug = `e2e-kreator-${id}`;
  const happyEmail = `e2e-0092-kreator-${id}@example.test`;
  const limitEmail = `e2e-0092-limit-${id}@example.test`;

  test.beforeAll(async () => {
    await assertDevOrStagingDatabase();
    await db.insert(users).values({ id: producerUserId, email: `e2e-0092-kreator-prod-${id}@example.test`, phone: "+48000000981", role: "producer", emailVerified: new Date() });
    await db.insert(producer).values({ id: producerId, userId: producerUserId, nip: `EK${producerId.slice(0, 9)}`, name: "E2E 0092 Kreator", countryCode: "PL", technology: "szkielet-drewniany" });
    await db.insert(product).values({ id: productId, producerId, family: "dom", status: "published", name: `E2E Kreator Dom ${id}`, slug });
    // AC-16, AC-17: 13 aktywnych zapytań na ten adres, więc zmieszczą się jeszcze 2 pozycje.
    await db.insert(projectRequest).values(
      Array.from({ length: 13 }, () => ({ contactName: "E2E Limit", contactEmail: limitEmail, contactLocale: "pl", countryCode: "PL" as const, projectType: "resort" as const, families: ["dom" as const], unitCount: 1 })),
    );
  });

  test.afterAll(async () => {
    const groups = await db.select({ id: projectRequestGroup.id }).from(projectRequestGroup).where(inArray(projectRequestGroup.contactEmail, [happyEmail, limitEmail]));
    await db.delete(projectRequest).where(inArray(projectRequest.contactEmail, [happyEmail, limitEmail]));
    if (groups.length) await db.delete(projectRequestGroup).where(inArray(projectRequestGroup.id, groups.map((g) => g.id)));
    await db.delete(product).where(eq(product.id, productId));
    await db.delete(producer).where(eq(producer.id, producerId));
    await db.delete(users).where(eq(users.id, producerUserId));
  });

  test("plan, wall, cart bar, old link and wizard create one group with all positions", async ({ page }) => {
    test.setTimeout(300_000);

    // AC-1: „Co planujesz?” przy pustym koszyku, potem ściana z zakładkami wybranych rodzin.
    await page.goto("/pl/project-request?door=idea");
    await expect(page.getByRole("heading", { name: "Co planujesz?" })).toBeVisible({ timeout: 90_000 });
    await page.getByRole("button", { name: /^Dom/ }).click();
    await page.getByRole("button", { name: /^Spa modułowe/ }).click();
    await page.getByRole("button", { name: /Pokaż inspiracje/ }).click();
    await expect(page).toHaveURL(/\/pl\/results/);
    const planned = page.getByRole("navigation", { name: "Wybrane rodziny" });
    await expect(planned).toBeVisible();
    await expect(planned.getByRole("link")).toHaveText(["Domy", "Sauny"]);

    // AC-2, AC-5: dodanie bez zmiany strony, jeden pasek na dole.
    const adds = page.getByRole("button", { name: /^Dodaj .* do zapytania$/ });
    await adds.first().click();
    await adds.first().click();
    const bar = page.getByTestId("request-cart-bar");
    await expect(bar).toContainText("2 inspiracje");
    await expect(page.locator(".results-filter-bar")).toHaveCount(0);

    // AC-4: koszyk przeżywa odświeżenie.
    await page.reload();
    await expect(bar).toContainText("2 inspiracje");

    // AC-6: stary link dodaje model z bazy, obcy adres jest ignorowany.
    await page.goto(`/pl/project-request?inspiration=${encodeURIComponent("https://obca.strona/x")}`);
    await expect(page.getByRole("heading", { name: "Informacje ogólne" })).toBeVisible({ timeout: 60_000 });
    await page.goto(`/pl/project-request?inspiration=${encodeURIComponent(`/pl/project/${slug}`)}`);
    await expect(page.getByRole("heading", { name: "Informacje ogólne" })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("complementary", { name: "Podsumowanie zapytania" })).toContainText(`E2E Kreator Dom ${id}`);

    // AC-8, zmienione przez 0093 AC-1: informacje ogólne bez domyślnego metrażu i standardu.
    await page.getByRole("button", { name: "Dalej: pozycje" }).click();
    await expect(page.getByText("Wybierz kraj budowy.")).toBeVisible();
    await expect(page.getByLabel("Metraż od")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Deweloperski/ })).toHaveCount(0);
    await page.locator("#rw-country").selectOption("DE");
    await page.locator("#rw-type").selectOption("holiday-park");
    await page.getByRole("button", { name: "Dalej: pozycje" }).click();

    // AC-9, AC-11: liczba sztuk wymagana, metraż i standard na pozycji domu, własny projekt sauny
    // bez metrażu i standardu (0093 AC-2).
    const cards = page.locator("li[id^='pos-']");
    await expect(cards).toHaveCount(3);
    await page.getByRole("button", { name: "Dalej: kontakt" }).click();
    await expect(page.getByText(/wymaga(ją)? uzupełnienia/)).toBeVisible();
    // Spec 0093 AC-9, AC-10: metraż i standard to osobne wiersze domu; pozycja z inspiracji startuje
    // od wartości modelu, więc kafelek klikamy tylko, gdy nie jest już wybrany.
    async function pickStandard(card: ReturnType<typeof cards.nth>, name: RegExp) {
      await card.getByRole("button", { name: /^Standard wykończenia/ }).click();
      const tile = card.getByRole("button", { name });
      if ((await tile.getAttribute("aria-pressed")) !== "true") await tile.click();
    }
    await cards.nth(0).getByRole("textbox", { name: "Liczba sztuk" }).fill("10");
    await cards.nth(0).getByRole("button", { name: /^Metraż/ }).click();
    if ((await cards.nth(0).getByRole("switch").getAttribute("aria-checked")) !== "true") await cards.nth(0).getByRole("switch").click();
    await cards.nth(0).getByLabel("Metraż od").fill("50");
    await cards.nth(0).getByLabel("Metraż do").fill("80");
    await pickStandard(cards.nth(0), /^Deweloperski/);
    await cards.nth(1).getByRole("textbox", { name: "Liczba sztuk" }).fill("20");
    await pickStandard(cards.nth(1), /^Pod klucz/);
    // AC-14: „Kopiuj całą pozycję do…” zastępuje „Jak poprzednia” i nie kopiuje liczby sztuk.
    await cards.nth(1).getByRole("button", { name: "Kopiuj całą pozycję do…" }).click();
    await cards.nth(1).getByRole("checkbox", { name: /^Pozycja 3/ }).check();
    await cards.nth(1).getByRole("group", { name: "Kopiuj całą pozycję do:" }).getByRole("button", { name: "Kopiuj", exact: true }).click();
    await cards.nth(2).getByRole("textbox", { name: "Liczba sztuk" }).fill("20");
    await page.getByRole("button", { name: /Dodaj własny projekt/ }).click();
    await cards.nth(3).getByRole("button", { name: "Spa modułowe", exact: true }).click();
    // AC-7: własny projekt spa wymaga podkategorii; sauna ma swoje wiersze, bez metrażu.
    await cards.nth(3).getByRole("group", { name: /Rodzaj obiektu/ }).getByRole("button", { name: "Sauna" }).click();
    await expect(cards.nth(3).getByRole("button", { name: /^Metraż/ })).toHaveCount(0);
    await cards.nth(3).getByRole("button", { name: /^Przedsionek/ }).click();
    await cards.nth(3).getByRole("button", { name: "tak", exact: true }).click();
    await cards.nth(3).getByRole("textbox", { name: "Liczba sztuk" }).fill("5");
    await cards.nth(3).locator("textarea").fill(`Sauna przy recepcji ${id}`);

    await finishRequest(page, { name: "E2E Kreator", email: happyEmail });
    await expect(page.getByRole("heading", { name: "Zapytanie wysłane" })).toBeVisible({ timeout: 90_000 });
    expect(await page.evaluate(() => localStorage.getItem("mh.requestCart.v1"))).toBeNull();

    // AC-14: jedna grupa i cztery zapytania z kopią danych i nadpisaniami.
    const groups = await db.select().from(projectRequestGroup).where(eq(projectRequestGroup.contactEmail, happyEmail));
    expect(groups).toHaveLength(1);
    const rows = await db.select().from(projectRequest).where(eq(projectRequest.groupId, groups[0].id));
    rows.sort((a, b) => (a.positionIndex ?? 0) - (b.positionIndex ?? 0));
    expect(rows.map((r) => r.unitCount)).toEqual([10, 20, 20, 5]);
    // Sauna nie dziedziczy standardu domów z tej samej inwestycji (0093 AC-2).
    expect(rows.map((r) => r.completionStandard)).toEqual(["deweloperski", "pod-klucz", "pod-klucz", null]);
    expect(rows[0].floorAreaM2Min).toBe(50);
    expect(rows[3].floorAreaM2Min).toBeNull();
    // Spec 0093 AC-12: dokument pól z kopią modelu z bazy; własny projekt sauny z podkategorią.
    expect(rows[0].positionSpecs).toMatchObject({ v: 1, kind: "dom" });
    expect(rows[3]).toMatchObject({ spaSubcategory: "sauna", positionSpecs: { v: 1, kind: "sauna", investor: { antechamber: "yes" }, model: null } });
    expect(rows.every((r) => r.countryCode === "DE")).toBe(true);
    // Grupa nie zapisuje metrażu ani standardu (0093 AC-5).
    expect(groups[0]).toMatchObject({ floorAreaM2Min: null, floorAreaM2Max: null, completionStandard: null });
    expect(rows[2].inspirationProductId).toBe(productId);
    expect(rows[3].families).toEqual(["spa-modulowe"]);
    expect(rows[3].inspirationProductId).toBeNull();
    expect(rows[3].positionNote).toBe(`Sauna przy recepcji ${id}`);
  });

  test("over the 15 request limit nothing is created and the form stays filled (AC-17)", async ({ page }) => {
    test.setTimeout(180_000);
    await startOwnProjectRequest(page, { name: "E2E Limit", email: limitEmail, units: 3 });
    for (let i = 0; i < 2; i++) await page.getByRole("button", { name: /Dodaj własny projekt/ }).click();
    const cards = page.locator("li[id^='pos-']");
    for (const index of [1, 2]) {
      await cards.nth(index).getByRole("button", { name: "Dom", exact: true }).click();
      await cards.nth(index).getByRole("textbox", { name: "Liczba sztuk" }).fill("1");
    }
    await finishRequest(page, { name: "E2E Limit", email: limitEmail });
    await expect(page.getByText("Nie wysłaliśmy zapytania.")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText(/Możesz teraz wysłać jeszcze 2 pozycje/)).toBeVisible();
    await expect(page.locator("#rw-email")).toHaveValue(limitEmail);
    const groups = await db.select().from(projectRequestGroup).where(eq(projectRequestGroup.contactEmail, limitEmail));
    expect(groups).toHaveLength(0);
    expect(await db.select().from(projectRequest).where(eq(projectRequest.contactEmail, limitEmail))).toHaveLength(13);
  });
});
