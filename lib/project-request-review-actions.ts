"use server";

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db/client";
import { getMatchedProducersForRequest } from "@/lib/db/project-request-matching";
import { projectRequest, projectRequestGroup } from "@/lib/db/schema";
import { withAdminActor } from "@/lib/db/with-admin-actor";
import {
  notifyClientOfGroupApproved,
  notifyClientOfGroupRejected,
  notifyProducersOfNewGroup,
  type GroupPositionForMail,
} from "@/lib/notifications/large-order-group";
import { captureError, trackEvent } from "@/lib/observability";
import { REVIEW_DEADLINE_DAYS, REVIEW_NOTE_MAX_LENGTH, REVIEW_NOTE_MIN_LENGTH } from "@/lib/project-request-statuses";

// Spec 0094 AC-8, AC-9, AC-10: decyzja admina o całej inwestycji (grupie) czekającej na
// zatwierdzenie. Jeden db.batch: blokada doradcza grupy (ta sama, którą trzyma wyzwalacz dodawania
// pozycji, więc równoczesne addPositionToGroup nie zostawi osieroconego pending_review), potem
// UPDATE tylko wierszy, które w tej chwili mają status pending_review. Maile idą tylko wtedy,
// gdy UPDATE zwrócił wiersze, więc drugi klik albo drugi admin nic nie wysyła.

type ReviewGroupError = "not_admin" | "nothing_pending" | "zero_matches" | "note_required" | "generic";

export interface ApproveGroupResult {
  ok: boolean;
  approved?: number;
  error?: ReviewGroupError;
  // zero_matches: numery pozycji bez żadnego dopasowanego producenta.
  positionsWithoutMatch?: number[];
  message?: string;
}

export interface RejectGroupResult {
  ok: boolean;
  closed?: number;
  error?: ReviewGroupError;
  message?: string;
}

const groupIdSchema = z.uuid();
const noteSchema = z.string().trim().min(REVIEW_NOTE_MIN_LENGTH).max(REVIEW_NOTE_MAX_LENGTH);

const NOT_ADMIN = "Musisz być zalogowany jako administrator.";
const NOTHING_PENDING = "Ta inwestycja jest już rozpatrzona (albo nie czeka na zatwierdzenie).";
const GENERIC = "Nie udało się zapisać decyzji. Spróbuj ponownie.";

async function requireAdminId(): Promise<string | null> {
  const session = await auth();
  if (!session || session.user.role !== "admin") return null;
  return session.user.id;
}

const lockGroup = (groupId: string) =>
  db.execute(sql`select pg_advisory_xact_lock(hashtext(${`project_request_group:${groupId}`}))`);

async function readPositionsForMail(requestIds: string[]): Promise<GroupPositionForMail[]> {
  if (requestIds.length === 0) return [];
  const rows = await db
    .select({
      id: projectRequest.id,
      positionIndex: projectRequest.positionIndex,
      name: projectRequest.inspirationName,
      imageUrl: projectRequest.inspirationImageUrl,
      unitCount: projectRequest.unitCount,
      families: projectRequest.families,
    })
    .from(projectRequest)
    .where(inArray(projectRequest.id, requestIds))
    .orderBy(asc(projectRequest.positionIndex));
  return rows.map((row) => ({
    requestId: row.id,
    positionIndex: row.positionIndex ?? 0,
    name: row.name,
    imageUrl: row.imageUrl,
    unitCount: row.unitCount,
    family: row.families[0],
  }));
}

