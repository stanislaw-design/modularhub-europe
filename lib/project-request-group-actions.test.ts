import { eq, inArray } from "drizzle-orm";
import type { Session } from "next-auth";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

// Ten sam wzór co lib/project-request-actions.test.ts: prawdziwa baza dev, mocki tylko na
// granicach (obserwowalność, sesja, maile).
const trackEventMock = vi.hoisted(() => vi.fn());
const captureErrorMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/observability", () => ({ trackEvent: trackEventMock, captureError: captureErrorMock }));
const authMock = vi.hoisted(() => vi.fn<() => Promise<Session | null>>());
vi.mock("@/auth", () => ({ auth: authMock }));
const notifyClientMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const notifyTeamMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const notifyProducersMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
// lib/data/projects nie ładuje się pod Vitest/jsdom (jak w lib/case-actions.test.ts). Bez zdjęć z
// tabeli document okładka pochodzi z product.cover_image_url, tak jak na karcie ściany.
const documentPhotosMock = vi.hoisted(() => vi.fn(async () => new Map()));
vi.mock("@/lib/data/projects", () => ({ resolveProductDocumentPhotos: documentPhotosMock }));
// Kawałek 4 dołożył do tego modułu akcje panelu (anulowanie grupy, nowa pozycja); ich maile i
// dowiązanie po e mailu (project-quote-actions ciągnie next-auth) są tu tylko atrapami.
vi.mock("@/lib/project-quote-actions", () => ({ linkRequestsToClientOnLogin: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/notifications/large-order-team", () => ({
  notifyTeamOfClientCancelledGroup: vi.fn().mockResolvedValue(undefined),
  notifyTeamOfNewLargeOrder: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/notifications/large-order-producer", () => ({
  notifyProducersOfClosedRequest: vi.fn().mockResolvedValue(undefined),
  notifyProducersOfNewLargeOrder: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/notifications/large-order-client", () => ({ notifyClientOfRequestReceived: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/notifications/large-order-group", () => ({
  notifyClientOfGroupReceived: notifyClientMock,
  notifyTeamOfNewGroup: notifyTeamMock,
  notifyProducersOfNewGroup: notifyProducersMock,
}));

import { db } from "@/lib/db/client";
import { producer, product, projectRequest, projectRequestGroup, users } from "@/lib/db/schema";
import { verifyUploadToken } from "@/lib/inquiry-attachment-token";
import { submitProjectRequestGroup, type SubmitProjectRequestGroupInput } from "./project-request-group-actions";

describe.skipIf(!process.env.DATABASE_URL)("lib/project-request-group-actions: real DB, mocked mails", () => {
  const producerUserId = crypto.randomUUID();
  const producerId = crypto.randomUUID();
  const houseId = crypto.randomUUID();
  const saunaId = crypto.randomUUID();
  const emails: string[] = [];

  beforeAll(async () => {
    process.env.AUTH_SECRET ??= "test-secret-for-upload-tokens";
    await db.insert(users).values({ id: producerUserId, email: `pga-prod-${producerUserId}@example.test`, phone: "+48000000094", role: "producer" });
    await db.insert(producer).values({
      id: producerId,
      userId: producerUserId,
      nip: `PG${producerId.slice(0, 9)}`,
      name: "Group Action Producer",
      countryCode: "PL",
      technology: "szkielet-drewniany",
    });
    await db.insert(product).values([
      {
        id: houseId,
        producerId,
        family: "dom",
        status: "published",
        name: "Dom Testowy 80",
        coverImageUrl: "/images/test/dom-80.webp",
        floorAreaM2: 60,
        bedrooms: 2,
      },
      {
        id: saunaId,
        producerId,
        family: "spa-modulowe",
        spaSubcategory: "sauna",
        status: "draft",
        name: "Sauna Testowa",
        technicalSpecs: { seatingCapacity: 6, hasChangingArea: true },
      },
    ]);
  });

  afterAll(async () => {
    if (emails.length > 0) {
      await db.delete(projectRequest).where(inArray(projectRequest.contactEmail, emails));
      await db.delete(projectRequestGroup).where(inArray(projectRequestGroup.contactEmail, emails));
    }
    await db.delete(product).where(inArray(product.id, [houseId, saunaId]));
    await db.delete(producer).where(eq(producer.id, producerId));
    await db.delete(users).where(eq(users.id, producerUserId));
  });

  afterEach(() => {
    trackEventMock.mockClear();
    captureErrorMock.mockClear();
    notifyClientMock.mockReset().mockResolvedValue(undefined);
    notifyTeamMock.mockReset().mockResolvedValue(undefined);
    notifyProducersMock.mockReset().mockResolvedValue(undefined);
    authMock.mockReset().mockResolvedValue(null);
  });

  function newEmail(): string {
    const email = `pga-${crypto.randomUUID()}@example.test`;
    emails.push(email);
    return email;
  }

  function input(email: string, overrides: Partial<SubmitProjectRequestGroupInput> = {}): SubmitProjectRequestGroupInput {
    return {
      general: {
        countryCode: "NL",
        locationDetail: "Zeeland",
        projectType: "holiday-park",
        deliveryWindowFrom: "2027-04-01",
        deliveryWindowTo: "2027-06-30",
        intendedUse: "seasonal",
        intendedUseMonths: 7,
        extrasNote: "Teren nad jeziorem",
      },
      positions: [
        {
          inspirationProductId: houseId,
          family: "dom",
          fallbackName: "Podrobiona nazwa",
          unitCount: 20,
          floorAreaM2Min: 50,
          floorAreaM2Max: 80,
          completionStandard: "deweloperski",
        },
        {
          inspirationProductId: saunaId,
          family: "spa-modulowe",
          unitCount: 2,
          // Spec 0093 AC-2: przeglądarka przysyła standard i metraż dla sauny, serwer zapisuje NULL.
          completionStandard: "pod-klucz",
          floorAreaM2Min: 6,
          floorAreaM2Max: 6,
          deliveryWindowFrom: "2027-05-01",
          note: "Sauna przy plaży",
        },
        { family: "outdoor-kitchen", unitCount: 1, note: "Własny projekt kuchni" },
      ],
      contact: { contactName: "Jan Inwestor", contactEmail: email.toUpperCase(), contactPhone: "+31 600 000 000" },
      locale: "nl",
      ...overrides,
    };
  }

  async function requestsOf(groupId: string) {
    return db.select().from(projectRequest).where(eq(projectRequest.groupId, groupId)).orderBy(projectRequest.positionIndex);
  }

  it("creates one group and one request per position with copied general data and overrides (AC-14)", async () => {
    const email = newEmail();
    const result = await submitProjectRequestGroup(input(email));

    expect(result.ok).toBe(true);
    expect(result.requests?.map((request) => request.positionIndex)).toEqual([1, 2, 3]);

    const [group] = await db.select().from(projectRequestGroup).where(eq(projectRequestGroup.id, result.groupId!));
    expect(group).toMatchObject({ contactEmail: email, countryCode: "NL", projectType: "holiday-park", contactLocale: "nl", extrasNote: "Teren nad jeziorem" });
    // Spec 0093 AC-5: grupa nie zapisuje już metrażu ani standardu.
    expect(group).toMatchObject({ floorAreaM2Min: null, floorAreaM2Max: null, completionStandard: null });

    const rows = await requestsOf(result.groupId!);
    expect(rows.map((row) => row.id)).toEqual(result.requests?.map((request) => request.id));
    expect(rows.map((row) => row.families)).toEqual([["dom"], ["spa-modulowe"], ["outdoor-kitchen"]]);
    expect(rows.map((row) => row.unitCount)).toEqual([20, 2, 1]);
    for (const row of rows) {
      expect(row).toMatchObject({
        contactEmail: email,
        countryCode: "NL",
        locationDetail: "Zeeland",
        projectType: "holiday-park",
        intendedUse: "seasonal",
        intendedUseMonths: 7,
        extrasNote: "Teren nad jeziorem",
        contactLocale: "nl",
        trustSignal: "complete",
        // Spec 0094 AC-1: gość trafia do bramki.
        status: "pending_review",
        heldForReview: true,
        approvedAt: null,
      });
    }
    // Pozycja 1 (dom) ma własny metraż i standard i dziedziczy okno dostawy; pozycja 2 (sauna)
    // nadpisuje całe okno dostawy, a standard i metraż sauny serwer zeruje (spec 0093 AC-2).
    expect(rows[0]).toMatchObject({ floorAreaM2Min: 50, floorAreaM2Max: 80, completionStandard: "deweloperski", deliveryWindowFrom: "2027-04-01", deliveryWindowTo: "2027-06-30" });
    expect(rows[1]).toMatchObject({ completionStandard: null, floorAreaM2Min: null, floorAreaM2Max: null, deliveryWindowFrom: "2027-05-01", deliveryWindowTo: null, positionNote: "Sauna przy plaży" });
    // Kuchnia ogrodowa nie ma ani metrażu, ani standardu.
    expect(rows[2]).toMatchObject({ completionStandard: null, floorAreaM2Min: null, floorAreaM2Max: null });
    // Każde zapytanie ma swój termin, liczony od tej samej chwili.
    expect(new Set(rows.map((row) => row.deadlineAt.getTime())).size).toBe(1);
  });

  it("reads the inspiration name and cover from the database, not from the browser (AC-15)", async () => {
    const result = await submitProjectRequestGroup(input(newEmail()));
    const rows = await requestsOf(result.groupId!);

    expect(rows[0]).toMatchObject({ inspirationProductId: houseId, inspirationName: "Dom Testowy 80", inspirationImageUrl: "/images/test/dom-80.webp" });
    // Szkic produktu dalej istnieje w bazie: nazwa z bazy, brak okładki.
    expect(rows[1]).toMatchObject({ inspirationProductId: saunaId, inspirationName: "Sauna Testowa", inspirationImageUrl: null });
    // Własny projekt nie ma inspiracji.
    expect(rows[2]).toMatchObject({ inspirationProductId: null, inspirationName: null, inspirationImageUrl: null, positionNote: "Własny projekt kuchni" });
  });

  it("falls back to the browser name without a picture when the product is gone (AC-12, AC-15)", async () => {
    const gone = crypto.randomUUID();
    const result = await submitProjectRequestGroup(
      input(newEmail(), { positions: [{ inspirationProductId: gone, family: "spa-modulowe", subcategory: "sauna", fallbackName: "Usunięta sauna", unitCount: 3 }] }),
    );

    expect(result.ok).toBe(true);
    const [row] = await requestsOf(result.groupId!);
    expect(row).toMatchObject({ inspirationProductId: null, inspirationName: "Usunięta sauna", inspirationImageUrl: null, families: ["spa-modulowe"] });
    // Spec 0093 AC-7: brak produktu, więc podkategoria z kafelków, a model pusty.
    expect(row).toMatchObject({ spaSubcategory: "sauna", positionSpecs: { v: 1, kind: "sauna", investor: {}, model: null } });
  });

  it("stores the scope and site in the group and a copy in every request (spec 0093 AC-16, AC-17, AC-27)", async () => {
    const base = input(newEmail());
    const result = await submitProjectRequestGroup({
      ...base,
      general: {
        ...base.general,
        siteScope: { offerIncludes: ["assembly", "transport", "assembly"], access: "difficult", utilities: "unknown" },
      },
    });

    expect(result.ok).toBe(true);
    // Lista bez powtórzeń; kolejność zapisu nie ma znaczenia dla porównania (AC-19).
    const expected = { offerIncludes: ["assembly", "transport"], access: "difficult", utilities: "unknown" };
    const [group] = await db.select().from(projectRequestGroup).where(eq(projectRequestGroup.id, result.groupId!));
    expect(group.siteScope).toEqual(expected);
    const rows = await requestsOf(result.groupId!);
    expect(rows).toHaveLength(3);
    for (const row of rows) expect(row.siteScope).toEqual(expected);
    expect(trackEventMock).toHaveBeenCalledWith("project_request_group_submitted", expect.objectContaining({ hasSiteScope: true }), result.groupId);
  });

  it("saves NULL for an empty scope and site row, and rejects an unknown value (spec 0093 AC-17)", async () => {
    const base = input(newEmail());
    const empty = await submitProjectRequestGroup({ ...base, general: { ...base.general, siteScope: { offerIncludes: [], utilities: [] } } });
    expect(empty.ok).toBe(true);
    const [group] = await db.select().from(projectRequestGroup).where(eq(projectRequestGroup.id, empty.groupId!));
    expect(group.siteScope).toBeNull();
    for (const row of await requestsOf(empty.groupId!)) expect(row.siteScope).toBeNull();

    const bad = await submitProjectRequestGroup({
      ...input(newEmail()),
      general: { ...base.general, siteScope: { access: "helicopter" } as never },
    });
    expect(bad).toMatchObject({ ok: false, errorCode: "validation" });
  });

  it("issues a group token and one token per position, valid for the right parent only", async () => {
    const result = await submitProjectRequestGroup(input(newEmail()));

    expect(verifyUploadToken(result.groupUploadToken, "group", result.groupId!)).toBe(true);
    expect(verifyUploadToken(result.groupUploadToken, "request", result.groupId!)).toBe(false);
    for (const request of result.requests!) {
      expect(verifyUploadToken(result.uploadTokens![request.positionIndex], "request", request.id)).toBe(true);
    }
  });

  it("sends one mail of each kind with every position, and tracks events without personal data (AC-19, AC-20, AC-21, AC-27)", async () => {
    const email = newEmail();
    const result = await submitProjectRequestGroup(input(email));

    expect(notifyClientMock).toHaveBeenCalledTimes(1);
    expect(notifyTeamMock).toHaveBeenCalledTimes(1);
    // Spec 0094 AC-5: gość trafia do bramki, producenci dostają mail dopiero po zatwierdzeniu.
    expect(notifyProducersMock).not.toHaveBeenCalled();
    expect(notifyClientMock.mock.calls[0][0]).toMatchObject({ groupId: result.groupId, email, locale: "nl", reviewState: "pending_review" });
    expect(notifyTeamMock.mock.calls[0][0]).toMatchObject({ reviewState: "pending_review" });
    expect(notifyClientMock.mock.calls[0][0].positions.map((position: { name: string | null }) => position.name)).toEqual([
      "Dom Testowy 80",
      "Sauna Testowa",
      null,
    ]);
    expect(notifyTeamMock.mock.calls[0][0].positions).toHaveLength(3);
    expect(notifyTeamMock.mock.calls[0][0].positions[0]).toHaveProperty("matchedProducerCount");

    expect(trackEventMock).toHaveBeenCalledWith(
      "project_request_group_submitted",
      {
        positionCount: 3,
        families: ["dom", "spa-modulowe", "outdoor-kitchen"],
        countryCode: "NL",
        hasOwnProject: true,
        subcategories: ["sauna"],
        hasSiteScope: false,
        reviewState: "pending_review",
      },
      result.groupId,
    );
    expect(trackEventMock.mock.calls.filter(([name]) => name === "project_request_submitted")).toHaveLength(3);
    expect(JSON.stringify(trackEventMock.mock.calls)).not.toContain(email);
  });

  it("keeps the requests and reports success when a mail throws (AC-14)", async () => {
    notifyClientMock.mockRejectedValue(new Error("Resend down"));
    notifyProducersMock.mockRejectedValue(new Error("Resend down"));

    const result = await submitProjectRequestGroup(input(newEmail()));

    expect(result.ok).toBe(true);
    expect(await requestsOf(result.groupId!)).toHaveLength(3);
    expect(captureErrorMock).toHaveBeenCalled();
  });

  it("creates nothing and says how many positions still fit when the email limit would be passed (AC-16, AC-17)", async () => {
    const email = newEmail();
    await db.insert(projectRequest).values(
      Array.from({ length: 13 }, (_, index) => ({
        contactName: "Seed",
        contactEmail: email,
        countryCode: "PL",
        projectType: "resort" as const,
        families: ["dom" as const],
        unitCount: 1 + index,
      })),
    );

    const result = await submitProjectRequestGroup(input(email));

    expect(result).toMatchObject({ ok: false, errorCode: "email_limit", remaining: 2 });
    expect(await db.select().from(projectRequestGroup).where(eq(projectRequestGroup.contactEmail, email))).toHaveLength(0);
    const rows = await db.select().from(projectRequest).where(eq(projectRequest.contactEmail, email));
    expect(rows).toHaveLength(13);
    expect(rows.every((row) => row.groupId === null)).toBe(true);
    expect(notifyClientMock).not.toHaveBeenCalled();
  });

  it("rejects invalid input without writing: no positions, eleven positions, inverted window", async () => {
    const email = newEmail();
    const noPositions = await submitProjectRequestGroup(input(email, { positions: [] }));
    const eleven = await submitProjectRequestGroup(
      input(email, { positions: Array.from({ length: 11 }, () => ({ family: "dom" as const, unitCount: 1 })) }),
    );
    const inverted = await submitProjectRequestGroup(
      input(email, {
        positions: [{ family: "dom", unitCount: 1, startWindowFrom: "2027-05-01", startWindowTo: "2027-04-01" }],
      }),
    );

    for (const result of [noPositions, eleven, inverted]) expect(result).toMatchObject({ ok: false, errorCode: "validation" });
    expect(await db.select().from(projectRequestGroup).where(eq(projectRequestGroup.contactEmail, email))).toHaveLength(0);
  });

  // Spec 0094 AC-1, AC-5: bramka ustalana z sesji i B2B klienta.
  describe("review gate (spec 0094)", () => {
    async function signedInClient(b2b: "not_submitted" | "pending" | "approved" | "rejected") {
      const email = newEmail();
      const userId = crypto.randomUUID();
      const clientId = crypto.randomUUID();
      const { client } = await import("@/lib/db/schema");
      await db.insert(users).values({ id: userId, email, phone: "+48000000093", role: "client" });
      await db.insert(client).values({ id: clientId, userId, b2bVerificationStatus: b2b });
      authMock.mockResolvedValue({ user: { id: userId, email, role: "client" }, expires: "2099-01-01" } as unknown as Session);
      return {
        email,
        async cleanup() {
          await db.delete(projectRequest).where(eq(projectRequest.contactEmail, email));
          await db.delete(projectRequestGroup).where(eq(projectRequestGroup.contactEmail, email));
          await db.delete(client).where(eq(client.id, clientId));
          await db.delete(users).where(eq(users.id, userId));
        },
      };
    }

    it("sends a guest group to the gate: pending_review, no mail to producers, result says so (AC-1, AC-5)", async () => {
      const result = await submitProjectRequestGroup(input(newEmail()));
      expect(result).toMatchObject({ ok: true, reviewState: "pending_review" });
      const rows = await requestsOf(result.groupId!);
      expect(rows.every((row) => row.status === "pending_review" && row.heldForReview && row.approvedAt === null)).toBe(true);
      expect(notifyProducersMock).not.toHaveBeenCalled();
      expect(notifyClientMock.mock.calls[0][0]).toMatchObject({ reviewState: "pending_review" });
    });

    it("lets a client with approved B2B skip the gate: open, mail to producers (AC-1)", async () => {
      const investor = await signedInClient("approved");
      try {
        const result = await submitProjectRequestGroup(input(investor.email));
        expect(result).toMatchObject({ ok: true, reviewState: "published" });
        const rows = await requestsOf(result.groupId!);
        expect(rows.every((row) => row.status === "open" && !row.heldForReview)).toBe(true);
        expect(notifyProducersMock).toHaveBeenCalledTimes(1);
        expect(notifyClientMock.mock.calls[0][0]).toMatchObject({ reviewState: "open" });
      } finally {
        await investor.cleanup();
      }
    });

    it.each(["not_submitted", "pending", "rejected"] as const)("sends a client with B2B %s to the gate (AC-1)", async (b2b) => {
      const investor = await signedInClient(b2b);
      try {
        const result = await submitProjectRequestGroup(input(investor.email));
        expect(result.reviewState).toBe("pending_review");
        const rows = await requestsOf(result.groupId!);
        expect(rows.every((row) => row.status === "pending_review")).toBe(true);
        expect(notifyProducersMock).not.toHaveBeenCalled();
      } finally {
        await investor.cleanup();
      }
    });

    it("treats a guest who types the email of a verified client as unverified (AC-1)", async () => {
      const verified = await signedInClient("approved");
      try {
        authMock.mockResolvedValue(null);
        const result = await submitProjectRequestGroup(input(verified.email));
        expect(result.reviewState).toBe("pending_review");
      } finally {
        await verified.cleanup();
      }
    });

    it("ignores a status or reviewState sent by the browser (AC-1)", async () => {
      const result = await submitProjectRequestGroup({ ...input(newEmail()), reviewState: "published", status: "open" } as unknown as SubmitProjectRequestGroupInput);
      expect(result.reviewState).toBe("pending_review");
    });
  });

  it("links the requests to the signed in client when the email matches the session", async () => {
    const email = newEmail();
    const userId = crypto.randomUUID();
    const clientId = crypto.randomUUID();
    const { client } = await import("@/lib/db/schema");
    await db.insert(users).values({ id: userId, email, phone: "+48000000095", role: "client" });
    await db.insert(client).values({ id: clientId, userId });
    authMock.mockResolvedValue({ user: { id: userId, email, role: "client" }, expires: "2099-01-01" } as unknown as Session);

    try {
      const result = await submitProjectRequestGroup(input(email));
      const rows = await requestsOf(result.groupId!);
      expect(rows.every((row) => row.clientId === clientId)).toBe(true);
    } finally {
      await db.delete(projectRequest).where(eq(projectRequest.contactEmail, email));
      await db.delete(projectRequestGroup).where(eq(projectRequestGroup.contactEmail, email));
      await db.delete(client).where(eq(client.id, clientId));
      await db.delete(users).where(eq(users.id, userId));
    }
  });
  // Spec 0093 kawałek 2: podkategoria i pola rodziny pozycji.
  describe("position specs (spec 0093 AC-7, AC-12)", () => {
    it("stores investor values with a server side copy of the model, ignoring a model sent by the browser", async () => {
      const result = await submitProjectRequestGroup(
        input(newEmail(), {
          positions: [
            { inspirationProductId: houseId, family: "dom", unitCount: 4, specKind: "dom", specs: { bedrooms: 3 } },
            {
              inspirationProductId: saunaId,
              family: "spa-modulowe",
              // Przeglądarka próbuje podać inną podkategorię i własny model: oba ignorowane.
              subcategory: "jacuzzi",
              unitCount: 5,
              specKind: "sauna",
              specs: { seats: 8 },
              ...({ model: { seats: 99 } } as object),
            },
            { family: "outdoor-kitchen", unitCount: 1, specKind: "kuchnia", specs: { equipment: [] } },
          ],
        }),
      );
      expect(result.ok).toBe(true);
      const rows = await requestsOf(result.groupId!);
      expect(rows[0]).toMatchObject({
        spaSubcategory: null,
        containerSubcategory: null,
        positionSpecs: { v: 1, kind: "dom", investor: { bedrooms: 3 }, model: { floorAreaM2: 60, bedrooms: 2 } },
      });
      expect(rows[1]).toMatchObject({
        spaSubcategory: "sauna",
        positionSpecs: { v: 1, kind: "sauna", investor: { seats: 8 }, model: { seats: 6, antechamber: "yes" } },
      });
      // Własny projekt kuchni: pusta lista znaczy brak preferencji, model null.
      expect(rows[2]).toMatchObject({ positionSpecs: { v: 1, kind: "kuchnia", investor: {}, model: null } });
    });

    it("refuses an own spa project without subcategory and creates nothing", async () => {
      const email = newEmail();
      const result = await submitProjectRequestGroup(
        input(email, { positions: [{ family: "dom", unitCount: 1 }, { family: "spa-modulowe", unitCount: 2 }] }),
      );
      expect(result).toMatchObject({ ok: false, errorCode: "subcategory_required", positionIndex: 2, field: "subcategory" });
      expect(await db.select().from(projectRequest).where(eq(projectRequest.contactEmail, email))).toHaveLength(0);
    });

    it("reports position_model_changed when the values were built for another kind", async () => {
      const result = await submitProjectRequestGroup(
        input(newEmail(), {
          positions: [{ inspirationProductId: saunaId, family: "spa-modulowe", unitCount: 2, specKind: "jacuzzi", specs: { seats: 4 } }],
        }),
      );
      expect(result).toMatchObject({ ok: false, errorCode: "position_model_changed", positionIndex: 1 });
    });

    it("rejects the whole group on a wrong value and names the position and field", async () => {
      const email = newEmail();
      const result = await submitProjectRequestGroup(
        input(email, {
          positions: [
            { inspirationProductId: houseId, family: "dom", unitCount: 4, specKind: "dom" },
            { inspirationProductId: saunaId, family: "spa-modulowe", unitCount: 2, specKind: "sauna", specs: { seats: 300 } },
          ],
        }),
      );
      expect(result).toMatchObject({ ok: false, errorCode: "validation", positionIndex: 2, field: "seats" });
      expect(await db.select().from(projectRequest).where(eq(projectRequest.contactEmail, email))).toHaveLength(0);
    });
  });
});
