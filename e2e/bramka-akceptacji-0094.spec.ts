import { expect, test, type Page } from "@playwright/test";
import { eq, inArray, or } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { assertDevOrStagingDatabase } from "@/lib/db/dev-database-guard";
import { getMatchedProducersForRequest } from "@/lib/db/project-request-matching";
import {
  auditLog,
  client,
  producer,
  producerCapacityProfile,
  producerDeliveryCountry,
  producerMember,
  product,
  projectRequest,
  projectRequestGroup,
  projectRequestProducerOverride,
  projectRequestView,
  sessions,
  users,
} from "@/lib/db/schema";
import { finishRequest, startOwnProjectRequest } from "./request-wizard";

// Spec 0094: bramka akceptacji zapytań. Gość wysyła grupę, producent jej nie widzi, admin
// zatwierdza albo odrzuca; zweryfikowany klient omija bramkę; anulowane zapytanie z bramki nie
// daje się wznowić. Przed zatwierdzeniem test wyklucza wyjątkiem wszystkich innych producentów z
// bazy dev, żeby maile po zatwierdzeniu szły tylko do producenta testowego (domena example.test).
// Uruchamiać najlepiej na serwerze bez klucza Resend:
// node --env-file=.env.local node_modules/@playwright/test/cli.js test e2e/bramka-akceptacji-0094.spec.ts
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";

