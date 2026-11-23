"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db/client";
import { supportTicket, supportTicketAttachment } from "@/lib/db/schema";
import { withAdminActor } from "@/lib/db/with-admin-actor";
import { captureError } from "@/lib/observability";
import { buildSignedDownloadUrl } from "@/lib/storage/private-r2-client";
import { isSupportStatus, SCREENSHOT_URL_TTL_SECONDS } from "@/lib/support-ticket-specs";

// Spec 0087 AC-22: zmiany zgłoszeń przez admina. Każdy zapis idzie przez withAdminActor (audyt,
// spec 0064). Tylko admin zmienia status; `resolved_at` ustawiane przy przejściu na `resolved`,
// czyszczone przy powrocie.

const ADMIN_NOTE_MAX = 4000;
const uuidSchema = z.uuid();

async function requireAdmin(): Promise<string | null> {
  const session = await auth();
  return session?.user.role === "admin" ? session.user.id : null;
}

export interface UpdateSupportTicketInput {
  id: string;
  status?: string;
  adminNote?: string;
}

export type UpdateSupportTicketResult = { ok: true } | { ok: false; errorCode: "unauthorized" | "not_found" | "invalid" | "generic" };

export async function updateSupportTicket(input: UpdateSupportTicketInput): Promise<UpdateSupportTicketResult> {
  const adminId = await requireAdmin();
  if (!adminId) return { ok: false, errorCode: "unauthorized" };
  if (!uuidSchema.safeParse(input?.id).success) return { ok: false, errorCode: "not_found" };
  if (input.status !== undefined && !isSupportStatus(input.status)) return { ok: false, errorCode: "invalid" };
  if (input.adminNote !== undefined && (typeof input.adminNote !== "string" || input.adminNote.length > ADMIN_NOTE_MAX)) {
    return { ok: false, errorCode: "invalid" };
  }

  try {
    const set: Record<string, unknown> = { updatedAt: sql`now()` };
    if (input.status !== undefined) {
      set.status = input.status;
      set.resolvedAt = input.status === "resolved" ? sql`COALESCE(${supportTicket.resolvedAt}, now())` : null;
    }
    if (input.adminNote !== undefined) set.adminNote = input.adminNote.trim() === "" ? null : input.adminNote.trim();

    const [result] = await withAdminActor(adminId, [
      db.update(supportTicket).set(set).where(eq(supportTicket.id, input.id)).returning({ id: supportTicket.id }),
    ]);
    if (result.length === 0) return { ok: false, errorCode: "not_found" };
    revalidatePath("/[locale]/internal/support", "layout");
    return { ok: true };
  } catch (error) {
    captureError(error, { path: "updateSupportTicket" });
    return { ok: false, errorCode: "generic" };
  }
}

export type GetSupportAttachmentUrlResult =
  | { ok: true; url: string }
  | { ok: false; errorCode: "unauthorized" | "not_found" | "purged" | "generic" };

// Krótko ważny podpisany link, generowany na nowo przy każdym kliknięciu, nigdy zapisywany.
export async function getSupportAttachmentUrl(attachmentId: string): Promise<GetSupportAttachmentUrlResult> {
  const adminId = await requireAdmin();
  if (!adminId) return { ok: false, errorCode: "unauthorized" };
  if (!uuidSchema.safeParse(attachmentId).success) return { ok: false, errorCode: "not_found" };
  try {
    const [row] = await db
      .select({
        r2Key: supportTicketAttachment.r2Key,
        fileName: supportTicketAttachment.fileName,
        mimeType: supportTicketAttachment.mimeType,
        purgedAt: supportTicketAttachment.purgedAt,
      })
      .from(supportTicketAttachment)
      .where(eq(supportTicketAttachment.id, attachmentId));
    if (!row) return { ok: false, errorCode: "not_found" };
    if (row.purgedAt) return { ok: false, errorCode: "purged" };
    const url = await buildSignedDownloadUrl(row.r2Key, SCREENSHOT_URL_TTL_SECONDS, row.fileName, row.mimeType);
    return { ok: true, url };
  } catch (error) {
    captureError(error, { path: "getSupportAttachmentUrl" });
    return { ok: false, errorCode: "generic" };
  }
}
