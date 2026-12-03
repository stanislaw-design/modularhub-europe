import { eq, inArray } from "drizzle-orm";
import type { Session } from "next-auth";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

// Spec 0092 kawałek 4 (AC-25, AC-26): akcje panelu inwestora na grupie. Prawdziwa baza dev,
// mocki tylko na granicach (obserwowalność, sesja, maile), jak lib/project-request-group-actions.test.ts.
const trackEventMock = vi.hoisted(() => vi.fn());
const captureErrorMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/observability", () => ({ trackEvent: trackEventMock, captureError: captureErrorMock }));
const authMock = vi.hoisted(() => vi.fn<() => Promise<Session | null>>());
vi.mock("@/auth", () => ({ auth: authMock }));
vi.mock("@/lib/data/projects", () => ({ resolveProductDocumentPhotos: vi.fn(async () => new Map()) }));
vi.mock("@/lib/notifications/large-order-group", () => ({
  notifyClientOfGroupReceived: vi.fn().mockResolvedValue(undefined),
  notifyTeamOfNewGroup: vi.fn().mockResolvedValue(undefined),
  notifyProducersOfNewGroup: vi.fn().mockResolvedValue(undefined),
}));
const teamCancelledGroupMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const teamNewRequestMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@/lib/notifications/large-order-team", () => ({
  notifyTeamOfClientCancelledGroup: teamCancelledGroupMock,
  notifyTeamOfNewLargeOrder: teamNewRequestMock,
}));
const producersClosedMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const producersNewMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@/lib/notifications/large-order-producer", () => ({
  notifyProducersOfClosedRequest: producersClosedMock,
  notifyProducersOfNewLargeOrder: producersNewMock,
}));
const clientReceivedMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@/lib/notifications/large-order-client", () => ({ notifyClientOfRequestReceived: clientReceivedMock }));
// project-quote-actions ciągnie next-auth, który nie ładuje się pod Vitest/jsdom. Zapytania
// właściciela są tu przypisane od razu przy wysyłce (sesja klienta), więc dowiązanie nic nie zmienia.
vi.mock("@/lib/project-quote-actions", () => ({ linkRequestsToClientOnLogin: vi.fn().mockResolvedValue(undefined) }));

import { db } from "@/lib/db/client";
import { client, producer, product, projectRequest, projectRequestGroup, users } from "@/lib/db/schema";
import { verifyUploadToken } from "@/lib/inquiry-attachment-token";
import {
  addPositionToGroup,
  cancelGroup,
  submitProjectRequestGroup,
  type SubmitProjectRequestGroupInput,
} from "./project-request-group-actions";
import { reopenRequest } from "./project-request-actions";