test.describe("spec 0094: bramka akceptacji zapytań", () => {
  const id = crypto.randomUUID().slice(0, 8);
  const adminUserId = crypto.randomUUID();
  const producerUserId = crypto.randomUUID();
  const verifiedUserId = crypto.randomUUID();
  const unverifiedUserId = crypto.randomUUID();
  const producerId = crypto.randomUUID();
  const verifiedClientId = crypto.randomUUID();
  const unverifiedClientId = crypto.randomUUID();
  const emails = {
    approve: `e2e-0094-approve-${id}@example.test`,
    reject: `e2e-0094-reject-${id}@example.test`,
    verified: `e2e-0094-verified-${id}@example.test`,
    unverified: `e2e-0094-unverified-${id}@example.test`,
  };
  const tokens = { admin: crypto.randomUUID(), producer: crypto.randomUUID(), verified: crypto.randomUUID(), unverified: crypto.randomUUID() };

  test.beforeAll(async () => {
    await assertDevOrStagingDatabase();
    await db.insert(users).values([
      { id: adminUserId, email: `e2e-0094-admin-${id}@example.test`, phone: "+48000000941", role: "admin", emailVerified: new Date() },
      { id: producerUserId, email: `e2e-0094-prod-${id}@example.test`, phone: "+48000000942", role: "producer", emailVerified: new Date() },
      { id: verifiedUserId, email: emails.verified, phone: "+48000000943", role: "client", emailVerified: new Date() },
      { id: unverifiedUserId, email: emails.unverified, phone: "+48000000944", role: "client", emailVerified: new Date() },
    ]);
    await db.insert(producer).values({
      id: producerId,
      userId: producerUserId,
      nip: `E94${producerId.slice(0, 8)}`,
      name: `E2E 0094 Producent ${id}`,
      countryCode: "PL",
      technology: "szkielet-drewniany",
    });
    await db.insert(producerMember).values({ producerId, userId: producerUserId });
    await db.insert(producerCapacityProfile).values({ producerId, volumeVerificationStatus: "approved" });
    await db.insert(producerDeliveryCountry).values({ producerId, countryCode: "PL" });
    await db.insert(product).values({ producerId, family: "dom", status: "published", name: `E2E 0094 dom ${id}` });
    await db.insert(client).values([
      { id: verifiedClientId, userId: verifiedUserId, b2bVerificationStatus: "approved", companyName: "E2E 0094 Verified", nip: `E4V${id}` },
      { id: unverifiedClientId, userId: unverifiedUserId },
    ]);
    await db.insert(sessions).values(
      Object.entries({
        [tokens.admin]: adminUserId,
        [tokens.producer]: producerUserId,
        [tokens.verified]: verifiedUserId,
        [tokens.unverified]: unverifiedUserId,
      }).map(([sessionToken, userId]) => ({ sessionToken, userId, expires: new Date(Date.now() + 3600_000) })),
    );
  });

  test.afterAll(async () => {
    const all = Object.values(emails);
    const requests = await db.select({ id: projectRequest.id }).from(projectRequest).where(inArray(projectRequest.contactEmail, all));
    const requestIds = requests.map((row) => row.id);
    if (requestIds.length > 0) {
      await db.delete(projectRequestProducerOverride).where(inArray(projectRequestProducerOverride.projectRequestId, requestIds));
      await db.delete(projectRequestView).where(inArray(projectRequestView.projectRequestId, requestIds));
      await db.delete(projectRequest).where(inArray(projectRequest.id, requestIds));
    }
    await db.delete(projectRequestGroup).where(inArray(projectRequestGroup.contactEmail, all));
    await db.delete(sessions).where(inArray(sessions.sessionToken, Object.values(tokens)));
    await db.delete(product).where(eq(product.producerId, producerId));
    await db.delete(producerDeliveryCountry).where(eq(producerDeliveryCountry.producerId, producerId));
    await db.delete(producerCapacityProfile).where(eq(producerCapacityProfile.producerId, producerId));
    await db.delete(producerMember).where(eq(producerMember.producerId, producerId));
    await db.delete(producer).where(eq(producer.id, producerId));
    await db.delete(client).where(inArray(client.id, [verifiedClientId, unverifiedClientId]));
    const userIds = [adminUserId, producerUserId, verifiedUserId, unverifiedUserId];
    await db.delete(auditLog).where(or(inArray(auditLog.actorUserId, userIds), inArray(auditLog.recordId, [verifiedClientId, unverifiedClientId])));
    await db.delete(users).where(inArray(users.id, userIds));
  });

  async function signIn(page: Page, token: string | null) {
    await page.context().clearCookies();
    if (token) {
      await page.context().addCookies([{ name: "authjs.session-token", value: token, url: BASE_URL, httpOnly: true, sameSite: "Lax" as const }]);
    }
  }

  async function sendRequest(page: Page, email: string) {
    await startOwnProjectRequest(page, { name: "E2E 0094 Inwestor", email, units: 7 });
    await finishRequest(page, { name: "E2E 0094 Inwestor", email });
    await expect(page.getByRole("heading", { name: "Zapytanie wysłane" })).toBeVisible({ timeout: 90_000 });
    const [row] = await db.select().from(projectRequest).where(eq(projectRequest.contactEmail, email));
    return row;
  }

  async function requestById(requestId: string) {
    const [row] = await db.select().from(projectRequest).where(eq(projectRequest.id, requestId));
    return row;
  }

  // Tylko producent testowy ma dostać maile po zatwierdzeniu.
  async function excludeOtherProducers(requestId: string) {
    const others = (await getMatchedProducersForRequest(requestId)).filter((match) => match.producerId !== producerId);
    if (others.length === 0) return;
    await db.insert(projectRequestProducerOverride).values(
      others.map((match) => ({ projectRequestId: requestId, producerId: match.producerId, mode: "exclude" as const, createdByUserId: adminUserId })),
    );
  }

  async function expectHiddenFromProducer(page: Page, requestId: string) {
    await signIn(page, tokens.producer);
    await page.goto(`/pl/producer/panel/board/${requestId}`);
    // Zalogowany producent z zatwierdzonym wolumenem dostaje 404 (adres zostaje), bez treści zapytania.
    await expect(page.getByRole("heading", { name: /Nie znaleziono|404|nie istnieje/i }).first()).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("button", { name: "Złóż ofertę" })).toHaveCount(0);
  }

  async function expectVisibleToProducer(page: Page, requestId: string) {
    await signIn(page, tokens.producer);
    await page.goto(`/pl/producer/panel/board/${requestId}`);
    await expect(page.getByRole("button", { name: "Złóż ofertę" })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByText("Termin ofert", { exact: true })).toBeVisible();
  }

  test("guest request waits, admin approves, producer sees it with a deadline", async ({ page }) => {
    test.setTimeout(360_000);
    await signIn(page, null);
    const created = await sendRequest(page, emails.approve);
    // AC-1, AC-5
    expect(created).toMatchObject({ status: "pending_review", heldForReview: true, approvedAt: null });
    await expect(page.getByText(/Producenci zobaczą je po zatwierdzeniu/)).toBeVisible();
    await expect(page.getByText(/oferty do /i)).toHaveCount(0);

    // AC-2
    await expectHiddenFromProducer(page, created.id);

    // AC-6, AC-7, AC-8
    await signIn(page, tokens.admin);
    await page.goto("/pl/internal/large-orders?status=pending_review");
    await expect(page.getByText(emails.approve).first()).toBeVisible({ timeout: 90_000 });
    await expect(page.getByText("czeka na zatwierdzenie").first()).toBeVisible();
    await excludeOtherProducers(created.id);
    await page.goto(`/pl/internal/large-orders/${created.id}?kind=request`);
    const gate = page.getByRole("region", { name: "Zatwierdzenie" });
    await expect(gate.getByText("dopasowanych producentów: 1")).toBeVisible({ timeout: 90_000 });
    await expect(page.getByRole("button", { name: "Zamknij zapytanie" })).toHaveCount(0);
    await gate.getByRole("button", { name: "Zatwierdź", exact: true }).click();
    await expect.poll(async () => (await requestById(created.id)).status, { timeout: 60_000 }).toBe("open");
    const approved = await requestById(created.id);
    expect(approved.deadlineAt.getTime() - approved.approvedAt!.getTime()).toBe(14 * 86_400_000);

    await expectVisibleToProducer(page, created.id);
  });

  test("admin rejects with a note, nobody else sees the request", async ({ page }) => {
    test.setTimeout(360_000);
    await signIn(page, null);
    const created = await sendRequest(page, emails.reject);

    await signIn(page, tokens.admin);
    await page.goto(`/pl/internal/large-orders/${created.id}?kind=request`);
    const gate = page.getByRole("region", { name: "Zatwierdzenie" });
    await gate.getByRole("button", { name: "Odrzuć", exact: true }).click({ timeout: 90_000 });
    const confirm = gate.getByRole("button", { name: "Odrzuć inwestycję" });
    await expect(confirm).toBeDisabled();
    await gate.getByRole("textbox").fill(`Brakuje danych o terenie ${id}`);
    await confirm.click();
    // AC-10
    await expect.poll(async () => (await requestById(created.id)).status, { timeout: 60_000 }).toBe("closed");
    expect(await requestById(created.id)).toMatchObject({ closedReason: "staff_closed", reviewNote: `Brakuje danych o terenie ${id}`, approvedAt: null });
    await expectHiddenFromProducer(page, created.id);
  });

  test("a client with approved B2B skips the gate", async ({ page }) => {
    test.setTimeout(240_000);
    await signIn(page, tokens.verified);
    // Mail do producentów wychodzi od razu, więc tu tylko stan i widoczność.
    const created = await sendRequest(page, emails.verified);
    expect(created).toMatchObject({ status: "open", heldForReview: false, clientId: verifiedClientId });
    await expect(page.getByText(/Producenci zobaczą je po zatwierdzeniu/)).toHaveCount(0);
    await expectVisibleToProducer(page, created.id);
  });

  test("the investor sees the waiting state, cancels, and cannot reopen", async ({ page }) => {
    test.setTimeout(300_000);
    await signIn(page, tokens.unverified);
    const created = await sendRequest(page, emails.unverified);
    expect(created.status).toBe("pending_review");

    // AC-11
    await page.goto("/pl/panel/quotes");
    const row = page.getByRole("list", { name: "Pozycje inwestycji" }).getByRole("listitem").first();
    await expect(row).toContainText("Czeka na zatwierdzenie", { timeout: 90_000 });
    await row.locator("summary").click();
    await expect(row.getByText("Termin ofert ruszy po zatwierdzeniu").first()).toBeVisible();
    await row.getByRole("button", { name: "Zamknij zapytanie", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Zamknij zapytanie", exact: true }).click();
    // AC-3, AC-13
    await expect.poll(async () => (await requestById(created.id)).status, { timeout: 60_000 }).toBe("closed");
    await page.goto("/pl/panel/quotes");
    await expect(page.getByRole("heading", { level: 2, name: "Zamknięte zapytania" })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByRole("button", { name: /Wznów/ })).toHaveCount(0);
  });
});
