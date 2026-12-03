import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { assertDevOrStagingDatabase } from "@/lib/db/dev-database-guard";
import {
  auditLog,
  client,
  inquiryAttachment,
  producer,
  producerCapacityProfile,
  producerMember,
  product,
  projectQuote,
  projectRequest,
  projectRequestGroup,
  projectRequestView,
  sessions,
  users,
} from "@/lib/db/schema";
import { deletePrivateObject, uploadPrivateObject } from "@/lib/storage/private-r2-client";

// Spec 0092 kawałki 3 i 4 (AC-18, AC-22 do AC-25, AC-28): inwestycja z trzema pozycjami u
// producenta, w adminie i w panelu inwestora, plus zapytanie bez grupy obok (regresja 0070).
// Dane zakładane wprost w bazie dev (kreator to kawałek 2), plik wspólny jako prawdziwy obiekt
// w prywatnym R2 dev. Uruchamiać:
// node --env-file=.env.local node_modules/@playwright/test/cli.js test e2e/inwestycja-0092.spec.ts
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test.describe("spec 0092: inwestycja u producenta, w adminie i w panelu", () => {
  const id = crypto.randomUUID().slice(0, 8);
  const adminUserId = crypto.randomUUID();
  const clientUserId = crypto.randomUUID();
  const clientId = crypto.randomUUID();
  const producerUserId = crypto.randomUUID();
  const producerId = crypto.randomUUID();
  const productId = crypto.randomUUID();
  const groupId = crypto.randomUUID();
  const sharedKey = `inquiry-attachments/e2e-0092-${id}.png`;
  const email = `e2e-0092-client-${id}@example.test`;
  const tokens = { admin: crypto.randomUUID(), client: crypto.randomUUID(), producer: crypto.randomUUID() };
  const positionIds: string[] = [];
  let ungroupedId = "";

  test.beforeAll(async () => {
    await assertDevOrStagingDatabase();
    await db.insert(users).values([
      { id: adminUserId, email: `e2e-0092-admin-${id}@example.test`, phone: "+48000000971", role: "admin", emailVerified: new Date() },
      { id: clientUserId, email, phone: "+48000000972", role: "client", emailVerified: new Date() },
      { id: producerUserId, email: `e2e-0092-prod-${id}@example.test`, phone: "+48000000973", role: "producer", emailVerified: new Date() },
    ]);
    await db.insert(client).values({ id: clientId, userId: clientUserId });
    await db.insert(producer).values({
      id: producerId,
      userId: producerUserId,
      nip: `EG${producerId.slice(0, 9)}`,
      name: "E2E 0092 Producent",
      countryCode: "PL",
      technology: "szkielet-drewniany",
    });
    await db.insert(producerMember).values({ producerId, userId: producerUserId });
    await db.insert(producerCapacityProfile).values({ producerId, volumeVerificationStatus: "approved" });
    await db.insert(product).values({
      id: productId,
      producerId,
      family: "dom",
      status: "published",
      name: `E2E Dom Inspiracja ${id}`,
      slug: `e2e-dom-inspiracja-${id}`,
    });
    await db.insert(sessions).values(
      Object.entries({ [tokens.admin]: adminUserId, [tokens.client]: clientUserId, [tokens.producer]: producerUserId }).map(
        ([sessionToken, userId]) => ({ sessionToken, userId, expires: new Date(Date.now() + 3600_000) }),
      ),
    );

    await db.insert(projectRequestGroup).values({
      id: groupId,
      contactName: "E2E Inwestor",
      contactEmail: email,
      contactLocale: "pl",
      countryCode: "NL",
      locationDetail: `Zeeland ${id}`,
      projectType: "holiday-park",
      extrasNote: "Uwagi ogólne E2E",
    });
    const base = {
      clientId,
      groupId,
      contactName: "E2E Inwestor",
      contactEmail: email,
      contactLocale: "pl",
      countryCode: "NL",
      locationDetail: `Zeeland ${id}`,
      projectType: "holiday-park" as const,
      families: ["dom" as const],
      extrasNote: "Uwagi ogólne E2E",
    };
    // Kolejno: wyzwalacz nadaje numery pozycji w kolejności wstawiania.
    for (const values of [
      { unitCount: 10, inspirationProductId: productId, inspirationName: `E2E Dom Inspiracja ${id}`, positionNote: `Uwagi pozycji 1 ${id}` },
      { unitCount: 5, inspirationName: `E2E Model Zdjęty ${id}`, positionNote: `Uwagi pozycji 2 ${id}` },
      { unitCount: 1, positionNote: "Własny projekt recepcji" },
    ]) {
      const [row] = await db.insert(projectRequest).values({ ...base, ...values }).returning({ id: projectRequest.id });
      positionIds.push(row.id);
    }
    const [single] = await db
      .insert(projectRequest)
      .values({ clientId, contactName: "E2E Inwestor", contactEmail: email, contactLocale: "pl", countryCode: "PL", projectType: "resort", families: ["dom"], unitCount: 4 })
      .returning({ id: projectRequest.id });
    ungroupedId = single.id;

    await uploadPrivateObject(sharedKey, PNG, "image/png");
    await db.insert(inquiryAttachment).values({
      projectRequestGroupId: groupId,
      r2Key: sharedKey,
      filename: "plan-terenu.png",
      mimeType: "image/png",
      sizeBytes: PNG.byteLength,
      uploadedByKind: "client",
      uploadedByUserId: clientUserId,
      label: "site",
      caption: `Działka nad jeziorem ${id}`,
    });
  });

  test.afterAll(async () => {
    const requestIds = [...positionIds, ungroupedId].filter(Boolean);
    await deletePrivateObject(sharedKey).catch(() => undefined);
    await db.delete(inquiryAttachment).where(eq(inquiryAttachment.projectRequestGroupId, groupId));
    if (requestIds.length > 0) {
      await db.delete(projectRequestView).where(inArray(projectRequestView.projectRequestId, requestIds));
      await db.delete(projectQuote).where(inArray(projectQuote.projectRequestId, requestIds));
      await db.delete(projectRequest).where(inArray(projectRequest.id, requestIds));
    }
    await db.delete(projectRequestGroup).where(eq(projectRequestGroup.id, groupId));
    await db.delete(sessions).where(inArray(sessions.sessionToken, Object.values(tokens)));
    await db.delete(product).where(eq(product.id, productId));
    await db.delete(producerCapacityProfile).where(eq(producerCapacityProfile.producerId, producerId));
    await db.delete(producerMember).where(eq(producerMember.producerId, producerId));
    await db.delete(producer).where(eq(producer.id, producerId));
    await db.delete(client).where(eq(client.id, clientId));
    await db.delete(auditLog).where(inArray(auditLog.actorUserId, [adminUserId, clientUserId, producerUserId]));
    await db.delete(users).where(inArray(users.id, [adminUserId, clientUserId, producerUserId]));
  });

  test("producer sees its position and shared files only, admin sees the investment, investor cancels it", async ({ page, context }) => {
    test.setTimeout(300_000);
    const as = async (token: string) => {
      await context.clearCookies();
      await context.addCookies([{ name: "authjs.session-token", value: token, url: BASE_URL, httpOnly: true, sameSite: "Lax" as const }]);
    };

    // --- Producent (AC-18, AC-22) ---
    await as(tokens.producer);
    await page.goto(`/pl/producer/panel/board/${positionIds[0]}`);
    await expect(page.getByRole("heading", { name: "Co wycenić" })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByText(`E2E Dom Inspiracja ${id}`)).toBeVisible();
    await expect(page.getByRole("link", { name: "Zobacz w katalogu" })).toHaveAttribute("href", `/pl/project/e2e-dom-inspiracja-${id}`);
    await expect(page.getByText(`Uwagi pozycji 1 ${id}`)).toBeVisible();
    await expect(page.getByText("Uwagi ogólne E2E")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pliki wspólne inwestycji" })).toBeVisible();
    await expect(page.getByText("Teren", { exact: true })).toBeVisible();
    await expect(page.getByText(`Działka nad jeziorem ${id}`)).toBeVisible();
    // Producent nie widzi innych pozycji ani grupy.
    await expect(page.getByText(`E2E Model Zdjęty ${id}`)).toHaveCount(0);
    await expect(page.getByText(/Inwestycja:/)).toHaveCount(0);
    const downloadPromise = page.waitForEvent("download", { timeout: 30_000 });
    await page.getByRole("button", { name: "Pobierz" }).click();
    expect((await downloadPromise).suggestedFilename()).toBe("plan-terenu.png");

    // Model spoza katalogu: nazwa zostaje, zamiast linku dopisek, zamiast zdjęcia grafika zastępcza (AC-12, AC-15).
    await page.goto(`/pl/producer/panel/board/${positionIds[1]}`);
    await expect(page.getByText(`E2E Model Zdjęty ${id}`)).toBeVisible({ timeout: 90_000 });
    await expect(page.getByText("Tego modelu nie ma już w katalogu.")).toBeVisible();
    await expect(page.getByTestId("inspiration-fallback")).toBeVisible();

    // --- Admin (AC-18, AC-23) ---
    await as(tokens.admin);
    await page.goto("/pl/internal/large-orders");
    await expect(page.getByText("Inwestycja: 3 pozycje").first()).toBeVisible({ timeout: 90_000 });
    await page.goto(`/pl/internal/large-orders/${positionIds[0]}?kind=request`);
    const positionsNav = page.getByRole("navigation", { name: "Pozycje inwestycji" });
    await expect(positionsNav).toBeVisible({ timeout: 90_000 });
    await expect(positionsNav.getByText(/\(ta pozycja\)/)).toBeVisible();
    await positionsNav.getByRole("link", { name: new RegExp(`2\\. E2E Model Zdjęty ${id}`) }).click();
    // Spec 0093 AC-24: tytuł z widoku zapytania (RequestBrief), nazwa modelu w „Co wycenić”.
    await expect(page.getByRole("heading", { level: 1, name: "5 domów · Park wypoczynkowy · Holandia" })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByText(`E2E Model Zdjęty ${id}`).first()).toBeVisible();
    // Ukrycie pliku wspólnego działa raz dla całej grupy.
    const shared = page.locator("section", { has: page.getByRole("heading", { name: "Pliki wspólne inwestycji" }) });
    await shared.getByRole("button", { name: "Ukryj" }).click();
    await shared.getByLabel(/Powód ukrycia/).fill("dane kontaktowe na planie");
    await shared.getByRole("button", { name: "Ukryj plik" }).click();
    await expect(shared.getByText("Ukryty przez ModularHub")).toBeVisible({ timeout: 30_000 });
    await as(tokens.producer);
    await page.goto(`/pl/producer/panel/board/${positionIds[0]}`);
    await expect(page.getByRole("heading", { name: "Co wycenić" })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByRole("heading", { name: "Pliki wspólne inwestycji" })).toHaveCount(0);

    // --- Inwestor (AC-24, AC-25, AC-28) ---
    await as(tokens.client);
    await page.goto("/pl/panel/quotes");
    const card = page.locator("section", { has: page.getByRole("heading", { level: 2, name: "Inwestycja: Holandia" }) });
    await expect(card).toBeVisible({ timeout: 90_000 });
    const rows = card.getByRole("list", { name: "Pozycje inwestycji" }).getByRole("listitem");
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText(`1. E2E Dom Inspiracja ${id}`);
    await expect(rows.nth(2)).toContainText("3. Własny projekt (dom)");
    // Klient widzi plik wspólny (ukryty jest oznaczony).
    await expect(card.getByRole("heading", { name: "Pliki wspólne inwestycji" })).toBeVisible();
    await expect(card.getByText("Ukryty przez ModularHub")).toBeVisible();
    // Rozwinięcie wiersza pokazuje dzisiejszy widok zapytania.
    await rows.nth(0).locator("summary").click();
    await expect(rows.nth(0).getByRole("button", { name: "Zamknij zapytanie" })).toBeVisible();
    // Zapytanie bez grupy wygląda jak dziś (osobna karta poza inwestycją).
    await expect(card.getByText("Zapytanie o projekt: Polska")).toHaveCount(0);

    await card.getByRole("button", { name: "Anuluj całą inwestycję" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Anuluj inwestycję" }).click();
    await expect(dialog.getByText("Zamknięto: 3, pominięto: 0.")).toBeVisible({ timeout: 60_000 });
    await dialog.getByRole("button", { name: "Zamknij" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Zamknięte zapytania" })).toBeVisible({ timeout: 60_000 });

    const after = await db
      .select({ id: projectRequest.id, status: projectRequest.status, closedReason: projectRequest.closedReason })
      .from(projectRequest)
      .where(inArray(projectRequest.id, [...positionIds, ungroupedId]));
    const byId = new Map(after.map((row) => [row.id, row]));
    for (const positionId of positionIds) expect(byId.get(positionId)).toMatchObject({ status: "closed", closedReason: "client_cancelled" });
    expect(byId.get(ungroupedId)?.status).toBe("open");
  });
});
