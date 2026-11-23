import type { Session } from "next-auth";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const authMock = vi.hoisted(() => vi.fn<() => Promise<Session | null>>());
vi.mock("@/auth", () => ({ auth: authMock, signIn: vi.fn() }));
vi.mock("@/lib/observability", () => ({ trackEvent: vi.fn(), captureError: vi.fn() }));
vi.mock("@/lib/observability/errors", () => ({ captureError: vi.fn() }));

import { inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  producer,
  producerCapacityProfile,
  producerMember,
  projectQuote,
  projectRequest,
  projectRequestProducerOverride,
  projectRequestView,
  users,
} from "@/lib/db/schema";
import { markProjectRequestViewed } from "./panel-seen-actions";
import {
  getBoardWithoutQuoteCount,
  getDashboardModularProjects,
  getDeadlineSoonRequests,
  getUnopenedBoardCount,
  getUnseenQuoteDecisions,
} from "./producer-panel-summary";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function sessionAs(userId: string): Session {
  return {
    user: { id: userId, role: "producer", phone: "+48000000000", name: null, email: null, image: null },
    expires: new Date(Date.now() + HOUR).toISOString(),
  } as Session;
}

// Spec 0089: sekcja ModularProjects, terminy, decyzje i zapis „widziane”. Wszystkie ogłoszenia
// to projekty własne ModularHub z wierszem `include`, więc pasują tylko do producenta z testu
// i nie zmieniają liczników innych testów czytających tę samą bazę.
describe.skipIf(!process.env.DATABASE_URL)("spec 0089 producer dashboard: real DB", () => {
  const ownerId = crypto.randomUUID();
  const memberId = crypto.randomUUID();
  const strangerId = crypto.randomUUID();
  const producerId = crypto.randomUUID();
  const strangerProducerId = crypto.randomUUID();

  // Do wyceny: dwa starsze nieotwarte przez właściciela, trzy nowsze otwarte przez niego.
  const old1 = crypto.randomUUID();
  const old2 = crypto.randomUUID();
  const new3 = crypto.randomUUID();
  const new4 = crypto.randomUUID();
  const new5 = crypto.randomUUID();
  // Wykluczone z AC-1.
  const withOwnQuote = crypto.randomUUID();
  const pastDeadline = crypto.randomUUID();
  const selected = crypto.randomUUID();
  const notIncluded = crypto.randomUUID();
  // Decyzje (AC-7).
  const accepted = crypto.randomUUID();
  const rejected = crypto.randomUUID();
  const variants = crypto.randomUUID();
  const rejectedAfterSeenAccept = crypto.randomUUID();
  const rejectedSeen = crypto.randomUUID();

  const toQuote = [old1, old2, new3, new4, new5];
  const decisionRequests = [accepted, rejected, variants, rejectedAfterSeenAccept, rejectedSeen];
  const allRequests = [...toQuote, withOwnQuote, pastDeadline, selected, notIncluded, ...decisionRequests];
  const allUsers = [ownerId, memberId, strangerId];
  const allProducers = [producerId, strangerProducerId];
  const strangerQuote = crypto.randomUUID();

  const now = Date.now();
  const request = (id: string, createdAgoDays: number, deadlineInMs: number, extra: Partial<typeof projectRequest.$inferInsert> = {}) => ({
    id,
    isPlatformOwned: true,
    title: `Test 0089 ${id.slice(0, 6)}`,
    contactName: "Test 0089",
    contactEmail: `dash-${id}@example.test`,
    countryCode: "PL",
    projectType: "resort" as const,
    families: ["dom" as const],
    unitCount: 12,
    status: "open" as const,
    createdAt: new Date(now - createdAgoDays * DAY),
    deadlineAt: new Date(now + deadlineInMs),
    ...extra,
  });
  const quote = (projectRequestId: string, status: "active" | "accepted" | "rejected", seen = false) => ({
    projectRequestId,
    producerId,
    totalPriceCents: 1000,
    status,
    producerDecisionViewedAt: seen ? new Date() : null,
  });

  beforeAll(async () => {
    await db.insert(users).values([
      { id: ownerId, email: `dash-o-${ownerId}@example.test`, phone: "+48000000081", role: "producer" },
      { id: memberId, email: `dash-m-${memberId}@example.test`, phone: "+48000000082", role: "producer" },
      { id: strangerId, email: `dash-s-${strangerId}@example.test`, phone: "+48000000083", role: "producer" },
    ]);
    await db.insert(producer).values([
      { id: producerId, userId: ownerId, nip: `DASH${producerId.slice(0, 7)}`, name: "Dash A", countryCode: "PL", technology: "szkielet-drewniany" },
      { id: strangerProducerId, userId: strangerId, nip: `DASX${strangerProducerId.slice(0, 7)}`, name: "Dash B", countryCode: "PL", technology: "szkielet-drewniany" },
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
    await db.insert(projectRequest).values([
      request(old1, 10, 10 * DAY),
      request(old2, 9, 10 * DAY),
      request(new3, 3, 10 * DAY),
      request(new4, 2, 5 * DAY),
      // Termin za nieco ponad dobę: „za 1 dzień”, wchodzi do grupy „Termin mija”.
      request(new5, 1, DAY + HOUR),
      request(withOwnQuote, 1, DAY + HOUR),
      request(pastDeadline, 1, -HOUR),
      request(selected, 1, DAY + HOUR),
      request(notIncluded, 1, DAY + HOUR),
      request(accepted, 5, 10 * DAY, { selectedAt: new Date(now - 2 * HOUR) }),
      request(rejected, 5, 10 * DAY, { selectedAt: new Date(now - HOUR) }),
      request(variants, 5, 10 * DAY, { selectedAt: new Date(now - 3 * HOUR) }),
      request(rejectedAfterSeenAccept, 5, 10 * DAY),
      request(rejectedSeen, 5, 10 * DAY),
    ]);
    await db.insert(projectRequestProducerOverride).values(
      allRequests
        .filter((id) => id !== notIncluded)
        .map((id) => ({ projectRequestId: id, producerId, mode: "include" as const, createdByUserId: ownerId })),
    );
    await db.insert(projectQuote).values([
      { id: strangerQuote, projectRequestId: selected, producerId: strangerProducerId, totalPriceCents: 1000 },
      quote(withOwnQuote, "active"),
      quote(accepted, "accepted"),
      quote(rejected, "rejected"),
      quote(variants, "accepted"),
      quote(variants, "rejected"),
      quote(rejectedAfterSeenAccept, "accepted", true),
      quote(rejectedAfterSeenAccept, "rejected"),
      quote(rejectedSeen, "rejected", true),
    ]);
    await db.update(projectRequest).set({ selectedQuoteId: strangerQuote }).where(inArray(projectRequest.id, [selected]));
    await db.insert(projectRequestView).values([new3, new4, new5].map((id) => ({ projectRequestId: id, userId: ownerId })));
  });

  afterEach(() => {
    authMock.mockReset();
  });

  afterAll(async () => {
    await db.update(projectRequest).set({ selectedQuoteId: null }).where(inArray(projectRequest.id, allRequests));
    await db.delete(projectRequestView).where(inArray(projectRequestView.projectRequestId, allRequests));
    await db.delete(projectQuote).where(inArray(projectQuote.projectRequestId, allRequests));
    await db.delete(projectRequestProducerOverride).where(inArray(projectRequestProducerOverride.projectRequestId, allRequests));
    await db.delete(projectRequest).where(inArray(projectRequest.id, allRequests));
    await db.delete(producerCapacityProfile).where(inArray(producerCapacityProfile.producerId, allProducers));
    await db.delete(producerMember).where(inArray(producerMember.producerId, allProducers));
    await db.delete(producer).where(inArray(producer.id, allProducers));
    await db.delete(users).where(inArray(users.id, allUsers));
  });

  it("counts only projects to quote with one shared definition (AC-1, AC-4, AC-12)", async () => {
    expect(await getBoardWithoutQuoteCount(producerId)).toBe(toQuote.length);
    expect(await getUnopenedBoardCount(producerId, ownerId)).toBe(2);
    expect(await getUnopenedBoardCount(producerId, memberId)).toBe(toQuote.length);
  });

  it("puts unopened projects first, newest first, at most three (AC-2)", async () => {
    const forOwner = await getDashboardModularProjects(producerId, ownerId);
    expect(forOwner.map((project) => project.id)).toEqual([old2, old1, new5]);
    expect(forOwner.map((project) => project.unopened)).toEqual([true, true, false]);

    const forMember = await getDashboardModularProjects(producerId, memberId);
    expect(forMember.map((project) => project.id)).toEqual([new5, new4, new3]);
    expect(forMember.every((project) => project.unopened)).toBe(true);
  });

  it("never returns investor contact columns (Key invariants)", async () => {
    const [first] = await getDashboardModularProjects(producerId, ownerId);
    expect(Object.keys(first).sort()).toEqual(
      ["countryName", "deadlineAt", "families", "id", "isPlatformOwned", "title", "unitCount", "unopened"].sort(),
    );
  });

  it("lists projects with a deadline in the next 3 days, nearest first (AC-7 group 2)", async () => {
    const soon = await getDeadlineSoonRequests(producerId);
    expect(soon.map((project) => project.id)).toEqual([new5]);
  });

  it("returns one unseen decision per project, accepted over rejected (AC-7 groups 1 and 3)", async () => {
    const decisions = await getUnseenQuoteDecisions(producerId);
    expect(decisions.map((decision) => [decision.requestId, decision.outcome])).toEqual([
      [rejected, "rejected"],
      [accepted, "accepted"],
      [variants, "accepted"],
    ]);
  });

  it("ignores another producer opening the project (AC-10, AC-13)", async () => {
    authMock.mockResolvedValue(sessionAs(strangerId));
    await markProjectRequestViewed(accepted);
    expect((await getUnseenQuoteDecisions(producerId)).map((decision) => decision.requestId)).toContain(accepted);
  });

  it("marks the decision seen for the whole company when one member opens it (AC-10)", async () => {
    authMock.mockResolvedValue(sessionAs(memberId));
    await markProjectRequestViewed(variants);
    await markProjectRequestViewed(accepted);

    const remaining = await getUnseenQuoteDecisions(producerId);
    expect(remaining.map((decision) => decision.requestId)).toEqual([rejected]);

    const quotes = await db
      .select({ seen: projectQuote.producerDecisionViewedAt })
      .from(projectQuote)
      .where(inArray(projectQuote.projectRequestId, [accepted, variants]));
    expect(quotes.every((row) => row.seen !== null)).toBe(true);
  });
});