describe.skipIf(!process.env.DATABASE_URL)("lib/project-request-group-actions: investor panel (spec 0092 slice 4)", () => {
  const producerUserId = crypto.randomUUID();
  const producerId = crypto.randomUUID();
  const houseId = crypto.randomUUID();
  const ownerUserId = crypto.randomUUID();
  const ownerClientId = crypto.randomUUID();
  const strangerUserId = crypto.randomUUID();
  const strangerClientId = crypto.randomUUID();
  const ownerEmail = `pgp-owner-${ownerUserId}@example.test`;
  const strangerEmail = `pgp-stranger-${strangerUserId}@example.test`;

  const ownerSession = { user: { id: ownerUserId, email: ownerEmail, role: "client" }, expires: "2099-01-01" } as unknown as Session;
  const strangerSession = { user: { id: strangerUserId, email: strangerEmail, role: "client" }, expires: "2099-01-01" } as unknown as Session;

  beforeAll(async () => {
    process.env.AUTH_SECRET ??= "test-secret-for-upload-tokens";
    await db.insert(users).values([
      { id: producerUserId, email: `pgp-prod-${producerUserId}@example.test`, phone: "+48000000096", role: "producer" },
      { id: ownerUserId, email: ownerEmail, phone: "+48000000097", role: "client" },
      { id: strangerUserId, email: strangerEmail, phone: "+48000000098", role: "client" },
    ]);
    await db.insert(client).values([
      { id: ownerClientId, userId: ownerUserId, b2bVerificationStatus: "approved" },
      { id: strangerClientId, userId: strangerUserId },
    ]);
    await db.insert(producer).values({
      id: producerId,
      userId: producerUserId,
      nip: `PP${producerId.slice(0, 9)}`,
      name: "Group Panel Producer",
      countryCode: "PL",
      technology: "szkielet-drewniany",
    });
    await db.insert(product).values({
      id: houseId,
      producerId,
      family: "dom",
      status: "published",
      name: "Dom Panelowy 60",
      coverImageUrl: "/images/test/dom-60.webp",
    });
  });

  afterAll(async () => {
    await db.delete(projectRequest).where(inArray(projectRequest.contactEmail, [ownerEmail, strangerEmail]));
    await db.delete(projectRequestGroup).where(inArray(projectRequestGroup.contactEmail, [ownerEmail, strangerEmail]));
    await db.delete(product).where(eq(product.id, houseId));
    await db.delete(producer).where(eq(producer.id, producerId));
    await db.delete(client).where(inArray(client.id, [ownerClientId, strangerClientId]));
    await db.delete(users).where(inArray(users.id, [producerUserId, ownerUserId, strangerUserId]));
  });

  afterEach(async () => {
    // Każdy test zaczyna bez aktywnych zapytań właściciela (limit 15 na e mail).
    await db.delete(projectRequest).where(eq(projectRequest.contactEmail, ownerEmail));
    await db.delete(projectRequestGroup).where(eq(projectRequestGroup.contactEmail, ownerEmail));
    vi.clearAllMocks();
    authMock.mockReset().mockResolvedValue(null);
  });

  async function newGroup(positionCount = 3): Promise<{ groupId: string; ids: string[] }> {
    authMock.mockResolvedValue(ownerSession);
    const input: SubmitProjectRequestGroupInput = {
      general: {
        countryCode: "DE",
        locationDetail: "Ostsee",
        projectType: "holiday-park",
        startWindowFrom: "2027-03-01",
        startWindowTo: "2027-04-30",
        intendedUse: "seasonal",
        intendedUseMonths: 6,
        extrasNote: "Wspólne uwagi",
      },
      positions: Array.from({ length: positionCount }, (_, index) => ({
        inspirationProductId: houseId,
        family: "dom" as const,
        unitCount: index + 1,
      })),
      contact: { contactName: "Anna Właścicielka", contactEmail: ownerEmail, contactPhone: "+49 100 000" },
      locale: "de",
    };
    const result = await submitProjectRequestGroup(input);
    expect(result.ok).toBe(true);
    return { groupId: result.groupId!, ids: result.requests!.map((request) => request.id) };
  }

  async function statuses(ids: string[]) {
    const rows = await db
      .select({ id: projectRequest.id, status: projectRequest.status, closedReason: projectRequest.closedReason })
      .from(projectRequest)
      .where(inArray(projectRequest.id, ids));
    return new Map(rows.map((row) => [row.id, row]));
  }

  describe("cancelGroup (AC-25)", () => {
    it("closes every active request of the group, skips the decided ones and sends one team mail", async () => {
      const { groupId, ids } = await newGroup(3);
      await db
        .update(projectRequest)
        .set({ status: "closed", closedAt: new Date(), closedReason: "staff_closed" })
        .where(eq(projectRequest.id, ids[2]));
      await db.update(projectRequest).set({ status: "published" }).where(eq(projectRequest.id, ids[1]));

      authMock.mockResolvedValue(ownerSession);
      const result = await cancelGroup(groupId);

      expect(result).toEqual({ ok: true, closed: 2, skipped: 1 });
      const after = await statuses(ids);
      expect(after.get(ids[0])).toMatchObject({ status: "closed", closedReason: "client_cancelled" });
      expect(after.get(ids[1])).toMatchObject({ status: "closed", closedReason: "client_cancelled" });
      expect(after.get(ids[2])).toMatchObject({ status: "closed", closedReason: "staff_closed" });
      // Ta sama ścieżka co pojedyncze anulowanie: neutralny mail do producentów per zamknięte zapytanie.
      expect(producersClosedMock).toHaveBeenCalledTimes(2);
      expect(teamCancelledGroupMock).toHaveBeenCalledTimes(1);
      expect(teamCancelledGroupMock.mock.calls[0][0]).toMatchObject({
        groupId,
        countryCode: "DE",
        closed: [
          { id: ids[0], positionIndex: 1, wasPublished: false },
          { id: ids[1], positionIndex: 2, wasPublished: true },
        ],
      });
      expect(trackEventMock).toHaveBeenCalledWith("request_cancelled_by_client", expect.objectContaining({ grouped: true }), ids[0]);
    });

    it("answers not_found to a stranger and to a guest, and closes nothing", async () => {
      const { groupId, ids } = await newGroup(2);

      authMock.mockResolvedValue(strangerSession);
      expect(await cancelGroup(groupId)).toEqual({ ok: false, errorCode: "not_found" });
      authMock.mockResolvedValue(null);
      expect(await cancelGroup(groupId)).toEqual({ ok: false, errorCode: "not_found" });
      expect(await cancelGroup("not-a-uuid")).toEqual({ ok: false, errorCode: "not_found" });

      const after = await statuses(ids);
      expect([...after.values()].every((row) => row.status === "open")).toBe(true);
      expect(teamCancelledGroupMock).not.toHaveBeenCalled();
    });

    it("skips an accepted position and sends no team mail when nothing was closed", async () => {
      const { groupId, ids } = await newGroup(1);
      await db.update(projectRequest).set({ status: "accepted" }).where(eq(projectRequest.id, ids[0]));

      authMock.mockResolvedValue(ownerSession);
      expect(await cancelGroup(groupId)).toEqual({ ok: true, closed: 0, skipped: 1 });
      expect((await statuses(ids)).get(ids[0])?.status).toBe("accepted");
      expect(teamCancelledGroupMock).not.toHaveBeenCalled();
    });
  });

  describe("addPositionToGroup (AC-26)", () => {
    it("adds a request to the group with a copy of its data, the owner and an own 14 day deadline", async () => {
      const { groupId, ids } = await newGroup(2);
      const [first] = await db.select().from(projectRequest).where(eq(projectRequest.id, ids[0]));
      // Wiersz grupy sprzed spec 0093 (z metrażem i standardem) dalej się czyta, ale nowa pozycja
      // ich nie dziedziczy (spec 0093 AC-15).
      await db
        .update(projectRequestGroup)
        .set({ floorAreaM2Min: 40, floorAreaM2Max: 70, completionStandard: "deweloperski" })
        .where(eq(projectRequestGroup.id, groupId));

      authMock.mockResolvedValue(ownerSession);
      const result = await addPositionToGroup({
        groupId,
        position: { inspirationProductId: houseId, family: "dom", unitCount: 7, completionStandard: "pod-klucz", note: "Nowa pozycja" },
      });

      expect(result).toMatchObject({ ok: true, positionIndex: 3 });
      expect(verifyUploadToken(result.uploadToken, "request", result.requestId!)).toBe(true);
      const [row] = await db.select().from(projectRequest).where(eq(projectRequest.id, result.requestId!));
      expect(row).toMatchObject({
        groupId,
        clientId: ownerClientId,
        contactEmail: ownerEmail,
        contactLocale: "de",
        countryCode: "DE",
        locationDetail: "Ostsee",
        projectType: "holiday-park",
        families: ["dom"],
        unitCount: 7,
        floorAreaM2Min: null,
        floorAreaM2Max: null,
        completionStandard: "pod-klucz",
        startWindowFrom: "2027-03-01",
        startWindowTo: "2027-04-30",
        intendedUse: "seasonal",
        intendedUseMonths: 6,
        extrasNote: "Wspólne uwagi",
        positionNote: "Nowa pozycja",
        inspirationProductId: houseId,
        inspirationName: "Dom Panelowy 60",
        inspirationImageUrl: "/images/test/dom-60.webp",
      });
      expect(row.deadlineAt.getTime()).toBeGreaterThan(first.deadlineAt.getTime());
      expect(row.deadlineAt.getTime() - Date.now()).toBeGreaterThan(13 * 24 * 60 * 60 * 1000);
      // Maile pojedynczego zapytania, nie zbiorcze.
      expect(teamNewRequestMock).toHaveBeenCalledWith(expect.objectContaining({ kind: "request", id: result.requestId }));
      expect(producersNewMock).toHaveBeenCalledWith({ kind: "request", id: result.requestId });
      expect(clientReceivedMock).toHaveBeenCalledWith(expect.objectContaining({ id: result.requestId, locale: "de", email: ownerEmail }));
    });

    it("copies the group scope and site into the new request, and NULL when the group has none (spec 0093 AC-17)", async () => {
      const { groupId } = await newGroup(1);
      const scope = { offerIncludes: ["transport"], access: "crane-ok", utilities: ["electricity", "water"] };
      await db.update(projectRequestGroup).set({ siteScope: scope }).where(eq(projectRequestGroup.id, groupId));

      authMock.mockResolvedValue(ownerSession);
      const withScope = await addPositionToGroup({ groupId, position: { inspirationProductId: houseId, family: "dom", unitCount: 1 } });
      const [row] = await db.select().from(projectRequest).where(eq(projectRequest.id, withScope.requestId!));
      expect(row.siteScope).toEqual(scope);

      await db.update(projectRequestGroup).set({ siteScope: null }).where(eq(projectRequestGroup.id, groupId));
      const without = await addPositionToGroup({ groupId, position: { inspirationProductId: houseId, family: "dom", unitCount: 1 } });
      const [bare] = await db.select().from(projectRequest).where(eq(projectRequest.id, without.requestId!));
      expect(bare.siteScope).toBeNull();
    });

    // Spec 0093 AC-15: te same podkategorie i pola rodziny co przy wysyłce kreatora.
    it("stores the subcategory and investor values of an own container project, and refuses one without subcategory", async () => {
      const { groupId } = await newGroup(1);
      authMock.mockResolvedValue(ownerSession);

      expect(await addPositionToGroup({ groupId, position: { family: "kontenery-modulowe", unitCount: 2 } })).toMatchObject({
        ok: false,
        errorCode: "subcategory_required",
      });

      const result = await addPositionToGroup({
        groupId,
        position: {
          family: "kontenery-modulowe",
          subcategory: "gastronomiczne",
          unitCount: 2,
          floorAreaM2Min: 15,
          specKind: "kontener-gastronomiczny",
          specs: { kitchenScope: "light", connections: ["water", "gas"] },
        },
      });
      expect(result.ok).toBe(true);
      const [row] = await db.select().from(projectRequest).where(eq(projectRequest.id, result.requestId!));
      expect(row).toMatchObject({
        containerSubcategory: "gastronomiczne",
        spaSubcategory: null,
        floorAreaM2Min: 15,
        positionSpecs: { v: 1, kind: "kontener-gastronomiczny", investor: { kitchenScope: "light", connections: ["water", "gas"] }, model: null },
      });
    });

    it("answers not_found to a stranger and a guest, and validation for a bad position", async () => {
      const { groupId } = await newGroup(1);
      const position = { family: "dom" as const, unitCount: 1 };

      authMock.mockResolvedValue(strangerSession);
      expect(await addPositionToGroup({ groupId, position })).toEqual({ ok: false, errorCode: "not_found" });
      authMock.mockResolvedValue(null);
      expect(await addPositionToGroup({ groupId, position })).toEqual({ ok: false, errorCode: "not_found" });
      authMock.mockResolvedValue(ownerSession);
      expect(await addPositionToGroup({ groupId, position: { family: "dom", unitCount: 0 } })).toMatchObject({
        ok: false,
        errorCode: "validation",
      });
      expect(await db.select().from(projectRequest).where(eq(projectRequest.groupId, groupId))).toHaveLength(1);
    });

    it("lets only one of two concurrent additions take the tenth position", async () => {
      const { groupId } = await newGroup(9);
      authMock.mockResolvedValue(ownerSession);
      const position = { family: "dom" as const, unitCount: 1 };

      const results = await Promise.all([addPositionToGroup({ groupId, position }), addPositionToGroup({ groupId, position })]);

      expect(results.filter((result) => result.ok)).toEqual([expect.objectContaining({ positionIndex: 10 })]);
      expect(results.filter((result) => !result.ok)).toEqual([expect.objectContaining({ errorCode: "group_full" })]);
      expect(await db.select().from(projectRequest).where(eq(projectRequest.groupId, groupId))).toHaveLength(10);
    });

    it("refuses a position over the 15 active requests limit with the remaining count", async () => {
      const { groupId } = await newGroup(5);
      // Dziesięć kolejnych aktywnych zapytań tego samego adresu poza grupą: razem 15.
      await newGroup(10);

      authMock.mockResolvedValue(ownerSession);
      const result = await addPositionToGroup({ groupId, position: { family: "dom", unitCount: 1 } });

      expect(result).toMatchObject({ ok: false, errorCode: "email_limit", remaining: 0 });
      expect(await db.select().from(projectRequest).where(eq(projectRequest.groupId, groupId))).toHaveLength(5);
    });
  });

  // Spec 0094 AC-3, AC-12, AC-13: grupa czekająca na zatwierdzenie (klient bez zatwierdzonego B2B).
  describe("pending review group (spec 0094)", () => {
    async function setB2b(status: "approved" | "not_submitted") {
      await db.update(client).set({ b2bVerificationStatus: status }).where(eq(client.id, ownerClientId));
    }

    afterEach(async () => {
      await setB2b("approved");
    });

    it("gives a new position the state of a group that still has pending requests, without mail to producers (AC-12)", async () => {
      await setB2b("not_submitted");
      const { groupId, ids } = await newGroup(2);
      expect([...(await statuses(ids)).values()].every((row) => row.status === "pending_review")).toBe(true);

      authMock.mockResolvedValue(ownerSession);
      const result = await addPositionToGroup({ groupId, position: { family: "dom", unitCount: 1 } });
      expect(result.ok).toBe(true);
      const [row] = await db.select().from(projectRequest).where(eq(projectRequest.id, result.requestId!));
      expect(row).toMatchObject({ status: "pending_review", heldForReview: true });
      expect(producersNewMock).not.toHaveBeenCalled();
      expect(clientReceivedMock).not.toHaveBeenCalled();
    });

    it("keeps a new position open when the group has no pending requests left (AC-12)", async () => {
      const { groupId } = await newGroup(1);
      authMock.mockResolvedValue(ownerSession);
      const result = await addPositionToGroup({ groupId, position: { family: "dom", unitCount: 1 } });
      const [row] = await db.select().from(projectRequest).where(eq(projectRequest.id, result.requestId!));
      expect(row).toMatchObject({ status: "open", heldForReview: false });
      expect(producersNewMock).toHaveBeenCalled();
    });

    it("lets the investor cancel a pending group, but not reopen it (AC-3, AC-13)", async () => {
      await setB2b("not_submitted");
      const { groupId, ids } = await newGroup(2);

      authMock.mockResolvedValue(ownerSession);
      expect(await cancelGroup(groupId)).toMatchObject({ ok: true });
      const after = await statuses(ids);
      expect([...after.values()].every((row) => row.status === "closed" && row.closedReason === "client_cancelled")).toBe(true);

      expect(await reopenRequest(ids[0], "request")).toEqual({ ok: false, errorCode: "not_reopenable" });
      expect((await statuses([ids[0]])).get(ids[0])?.status).toBe("closed");
    });

    it("still lets an approved investor cancel and reopen a normal request (AC-13)", async () => {
      const { ids } = await newGroup(1);
      authMock.mockResolvedValue(ownerSession);
      expect(await cancelGroup((await db.select().from(projectRequest).where(eq(projectRequest.id, ids[0])))[0].groupId!)).toMatchObject({ ok: true });
      expect(await reopenRequest(ids[0], "request")).toEqual({ ok: true });
      expect((await statuses([ids[0]])).get(ids[0])?.status).toBe("open");
    });
  });
});