export async function approveGroup(groupId: string): Promise<ApproveGroupResult> {
  if (!groupIdSchema.safeParse(groupId).success) return { ok: false, error: "nothing_pending", message: NOTHING_PENDING };
  const adminId = await requireAdminId();
  if (!adminId) return { ok: false, error: "not_admin", message: NOT_ADMIN };

  try {
    const pending = await db
      .select({ id: projectRequest.id, positionIndex: projectRequest.positionIndex, createdAt: projectRequest.createdAt })
      .from(projectRequest)
      .where(and(eq(projectRequest.groupId, groupId), eq(projectRequest.status, "pending_review")))
      .orderBy(asc(projectRequest.positionIndex));
    if (pending.length === 0) return { ok: false, error: "nothing_pending", message: NOTHING_PENDING };

    // Kontrola chwilowa tuż przed zapisem (AC-8): pozycja bez producenta zostałaby bez ofert.
    const counts = await Promise.all(pending.map(async (row) => (await getMatchedProducersForRequest(row.id)).length));
    const withoutMatch = pending.filter((_, index) => counts[index] === 0).map((row) => row.positionIndex ?? 0);
    if (withoutMatch.length > 0) {
      return {
        ok: false,
        error: "zero_matches",
        positionsWithoutMatch: withoutMatch,
        message: `Pozycje bez dopasowanego producenta: ${withoutMatch.join(", ")}. Dodaj producenta wyjątkiem albo odrzuć inwestycję.`,
      };
    }

    const update = db
      .update(projectRequest)
      .set({
        status: "open",
        approvedAt: sql`now()`,
        deadlineAt: sql`now() + make_interval(days => ${REVIEW_DEADLINE_DAYS})`,
        updatedAt: sql`now()`,
      })
      .where(and(eq(projectRequest.groupId, groupId), eq(projectRequest.status, "pending_review")))
      .returning({ id: projectRequest.id, deadlineAt: projectRequest.deadlineAt, createdAt: projectRequest.createdAt });
    const [, approvedRows] = await withAdminActor(adminId, [lockGroup(groupId), update]);
    if (approvedRows.length === 0) return { ok: false, error: "nothing_pending", message: NOTHING_PENDING };

    const approvedIds = approvedRows.map((row) => row.id);
    const deadlineAt = approvedRows[0].deadlineAt;
    const hoursWaiting = Math.max(0, Math.round((Date.now() - Math.min(...approvedRows.map((row) => row.createdAt.getTime()))) / 3_600_000));
    trackEvent("project_request_group_reviewed", { outcome: "approved", positionCount: approvedIds.length, hoursWaiting }, groupId);

    // Od tego miejsca decyzja jest zapisana: błąd wysyłki nie może jej cofnąć.
    try {
      const [group] = await db.select().from(projectRequestGroup).where(eq(projectRequestGroup.id, groupId));
      const positions = await readPositionsForMail(approvedIds);
      if (group) {
        await notifyProducersOfNewGroup({ groupId, countryCode: group.countryCode, deadlineAt, positions });
        await notifyClientOfGroupApproved({
          groupId,
          email: group.contactEmail,
          name: group.contactName,
          locale: group.contactLocale,
          deadlineAt,
          positions,
        });
      }
    } catch (error) {
      captureError(error, { path: "approveGroup:notify", userId: adminId });
    }
    return { ok: true, approved: approvedIds.length };
  } catch (error) {
    captureError(error, { path: "approveGroup", userId: adminId });
    return { ok: false, error: "generic", message: GENERIC };
  }
}

export async function rejectGroup(groupId: string, note: string): Promise<RejectGroupResult> {
  if (!groupIdSchema.safeParse(groupId).success) return { ok: false, error: "nothing_pending", message: NOTHING_PENDING };
  const adminId = await requireAdminId();
  if (!adminId) return { ok: false, error: "not_admin", message: NOT_ADMIN };
  const parsedNote = noteSchema.safeParse(note);
  if (!parsedNote.success) {
    return {
      ok: false,
      error: "note_required",
      message: `Napisz notatkę dla inwestora (co najmniej ${REVIEW_NOTE_MIN_LENGTH} znaków, najwyżej ${REVIEW_NOTE_MAX_LENGTH}).`,
    };
  }

  try {
    const update = db
      .update(projectRequest)
      .set({
        status: "closed",
        closedAt: sql`now()`,
        closedReason: "staff_closed",
        reviewNote: parsedNote.data,
        updatedAt: sql`now()`,
      })
      .where(and(eq(projectRequest.groupId, groupId), eq(projectRequest.status, "pending_review")))
      .returning({ id: projectRequest.id, createdAt: projectRequest.createdAt });
    const [, closedRows] = await withAdminActor(adminId, [lockGroup(groupId), update]);
    if (closedRows.length === 0) return { ok: false, error: "nothing_pending", message: NOTHING_PENDING };

    const hoursWaiting = Math.max(0, Math.round((Date.now() - Math.min(...closedRows.map((row) => row.createdAt.getTime()))) / 3_600_000));
    trackEvent("project_request_group_reviewed", { outcome: "rejected", positionCount: closedRows.length, hoursWaiting }, groupId);

    try {
      const [group] = await db.select().from(projectRequestGroup).where(eq(projectRequestGroup.id, groupId));
      if (group) {
        await notifyClientOfGroupRejected({
          groupId,
          email: group.contactEmail,
          name: group.contactName,
          locale: group.contactLocale,
          note: parsedNote.data,
          positions: await readPositionsForMail(closedRows.map((row) => row.id)),
        });
      }
    } catch (error) {
      captureError(error, { path: "rejectGroup:notify", userId: adminId });
    }
    return { ok: true, closed: closedRows.length };
  } catch (error) {
    captureError(error, { path: "rejectGroup", userId: adminId });
    return { ok: false, error: "generic", message: GENERIC };
  }
}
