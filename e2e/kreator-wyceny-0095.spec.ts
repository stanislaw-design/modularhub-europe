import { expect, test, type Page } from "@playwright/test";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { assertDevOrStagingDatabase } from "@/lib/db/dev-database-guard";
import {
  producer,
  producerCapacityProfile,
  producerDeliveryCountry,
  producerMember,
  product,
  projectQuote,
  projectQuoteDraft,
  projectRequest,
  sessions,
  users,
} from "@/lib/db/schema";

// Klik w krok paska, ponawiany do skutku (w trybie dev strona bywa widoczna przed hydratacją).
async function goToStep(page: Page, step: number, heading: string) {
  await expect(async () => {
    await page.getByRole("button", { name: new RegExp(`^${step}\\. `) }).click();
    await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
}

// Spec 0095 kawałek 1 (AC-1, AC-2, AC-7, AC-8, AC-12, AC-29): kreator wyceny na osobnej stronie,
// szkic zapisany na serwerze, powrót do ostatniego kroku i wysłanie, które usuwa szkic.
test.describe("spec 0095: kreator wyceny ze szkicem", () => {
  const producerUserId = crypto.randomUUID();
  const producerId = crypto.randomUUID();
  const requestId = crypto.randomUUID();
  const producerToken = crypto.randomUUID();

  test.beforeAll(async () => {
    await assertDevOrStagingDatabase();
    await db.insert(users).values({
      id: producerUserId,
      email: `e2e-0095-prod-${producerUserId}@example.test`,
      phone: "+48000000951",
      role: "producer",
      emailVerified: new Date(),
    });
    await db.insert(producer).values({ id: producerId, userId: producerUserId, nip: `E95${producerId.slice(0, 8)}`, name: "E2E 0095 Producer", countryCode: "PL", technology: "szkielet-drewniany" });
    await db.insert(producerMember).values({ producerId, userId: producerUserId });
    await db.insert(producerCapacityProfile).values({ producerId, volumeVerificationStatus: "approved" });
    await db.insert(producerDeliveryCountry).values({ producerId, countryCode: "PL" });
    await db.insert(product).values({ producerId, family: "dom", status: "published", name: "E2E 0095 match product" });
    await db.insert(projectRequest).values({
      id: requestId,
      title: "E2E 0095 Resort",
      contactName: "E2E 0095 Investor",
      contactEmail: `e2e-0095-investor-${requestId}@example.test`,
      countryCode: "PL",
      projectType: "resort",
      families: ["dom"],
      unitCount: 12,
      status: "open",
    });
    await db.insert(sessions).values({ sessionToken: producerToken, userId: producerUserId, expires: new Date(Date.now() + 3600_000) });
  });

  test.afterAll(async () => {
    await db.delete(projectQuoteDraft).where(eq(projectQuoteDraft.producerId, producerId));
    await db.delete(projectQuote).where(eq(projectQuote.producerId, producerId));
    await db.delete(sessions).where(inArray(sessions.sessionToken, [producerToken]));
    await db.delete(projectRequest).where(eq(projectRequest.id, requestId));
    await db.delete(product).where(eq(product.producerId, producerId));
    await db.delete(producerDeliveryCountry).where(eq(producerDeliveryCountry.producerId, producerId));
    await db.delete(producerCapacityProfile).where(eq(producerCapacityProfile.producerId, producerId));
    await db.delete(producerMember).where(eq(producerMember.producerId, producerId));
    await db.delete(producer).where(eq(producer.id, producerId));
    await db.delete(users).where(eq(users.id, producerUserId));
  });

  test("producer starts a quote, leaves, comes back on the last step and sends it", async ({ page, context }) => {
    test.setTimeout(180_000);
    await context.addCookies([
      { name: "authjs.session-token", value: producerToken, url: "http://localhost:3000", httpOnly: true, sameSite: "Lax" },
    ]);
    const draftRows = () =>
      db.select().from(projectQuoteDraft).where(and(eq(projectQuoteDraft.producerId, producerId), eq(projectQuoteDraft.projectRequestId, requestId)));

    // AC-1: przycisk na stronie zapytania prowadzi do kreatora.
    await page.goto(`/pl/producer/panel/board/${requestId}`);
    await page.getByRole("link", { name: "Złóż ofertę" }).click({ timeout: 60_000 });
    await expect(page).toHaveURL(new RegExp(`/board/${requestId}/quote`), { timeout: 60_000 });
    await expect(page.locator("#quote-total-price")).toBeVisible({ timeout: 60_000 });

    // AC-7: samo otwarcie nie tworzy szkicu.
    expect(await draftRows()).toHaveLength(0);

    // Krok 1, potem przejście do kroku 3 (zapis przy zmianie kroku).
    // Pierwszy wpis ponawiany do skutku: w trybie dev strona bywa widoczna przed hydratacją.
    await expect(async () => {
      await page.locator("#quote-total-price").fill("");
      await page.locator("#quote-total-price").fill("1.202.900");
      await expect(page.getByRole("button", { name: /^1\. Cena, .*gotowe$/ })).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 60_000 });
    await goToStep(page, 3, "Logistyka");
    await expect(page).toHaveURL(/step=3/);
    await expect(page.getByText(/Zapisano \d/)).toBeVisible({ timeout: 20_000 });
    const [saved] = await draftRows();
    expect(saved).toMatchObject({ lastStep: 3, variantKey: "" });
    expect((saved!.payload as { totalPriceEur?: string }).totalPriceEur).toBe("1.202.900");

    // AC-8: powrót (bez ?step) otwiera ostatni krok z danymi.
    await page.goto(`/pl/producer/panel/board/${requestId}/quote`);
    await expect(page.getByRole("heading", { name: "Logistyka" })).toBeVisible({ timeout: 60_000 });
    await goToStep(page, 1, "Cena");
    await expect(page.locator("#quote-total-price")).toHaveValue("1.202.900");

    // „Zapisz i dokończ później” wraca na stronę zapytania z komunikatem i „Dokończ szkic”.
    await page.getByRole("button", { name: "Zapisz i dokończ później" }).click();
    await expect(page.getByText("Szkic zapisany.")).toBeVisible({ timeout: 60_000 });
    await page.getByRole("link", { name: "Dokończ szkic" }).click();
    await expect(page.locator("#quote-total-price")).toHaveValue("1.202.900", { timeout: 60_000 });

    // Uzupełnienie braków i wysłanie z kroku 5.
    await goToStep(page, 2, "Zakres");
    await page.locator("#quote-scope-included").fill("Dom w stanie deweloperskim");
    await goToStep(page, 4, "Warunki");
    await page.locator("#quote-valid-until").fill("2099-12-31");
    await goToStep(page, 5, "Podsumowanie i wysyłka");
    await page.getByRole("button", { name: "Wyślij wycenę" }).click();
    await expect(page.getByRole("heading", { name: "Wycena wysłana" })).toBeVisible({ timeout: 30_000 });

    // AC-12, AC-29: oferta jak z formularza, szkic usunięty.
    const [quote] = await db.select().from(projectQuote).where(eq(projectQuote.producerId, producerId));
    expect(quote).toMatchObject({ status: "active", kind: "form", totalPriceCents: 120290000, validUntil: "2099-12-31", scopeIncluded: "Dom w stanie deweloperskim" });
    expect(await draftRows()).toHaveLength(0);
  });
});
