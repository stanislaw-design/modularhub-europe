import type { Session } from "next-auth";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const authMock = vi.hoisted(() => vi.fn<() => Promise<Session | null>>());
const trackEventMock = vi.hoisted(() => vi.fn());
vi.mock("@/auth", () => ({ auth: authMock, signIn: vi.fn() }));
vi.mock("@/lib/observability", () => ({ trackEvent: trackEventMock, captureError: vi.fn() }));
vi.mock("@/lib/observability/errors", () => ({ captureError: vi.fn() }));
// refresh() działa tylko wewnątrz prawdziwej akcji serwerowej; tu sprawdzamy, kiedy jest wołane.
const refreshMock = vi.hoisted(() => vi.fn());
vi.mock("next/cache", async (importOriginal) => ({ ...(await importOriginal<object>()), refresh: refreshMock }));

import { and, eq, inArray } from "drizzle-orm";
import { getUnseenPublishedQuotesCount } from "@/lib/client-panel-summary";
import { db } from "@/lib/db/client";
import {
  client,
  producer,
  producerCapacityProfile,
  producerMember,
  projectQuote,
  projectRequest,
  projectRequestProducerOverride,
  projectRequestView,
  users,
} from "@/lib/db/schema";
import { markProjectQuotesViewedByClient, markProjectRequestViewed, trackSupportPhoneClicked } from "./panel-seen-actions";
import { getUnopenedBoardCount, getUnopenedRequestIds } from "./producer-panel-summary";

function sessionAs(userId: string, role: "admin" | "producer" | "client"): Session {
  return {
    user: { id: userId, role, phone: "+48000000000", name: null, email: null, image: null },
    expires: new Date(Date.now() + 3600_000).toISOString(),
  } as Session;
}

