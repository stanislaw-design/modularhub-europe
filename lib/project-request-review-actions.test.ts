import { eq, inArray } from "drizzle-orm";
import type { Session } from "next-auth";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

// Spec 0094 AC-8, AC-9, AC-10: prawdziwa baza dev, mocki tylko na granicach. Dopasowanie
// producentów jest mockiem, żeby wynik nie zależał od danych producentów w bazie dev.
const trackEventMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/observability", () => ({ trackEvent: trackEventMock, captureError: vi.fn() }));
const authMock = vi.hoisted(() => vi.fn<() => Promise<Session | null>>());
vi.mock("@/auth", () => ({ auth: authMock }));
const matchedMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db/project-request-matching", () => ({ getMatchedProducersForRequest: matchedMock }));
const mails = vi.hoisted(() => ({
  notifyProducersOfNewGroup: vi.fn(),
  notifyClientOfGroupApproved: vi.fn(),
  notifyClientOfGroupRejected: vi.fn(),
}));
vi.mock("@/lib/notifications/large-order-group", () => mails);

import { db } from "@/lib/db/client";
import { auditLog, projectRequest, projectRequestGroup, users } from "@/lib/db/schema";
import { approveGroup, rejectGroup } from "./project-request-review-actions";

const DAY_MS = 86_400_000;

