import { expect, test, type Page } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { assertDevOrStagingDatabase } from "@/lib/db/dev-database-guard";
import {
  auditLog,
  producer,
  producerCapacityProfile,
  producerMember,
  product,
  projectRequest,
  projectRequestGroup,
  projectRequestView,
  sessions,
  users,
} from "@/lib/db/schema";

// Spec 0093 kawałek 4 (AC-18 do AC-26): widok zapytania u producenta i w adminie. Inwestycja
// z trzema pozycjami (dom z inspiracji, sauna z inspiracji, własny projekt kontenera
// gastronomicznego) i stare zapytanie bez nowych kolumn. Wiersze zakładane wprost w bazie dev
// w kształcie, który zapisuje kreator (kreator i zapis sprawdza e2e/kreator-0092.spec.ts).
// Uruchamiać:
// node --env-file=.env.local node_modules/@playwright/test/cli.js test e2e/widok-zapytania-0093.spec.ts
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";

test.describe("spec 0093: widok zapytania u producenta i w adminie", () => {
  const id = crypto.randomUUID().slice(0, 8);
  const adminUserId = crypto.randomUUID();
  const producerUserId = crypto.randomUUID();
  const producerId = crypto.randomUUID();
  const houseProductId = crypto.randomUUID();
  const saunaProductId = crypto.randomUUID();
  const containerProductId = crypto.randomUUID();
  const groupId = crypto.randomUUID();
  const email = `e2e-0093-view-${id}@example.test`;
  const tokens = { admin: crypto.randomUUID(), producer: crypto.randomUUID() };
  const positionIds: string[] = [];
  let oldRequestId = "";

  test.beforeAll(async () => {
    await assertDevOrStagingDatabase();
    await db.insert(users).values([
      { id: adminUserId, email: `e2e-0093-admin-${id}@example.test`, phone: "+48000000931", role: "admin", emailVerified: new Date() },
      { id: producerUserId, email: `e2e-0093-prod-${id}@example.test`, phone: "+48000000932", role: "producer", emailVerified: new Date() },
    ]);
    await db.insert(producer).values({
      id: producerId,
      userId: producerUserId,
      nip: `EV${producerId.slice(0, 9)}`,
      name: "E2E 0093 Producent",
      countryCode: "PL",
      technology: "szkielet-drewniany",
    });
    await db.insert(producerMember).values({ producerId, userId: producerUserId });
    await db.insert(producerCapacityProfile).values({ producerId, volumeVerificationStatus: "approved" });
    await db.insert(product).values([
      { id: houseProductId, producerId, family: "dom", status: "published", name: `E2E 0093 Dom ${id}`, slug: `e2e-0093-dom-${id}` },
      { id: saunaProductId, producerId, family: "spa-modulowe", spaSubcategory: "sauna", status: "published", name: `E2E 0093 Sauna ${id}`, slug: `e2e-0093-sauna-${id}` },
      { id: containerProductId, producerId, family: "kontenery-modulowe", containerSubcategory: "gastronomiczne", status: "published", name: `E2E 0093 Kontener ${id}`, slug: `e2e-0093-kontener-${id}` },
    ]);
    await db.insert(sessions).values(
      Object.entries({ [tokens.admin]: adminUserId, [tokens.producer]: producerUserId }).map(([sessionToken, userId]) => ({
        sessionToken,
        userId,
        expires: new Date(Date.now() + 3600_000),
      })),
    );

    const siteScope = { offerIncludes: ["transport", "assembly"], access: "difficult", utilities: "unknown" };
    await db.insert(projectRequestGroup).values({
      id: groupId,
      contactName: "E2E Inwestor 0093",
      contactEmail: email,
      contactLocale: "pl",
      countryCode: "NL",
      locationDetail: `Zeeland ${id}`,
      projectType: "holiday-park",
      extrasNote: `Uwagi ogólne 0093 ${id}`,
      siteScope,
    });
    const base = {
      groupId,
      contactName: "E2E Inwestor 0093",
      contactEmail: email,
      contactLocale: "pl",
      countryCode: "NL",
      locationDetail: `Zeeland ${id}`,
      projectType: "holiday-park" as const,
      extrasNote: `Uwagi ogólne 0093 ${id}`,
      siteScope,
      intendedUse: "year_round" as const,
    };
    // Kolejno: wyzwalacz nadaje numery pozycji w kolejności wstawiania.
    for (const values of [
      {
        families: ["dom" as const],
        unitCount: 10,
        floorAreaM2Min: 70,
        floorAreaM2Max: 80,
        completionStandard: "pod-klucz" as const,
        inspirationProductId: houseProductId,
        inspirationName: `E2E 0093 Dom ${id}`,
        positionSpecs: { v: 1, kind: "dom", investor: { bedrooms: 3 }, model: { floorAreaM2: 60, completionStandard: "pod-klucz", bedrooms: 3 } },
      },
      {
        families: ["spa-modulowe" as const],
        spaSubcategory: "sauna" as const,
        unitCount: 5,
        inspirationProductId: saunaProductId,
        inspirationName: `E2E 0093 Sauna ${id}`,
        positionNote: `Sauna przy jeziorze ${id}`,
        positionSpecs: { v: 1, kind: "sauna", investor: { seats: 8, heater: "wood", antechamber: "yes" }, model: { seats: 6, heater: "wood" } },
      },
      {
        families: ["kontenery-modulowe" as const],
        containerSubcategory: "gastronomiczne" as const,
        unitCount: 1,
        floorAreaM2Min: 30,
        floorAreaM2Max: 30,
        positionSpecs: { v: 1, kind: "kontener-gastronomiczny", investor: { kitchenScope: "light", connections: ["water", "sewage"] }, model: null },
      },
    ]) {
      const [row] = await db.insert(projectRequest).values({ ...base, ...values }).returning({ id: projectRequest.id });
      positionIds.push(row.id);
    }
    // Stare zapytanie (0070): bez grupy, pól rodziny, zakresu i podkategorii (AC-26).
    const [old] = await db
      .insert(projectRequest)
      .values({
        contactName: "E2E Inwestor 0093",
        contactEmail: email,
        contactLocale: "pl",
        countryCode: "DE",
        projectType: "resort",
        families: ["dom"],
        unitCount: 4,
        floorAreaM2Min: 50,
        floorAreaM2Max: 90,
      })
      .returning({ id: projectRequest.id });
    oldRequestId = old.id;
  });

  test.afterAll(async () => {
    const requestIds = [...positionIds, oldRequestId].filter(Boolean);
    if (requestIds.length > 0) {
      await db.delete(projectRequestView).where(inArray(projectRequestView.projectRequestId, requestIds));
      await db.delete(projectRequest).where(inArray(projectRequest.id, requestIds));
    }
    await db.delete(projectRequestGroup).where(eq(projectRequestGroup.id, groupId));
    await db.delete(sessions).where(inArray(sessions.sessionToken, Object.values(tokens)));
    await db.delete(product).where(inArray(product.id, [houseProductId, saunaProductId, containerProductId]));
    await db.delete(producerCapacityProfile).where(eq(producerCapacityProfile.producerId, producerId));
    await db.delete(producerMember).where(eq(producerMember.producerId, producerId));
    await db.delete(producer).where(eq(producer.id, producerId));
    await db.delete(auditLog).where(inArray(auditLog.actorUserId, [adminUserId, producerUserId]));
    await db.delete(users).where(inArray(users.id, [adminUserId, producerUserId]));
  });

  async function signIn(page: Page, token: string) {
    await page.context().clearCookies();
    await page.context().addCookies([{ name: "authjs.session-token", value: token, url: BASE_URL, httpOnly: true, sameSite: "Lax" as const }]);
  }

  test("producer: sauna position with table, site scope and answer checklist", async ({ page }) => {
    test.setTimeout(240_000);
    await signIn(page, tokens.producer);

    // AC-25: tablica pokazuje rodzinę z podkategorią.
    await page.goto("/pl/producer/panel/board");
    await expect(page.getByText("Spa · sauna").first()).toBeVisible({ timeout: 90_000 });
    await expect(page.getByText("Kontener · gastronomiczny").first()).toBeVisible();

    await page.goto(`/pl/producer/panel/board/${positionIds[1]}`);
    // AC-18: tytuł, znacznik dopasowania i pasek liczb.
    await expect(page.getByRole("heading", { level: 1, name: "5 saun · Park wypoczynkowy · Holandia" })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByText("pasuje do profilu")).toBeVisible();
    await expect(page.getByText(`Holandia, Zeeland ${id}`)).toBeVisible();
    // AC-19: tabela „W modelu / Inwestor” ze znacznikami.
    await expect(page.getByRole("heading", { name: "Co wycenić" })).toBeVisible();
    await expect(page.getByText(`E2E 0093 Sauna ${id}`)).toBeVisible();
    const table = page.getByRole("table");
    await expect(table.getByRole("row", { name: /Liczba miejsc/ })).toContainText("zmiana");
    await expect(table.getByRole("row", { name: /Przedsionek/ })).toContainText("wymaganie");
    await expect(table.getByRole("row", { name: /Piec/ })).not.toContainText("zmiana");
    // AC-20, AC-21: zakres i warunki, uwagi jako cytaty.
    await expect(page.getByRole("heading", { name: "Zakres i warunki na miejscu" })).toBeVisible();
    await expect(page.getByText("Dojazd utrudniony")).toBeVisible();
    await expect(page.getByText(`Sauna przy jeziorze ${id}`)).toBeVisible();
    await expect(page.getByText(`Uwagi ogólne 0093 ${id}`)).toBeVisible();
    // AC-22, AC-23: kolumna z przyciskiem oferty i listą „Na co odpowiedzieć”.
    const checklist = page.getByRole("region", { name: "Na co odpowiedzieć w ofercie" });
    await expect(checklist.getByRole("listitem")).toHaveText([
      "Liczba miejsc: inwestor chce 8 zamiast 6. Podaj cenę tej zmiany.",
      "Przedsionek: inwestor wymaga tak. Potwierdź, że to spełniasz, i podaj cenę.",
      "Podaj cenę transportu do miejsca inwestycji.",
      "Podaj cenę montażu na miejscu.",
      "Dojazd jest utrudniony. Napisz, jak dostarczysz i ustawisz moduły.",
      "Inwestor nie wie, jakie media są na terenie. Napisz, czego obiekt potrzebuje.",
    ]);
    // Producent nie widzi innych pozycji (0092 AC-22).
    await expect(page.getByText(`E2E 0093 Dom ${id}`)).toHaveCount(0);

    // Własny projekt kontenera: każdy parametr to wymaganie, metraż w tabeli.
    await page.goto(`/pl/producer/panel/board/${positionIds[2]}`);
    await expect(page.getByRole("heading", { level: 1, name: "1 kontener gastronomiczny · Park wypoczynkowy · Holandia" })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByText("Własny projekt inwestora")).toBeVisible();
    await expect(page.getByRole("table").getByRole("row", { name: /Metraż/ })).toContainText("wymaganie");
    await expect(page.getByRole("table").getByRole("row", { name: /Przyłącza w module/ })).toContainText("woda, kanalizacja");

    // Dom: metraż 70 do 80 przy modelu 60 to zmiana, standard równy modelowi bez znacznika.
    await page.goto(`/pl/producer/panel/board/${positionIds[0]}`);
    await expect(page.getByRole("heading", { level: 1, name: "10 domów · Park wypoczynkowy · Holandia" })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByRole("table").getByRole("row", { name: /Metraż/ })).toContainText("zmiana");
    await expect(page.getByRole("table").getByRole("row", { name: /Standard wykończenia/ })).not.toContainText("zmiana");

    // AC-26: stare zapytanie w nowym układzie, z metrażem i bez sekcji zakresu.
    await page.goto(`/pl/producer/panel/board/${oldRequestId}`);
    await expect(page.getByRole("heading", { level: 1, name: "4 domy · Resort · Niemcy" })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByRole("table")).toContainText("od 50 do 90 m²");
    await expect(page.getByRole("heading", { name: "Zakres i warunki na miejscu" })).toHaveCount(0);
  });

  test("admin: the same blocks without the checklist, plus admin sections", async ({ page }) => {
    test.setTimeout(180_000);
    await signIn(page, tokens.admin);
    await page.goto(`/pl/internal/large-orders/${positionIds[1]}?kind=request`);
    // AC-24: te same bloki tym samym komponentem.
    await expect(page.getByRole("heading", { level: 1, name: "5 saun · Park wypoczynkowy · Holandia" })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByRole("table").getByRole("row", { name: /Liczba miejsc/ })).toContainText("zmiana");
    await expect(page.getByRole("heading", { name: "Zakres i warunki na miejscu" })).toBeVisible();
    await expect(page.getByText("Na co odpowiedzieć w ofercie")).toHaveCount(0);
    await expect(page.getByText("pasuje do profilu")).toHaveCount(0);
    // Pod spodem dzisiejsze sekcje admina.
    await expect(page.getByRole("heading", { name: "Oferty producentów" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Pozycje inwestycji" })).toBeVisible();
    await expect(page.getByText(`e2e-0093-view-${id}@example.test`)).toBeVisible();

    // Admin widzi metraż, standard i użytkowanie domu.
    await page.goto(`/pl/internal/large-orders/${positionIds[0]}?kind=request`);
    await expect(page.getByRole("heading", { level: 1, name: "10 domów · Park wypoczynkowy · Holandia" })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByRole("table")).toContainText("od 70 do 80 m²");
    await expect(page.getByRole("table")).toContainText("Pod klucz");
    await expect(page.getByText("Cały rok")).toBeVisible();
  });
});