// Spec 0088 AC-14, AC-15, AC-24, AC-25 i Key invariants.
describe.skipIf(!process.env.DATABASE_URL)("lib/panel-seen-actions: real DB, mocked auth", () => {
  const ownerId = crypto.randomUUID();
  const memberId = crypto.randomUUID();
  const strangerId = crypto.randomUUID();
  const clientUserId = crypto.randomUUID();
  const otherClientUserId = crypto.randomUUID();
  const producerId = crypto.randomUUID();
  const strangerProducerId = crypto.randomUUID();
  const clientId = crypto.randomUUID();
  const otherClientId = crypto.randomUUID();
  const requestA = crypto.randomUUID();
  const requestB = crypto.randomUUID();
  const requestHidden = crypto.randomUUID();
  const otherRequest = crypto.randomUUID();
  const publishedQuote = crypto.randomUUID();
  const draftQuote = crypto.randomUUID();
  const otherQuote = crypto.randomUUID();
  const allUsers = [ownerId, memberId, strangerId, clientUserId, otherClientUserId];
  const allProducers = [producerId, strangerProducerId];
  const allRequests = [requestA, requestB, requestHidden, otherRequest];

  // Projekty własne ModularHub: pasują tylko do producenta z wierszem `include`, więc te
  // ogłoszenia nie zmieniają liczników innych testów, które w tym czasie czytają tę samą bazę.
  const request = (id: string, owner: string, families: ("dom" | "spa-modulowe")[]) => ({
    id,
    clientId: owner,
    isPlatformOwned: true,
    title: `Test 0088 ${id.slice(0, 6)}`,
    contactName: "Test 0088",
    contactEmail: `seen-${id}@example.test`,
    countryCode: "PL",
    projectType: "resort" as const,
    families,
    unitCount: 10,
    status: "open" as const,
  });

  beforeAll(async () => {
    await db.insert(users).values([
      { id: ownerId, email: `seen-o-${ownerId}@example.test`, phone: "+48000000091", role: "producer" },
      { id: memberId, email: `seen-m-${memberId}@example.test`, phone: "+48000000092", role: "producer" },
      { id: strangerId, email: `seen-s-${strangerId}@example.test`, phone: "+48000000093", role: "producer" },
      { id: clientUserId, email: `seen-c-${clientUserId}@example.test`, phone: "+48000000094", role: "client" },
      { id: otherClientUserId, email: `seen-c2-${otherClientUserId}@example.test`, phone: "+48000000095", role: "client" },
    ]);
    await db.insert(producer).values([
      { id: producerId, userId: ownerId, nip: `SEEN${producerId.slice(0, 7)}`, name: "Seen A", countryCode: "PL", technology: "szkielet-drewniany" },
      { id: strangerProducerId, userId: strangerId, nip: `SEEX${strangerProducerId.slice(0, 7)}`, name: "Seen B", countryCode: "PL", technology: "szkielet-drewniany" },
    ]);
    await db.insert(producerMember).values([
      { producerId, userId: ownerId },
      { producerId, userId: memberId },
      { producerId: strangerProducerId, userId: strangerId },
    ]);
    await db.insert(producerCapacityProfile).values([
      { producerId, volumeVerificationStatus: "approved" },
      { producerId: strangerProducerId, volumeVerificationStatus: "approved" },
    ]);
    await db.insert(client).values([
      { id: clientId, userId: clientUserId },
      { id: otherClientId, userId: otherClientUserId },
    ]);
    await db.insert(projectRequest).values([
      request(requestA, clientId, ["dom"]),
      request(requestB, clientId, ["dom"]),
      request(requestHidden, clientId, ["spa-modulowe"]),
      request(otherRequest, otherClientId, ["spa-modulowe"]),
    ]);
    await db.insert(projectRequestProducerOverride).values([
      { projectRequestId: requestA, producerId, mode: "include", createdByUserId: ownerId },
      { projectRequestId: requestB, producerId, mode: "include", createdByUserId: ownerId },
    ]);
    await db.insert(projectQuote).values([
      { id: publishedQuote, projectRequestId: requestHidden, producerId: strangerProducerId, totalPriceCents: 1000, publishedToClientAt: new Date() },
      { id: draftQuote, projectRequestId: requestB, producerId: strangerProducerId, totalPriceCents: 1000 },
      { id: otherQuote, projectRequestId: otherRequest, producerId: strangerProducerId, totalPriceCents: 1000, publishedToClientAt: new Date() },
    ]);
  });

  afterEach(() => {
    authMock.mockReset();
    trackEventMock.mockReset();
  });

  afterAll(async () => {
    await db.delete(projectRequestView).where(inArray(projectRequestView.projectRequestId, allRequests));
    await db.delete(projectQuote).where(inArray(projectQuote.projectRequestId, allRequests));
    await db.delete(projectRequestProducerOverride).where(inArray(projectRequestProducerOverride.projectRequestId, allRequests));
    await db.delete(projectRequest).where(inArray(projectRequest.id, allRequests));
    await db.delete(client).where(inArray(client.id, [clientId, otherClientId]));
    await db.delete(producerCapacityProfile).where(inArray(producerCapacityProfile.producerId, allProducers));
    await db.delete(producerMember).where(inArray(producerMember.producerId, allProducers));
    await db.delete(producer).where(inArray(producer.id, allProducers));
    await db.delete(users).where(inArray(users.id, allUsers));
  });

  async function viewRows(requestId: string, userId: string) {
    return db
      .select()
      .from(projectRequestView)
      .where(and(eq(projectRequestView.projectRequestId, requestId), eq(projectRequestView.userId, userId)));
  }

  it("counts unopened requests per person and drops one after opening (AC-14, AC-15)", async () => {
    const ownerBefore = await getUnopenedBoardCount(producerId, ownerId);
    const memberBefore = await getUnopenedBoardCount(producerId, memberId);
    expect(await getUnopenedRequestIds(ownerId, [requestA, requestB])).toEqual(new Set([requestA, requestB]));

    authMock.mockResolvedValue(sessionAs(ownerId, "producer"));
    refreshMock.mockClear();
    await markProjectRequestViewed(requestA);

    expect(await viewRows(requestA, ownerId)).toHaveLength(1);
    // Licznik w menu (układ panelu) dostaje nowe dane tylko przez odświeżenie routera.
    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(await getUnopenedBoardCount(producerId, ownerId)).toBe(ownerBefore - 1);
    expect(await getUnopenedBoardCount(producerId, memberId)).toBe(memberBefore);
    expect(await getUnopenedRequestIds(ownerId, [requestA, requestB])).toEqual(new Set([requestB]));
  });

  it("writes the view row at most once and keeps viewed_at (Key invariants)", async () => {
    authMock.mockResolvedValue(sessionAs(ownerId, "producer"));
    const [first] = await viewRows(requestA, ownerId);
    refreshMock.mockClear();
    await markProjectRequestViewed(requestA);
    const rows = await viewRows(requestA, ownerId);
    // Ponowne otwarcie nic nie zmienia, więc nie odświeża.
    expect(refreshMock).not.toHaveBeenCalled();

    expect(rows).toHaveLength(1);
    expect(rows[0].viewedAt.getTime()).toBe(first.viewedAt.getTime());
  });

  it("ignores a request the producer cannot see, an invalid id and other roles", async () => {
    authMock.mockResolvedValue(sessionAs(strangerId, "producer"));
    await markProjectRequestViewed(requestA);
    expect(await viewRows(requestA, strangerId)).toHaveLength(0);

    await markProjectRequestViewed("not-a-uuid");

    authMock.mockResolvedValue(sessionAs(clientUserId, "client"));
    await markProjectRequestViewed(requestB);
    expect(await viewRows(requestB, clientUserId)).toHaveLength(0);
  });

  it("counts only the client's own published, unseen quotes and marks them seen (AC-24, AC-25)", async () => {
    expect(await getUnseenPublishedQuotesCount(clientId)).toBe(1);

    authMock.mockResolvedValue(sessionAs(clientUserId, "client"));
    await markProjectQuotesViewedByClient();

    const quotes = await db
      .select({ id: projectQuote.id, seen: projectQuote.clientViewedAt })
      .from(projectQuote)
      .where(inArray(projectQuote.id, [publishedQuote, draftQuote, otherQuote]));
    const seen = Object.fromEntries(quotes.map((quote) => [quote.id, quote.seen]));
    expect(seen[publishedQuote]).not.toBeNull();
    // Nieopublikowana wycena i wycena innego klienta zostają nietknięte.
    expect(seen[draftQuote]).toBeNull();
    expect(seen[otherQuote]).toBeNull();
    expect(await getUnseenPublishedQuotesCount(clientId)).toBe(0);
    expect(await getUnseenPublishedQuotesCount(otherClientId)).toBe(1);
  });

  it("does not move client_viewed_at once set", async () => {
    const [before] = await db.select({ seen: projectQuote.clientViewedAt }).from(projectQuote).where(eq(projectQuote.id, publishedQuote));
    authMock.mockResolvedValue(sessionAs(clientUserId, "client"));
    await markProjectQuotesViewedByClient();
    const [after] = await db.select({ seen: projectQuote.clientViewedAt }).from(projectQuote).where(eq(projectQuote.id, publishedQuote));

    expect(after.seen?.getTime()).toBe(before.seen?.getTime());
  });

  it("does nothing for a producer session on the client action", async () => {
    authMock.mockResolvedValue(sessionAs(otherClientUserId, "producer"));
    await markProjectQuotesViewedByClient();

    expect(await getUnseenPublishedQuotesCount(otherClientId)).toBe(1);
  });

  it("tracks the phone click only for a known panel and a signed in user (AC-5)", async () => {
    authMock.mockResolvedValue(sessionAs(ownerId, "producer"));
    await trackSupportPhoneClicked("producer");
    await trackSupportPhoneClicked("hacker");
    authMock.mockResolvedValue(null);
    await trackSupportPhoneClicked("client");

    expect(trackEventMock).toHaveBeenCalledTimes(1);
    expect(trackEventMock).toHaveBeenCalledWith("support_phone_clicked", { panel: "producer" }, ownerId);
  });
});
