import { expect, test } from "@playwright/test";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { assertDevOrStagingDatabase } from "@/lib/db/dev-database-guard";
import {
  auditLog,
  producer,
  producerCapacityProfile,
  producerMember,
  projectQuote,
  projectRequest,
  projectRequestProducerOverride,
  projectRequestView,
  sessions,
  users,
} from "@/lib/db/schema";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// Spec 0089: pulpit producenta wokół ModularProjects. Producent bez produktów pasuje tylko do
// projektów własnych ModularHub z wierszem `include`, więc dane innych testów na niego nie wpływają.
test.describe("spec 0089: pulpit producenta ModularProjects", () => {
  const userId = crypto.randomUUID();
  const producerId = crypto.randomUUID();
  const token = crypto.randomUUID();
  const tag = producerId.slice(0, 6);

  const fresh = crypto.randomUUID();
  const soon1 = crypto.randomUUID();
  const soon2 = crypto.randomUUID();
  const accepted = crypto.randomUUID();
  const rejected = crypto.randomUUID();
  const allRequests = [fresh, soon1, soon2, accepted, rejected];
  const title = (id: string) => `E2E 0089 ${tag} ${allRequests.indexOf(id) + 1}`;

  test.beforeAll(async () => {
    await assertDevOrStagingDatabase();
    const now = Date.now();
    await db.insert(users).values({ id: userId, email: `e2e-0089-${userId}@example.test`, phone: "+48000000989", role: "producer", emailVerified: new Date() });
    await db.insert(producer).values({ id: producerId, userId, nip: `E89${producerId.slice(0, 8)}`, name: `E2E Pulpit ${tag}`, countryCode: "PL", technology: "szkielet-drewniany" });
    await db.insert(producerMember).values({ producerId, userId });
    await db.insert(producerCapacityProfile).values({ producerId, volumeVerificationStatus: "approved" });
    const request = (id: string, createdAgo: number, deadlineIn: number, selectedAgo?: number) => ({
      id,
      isPlatformOwned: true,
      title: title(id),
      contactName: "E2E 0089",
      contactEmail: `e2e-0089-${id}@example.test`,
      countryCode: "PL",
      projectType: "resort" as const,
      families: ["dom" as const],
      unitCount: 28,
      status: "open" as const,
      createdAt: new Date(now - createdAgo),
      deadlineAt: new Date(now + deadlineIn),
      selectedAt: selectedAgo === undefined ? null : new Date(now - selectedAgo),
    });
    await db.insert(projectRequest).values([
      request(fresh, HOUR, 10 * DAY),
      request(soon1, 3 * DAY, DAY + HOUR),
      request(soon2, 2 * DAY, 2 * DAY + HOUR),
      request(accepted, 5 * DAY, 10 * DAY, HOUR),
      request(rejected, 5 * DAY, 10 * DAY, HOUR),
    ]);
    await db.insert(projectRequestProducerOverride).values(
      allRequests.map((id) => ({ projectRequestId: id, producerId, mode: "include" as const, createdByUserId: userId })),
    );
    await db.insert(projectQuote).values([
      { projectRequestId: accepted, producerId, totalPriceCents: 1000, status: "accepted" },
      { projectRequestId: rejected, producerId, totalPriceCents: 1000, status: "rejected" },
    ]);
    await db.insert(sessions).values({ sessionToken: token, userId, expires: new Date(now + HOUR) });
  });

  test.afterAll(async () => {
    await db.delete(sessions).where(eq(sessions.sessionToken, token));
    await db.delete(projectRequestView).where(inArray(projectRequestView.projectRequestId, allRequests));
    await db.delete(projectQuote).where(inArray(projectQuote.projectRequestId, allRequests));
    await db.delete(projectRequestProducerOverride).where(inArray(projectRequestProducerOverride.projectRequestId, allRequests));
    await db.delete(projectRequest).where(inArray(projectRequest.id, allRequests));
    await db.delete(producerCapacityProfile).where(eq(producerCapacityProfile.producerId, producerId));
    await db.delete(producerMember).where(eq(producerMember.producerId, producerId));
    await db.delete(producer).where(eq(producer.id, producerId));
    await db.delete(auditLog).where(eq(auditLog.actorUserId, userId));
    await db.delete(users).where(eq(users.id, userId));
  });

  test("projekty z „Nowe”, akcje z rozwijaniem, decyzja znika po otwarciu", async ({ page, context }) => {
    test.setTimeout(240_000);
    await context.addCookies([{ name: "authjs.session-token", value: token, url: "http://localhost:3000", httpOnly: true, sameSite: "Lax" }]);

    await page.goto("/pl/producer/panel");
    await expect(page.getByRole("heading", { name: "Najważniejsze akcje" })).toBeVisible({ timeout: 90_000 });

    // AC-7, AC-8: wybrana oferta, dwa terminy, odrzucona; trzy widoczne, czwarta pod „Pokaż więcej (1)”.
    await expect(page.getByText("ModularHub wybrał Twoją ofertę")).toBeVisible();
    await expect(page.getByText("Termin oferty mija za 1 dzień")).toBeVisible();
    await expect(page.getByText("Termin oferty mija za 2 dni")).toBeVisible();
    const rejectedRow = page.getByText("ModularHub wybrał inną ofertę");
    await expect(rejectedRow).toBeHidden();
    const showMore = page.getByText("Pokaż więcej (1)");
    await showMore.focus();
    await page.keyboard.press("Enter");
    await expect(rejectedRow).toBeVisible();

    // AC-2 do AC-4: trzy projekty, najnowszy nieotwarty z „Nowe” na górze, link do tablicy.
    await expect(page.getByRole("link", { name: "Zobacz wszystkie (3)" })).toHaveAttribute("href", "/pl/producer/panel/board");
    const freshCard = page.getByRole("link", { name: new RegExp(title(fresh)) });
    await expect(freshCard).toContainText("Nowe");
    await expect(freshCard).toContainText("28 domów · Dom");
    await expect(page.getByRole("link", { name: new RegExp(title(soon1)) })).toContainText("za 1 dzień");
    // AC-12: kafelek z liczbą projektów i nowych.
    await expect(page.getByText("3 nowe")).toBeVisible();

    // Wejście w szczegół zapisuje „otwarte” (spec 0088 AC-15); po powrocie „Nowe” znika.
    await freshCard.click();
    await expect(page).toHaveURL(new RegExp(`/board/${fresh}`), { timeout: 60_000 });
    await expect
      .poll(async () => (await db.select().from(projectRequestView).where(eq(projectRequestView.projectRequestId, fresh))).length, { timeout: 30_000 })
      .toBe(1);
    await page.goto("/pl/producer/panel");
    await expect(page.getByRole("link", { name: new RegExp(title(fresh)) })).not.toContainText("Nowe", { timeout: 60_000 });

    // AC-10: otwarcie projektu z wybraną ofertą zdejmuje akcję.
    await page.goto(`/pl/producer/panel/board/${accepted}`);
    await expect
      .poll(
        async () =>
          (
            await db
              .select()
              .from(projectQuote)
              .where(and(eq(projectQuote.projectRequestId, accepted), isNull(projectQuote.producerDecisionViewedAt)))
          ).length,
        { timeout: 60_000 },
      )
      .toBe(0);
    await page.goto("/pl/producer/panel");
    await expect(page.getByRole("heading", { name: "Najważniejsze akcje" })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("ModularHub wybrał Twoją ofertę")).toHaveCount(0);
  });
});