describe.skipIf(!process.env.DATABASE_URL)("lib/project-request-review-actions: real DB, mocked mails", () => {
  const adminId = crypto.randomUUID();
  const emails: string[] = [];

  beforeAll(async () => {
    await db.insert(users).values({ id: adminId, email: `review-admin-${adminId}@example.test`, phone: "+48000000095", role: "admin" });
  });

  afterAll(async () => {
    if (emails.length > 0) {
      await db.delete(projectRequest).where(inArray(projectRequest.contactEmail, emails));
      await db.delete(projectRequestGroup).where(inArray(projectRequestGroup.contactEmail, emails));
    }
    await db.delete(auditLog).where(eq(auditLog.actorUserId, adminId));
    await db.delete(users).where(eq(users.id, adminId));
  });

  afterEach(() => {
    trackEventMock.mockClear();
    for (const mock of Object.values(mails)) mock.mockReset();
  });

  function asAdmin() {
    authMock.mockResolvedValue({ user: { id: adminId, role: "admin" } } as unknown as Session);
    matchedMock.mockResolvedValue([{ producerId: crypto.randomUUID(), name: "Producent" }]);
  }

  async function pendingGroup(positions = 2) {
    const email = `review-${crypto.randomUUID()}@example.test`;
    emails.push(email);
    const groupId = crypto.randomUUID();
    await db.insert(projectRequestGroup).values({ id: groupId, contactName: "Jan", contactEmail: email, countryCode: "NL", projectType: "holiday-park" });
    const ids: string[] = [];
    for (let index = 0; index < positions; index += 1) {
      const [row] = await db
        .insert(projectRequest)
        .values({
          groupId,
          status: "pending_review",
          heldForReview: true,
          contactName: "Jan",
          contactEmail: email,
          countryCode: "NL",
          projectType: "holiday-park",
          families: ["dom"],
          unitCount: 5,
          // Tymczasowy termin sprzed zatwierdzenia, celowo już miniony.
          deadlineAt: new Date(Date.now() - DAY_MS),
        })
        .returning({ id: projectRequest.id });
      ids.push(row.id);
    }
    return { groupId, ids };
  }

  const rowsOf = (groupId: string) =>
    db.select().from(projectRequest).where(eq(projectRequest.groupId, groupId)).orderBy(projectRequest.positionIndex);

  it("refuses a non admin", async () => {
    const { groupId } = await pendingGroup(1);
    authMock.mockResolvedValue(null);
    expect(await approveGroup(groupId)).toMatchObject({ ok: false, error: "not_admin" });
    expect(await rejectGroup(groupId, "Za mało danych o inwestycji")).toMatchObject({ ok: false, error: "not_admin" });
    expect((await rowsOf(groupId))[0].status).toBe("pending_review");
  });

  it("opens every pending position with a deadline 14 days after approval", async () => {
    const { groupId } = await pendingGroup(2);
    asAdmin();

    expect(await approveGroup(groupId)).toEqual({ ok: true, approved: 2 });
    for (const row of await rowsOf(groupId)) {
      expect(row.status).toBe("open");
      expect(row.approvedAt).not.toBeNull();
      expect(row.deadlineAt.getTime() - row.approvedAt!.getTime()).toBe(14 * DAY_MS);
    }
    expect(mails.notifyProducersOfNewGroup).toHaveBeenCalledTimes(1);
    expect(mails.notifyProducersOfNewGroup.mock.calls[0][0].positions).toHaveLength(2);
    expect(mails.notifyClientOfGroupApproved).toHaveBeenCalledTimes(1);
    expect(trackEventMock).toHaveBeenCalledWith(
      "project_request_group_reviewed",
      { outcome: "approved", positionCount: 2, hoursWaiting: 0 },
      groupId,
    );
  });

  it("sends mails once when approved twice at the same time", async () => {
    const { groupId } = await pendingGroup(2);
    asAdmin();

    const results = await Promise.all([approveGroup(groupId), approveGroup(groupId)]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.find((result) => !result.ok)).toMatchObject({ error: "nothing_pending" });
    expect(mails.notifyProducersOfNewGroup).toHaveBeenCalledTimes(1);
  });

  it("blocks approval while any pending position has no matched producer", async () => {
    const { groupId, ids } = await pendingGroup(2);
    asAdmin();
    matchedMock.mockImplementation(async (id: string) => (id === ids[1] ? [] : [{ producerId: "p", name: "P" }]));

    expect(await approveGroup(groupId)).toMatchObject({ ok: false, error: "zero_matches", positionsWithoutMatch: [2] });
    expect((await rowsOf(groupId)).map((row) => row.status)).toEqual(["pending_review", "pending_review"]);
    expect(mails.notifyProducersOfNewGroup).not.toHaveBeenCalled();
  });

  it("leaves a position cancelled by the investor closed", async () => {
    const { groupId, ids } = await pendingGroup(2);
    asAdmin();
    await db
      .update(projectRequest)
      .set({ status: "closed", closedAt: new Date(), closedReason: "client_cancelled" })
      .where(eq(projectRequest.id, ids[0]));

    expect(await approveGroup(groupId)).toEqual({ ok: true, approved: 1 });
    expect((await rowsOf(groupId)).map((row) => row.status)).toEqual(["closed", "open"]);
  });

  it("requires a note of at least 10 characters to reject", async () => {
    const { groupId } = await pendingGroup(1);
    asAdmin();

    expect(await rejectGroup(groupId, "   krótko   ")).toMatchObject({ ok: false, error: "note_required" });
    expect((await rowsOf(groupId))[0].status).toBe("pending_review");
    expect(mails.notifyClientOfGroupRejected).not.toHaveBeenCalled();
  });

  it("closes the whole group with the note and mails only the investor", async () => {
    const { groupId } = await pendingGroup(2);
    asAdmin();

    expect(await rejectGroup(groupId, "Za mało danych o inwestycji")).toEqual({ ok: true, closed: 2 });
    for (const row of await rowsOf(groupId)) {
      expect(row).toMatchObject({ status: "closed", closedReason: "staff_closed", reviewNote: "Za mało danych o inwestycji", approvedAt: null });
    }
    expect(mails.notifyClientOfGroupRejected).toHaveBeenCalledTimes(1);
    expect(mails.notifyProducersOfNewGroup).not.toHaveBeenCalled();
    expect(JSON.stringify(trackEventMock.mock.calls)).not.toContain("Za mało danych");
    expect(await approveGroup(groupId)).toMatchObject({ ok: false, error: "nothing_pending" });
    expect(await rejectGroup(groupId, "Druga próba odrzucenia")).toMatchObject({ ok: false, error: "nothing_pending" });
  });
});
