import "server-only";
import { asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { supportTicket, supportTicketAttachment, users } from "@/lib/db/schema";
import type { SupportActorKind, SupportCategory, SupportStatus } from "@/lib/support-ticket-specs";

// Spec 0087 AC-22: odczyty dla ekranu /internal/support (tylko admin, bramka w stronie).

export interface AdminSupportTicketRow {
  id: string;
  reference: string;
  actorKind: SupportActorKind;
  contactEmail: string;
  category: SupportCategory;
  status: SupportStatus;
  pagePath: string | null;
  createdAt: Date;
  attachmentCount: number;
}

export async function countNewSupportTickets(): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(supportTicket)
    .where(eq(supportTicket.status, "new"));
  return row?.count ?? 0;
}

export async function getSupportTicketsForAdmin(statuses: SupportStatus[]): Promise<AdminSupportTicketRow[]> {
  const rows = await db
    .select({
      id: supportTicket.id,
      reference: supportTicket.reference,
      actorKind: supportTicket.actorKind,
      contactEmail: supportTicket.contactEmail,
      category: supportTicket.category,
      status: supportTicket.status,
      pagePath: supportTicket.pagePath,
      createdAt: supportTicket.createdAt,
      attachmentCount: sql<number>`(SELECT count(*)::int FROM "support_ticket_attachment" a WHERE a."ticket_id" = ${supportTicket.id})`,
    })
    .from(supportTicket)
    .where(statuses.length > 0 ? inArray(supportTicket.status, statuses) : undefined)
    .orderBy(desc(supportTicket.createdAt))
    .limit(200);
  return rows as AdminSupportTicketRow[];
}

export interface AdminSupportTicketDetail extends Omit<AdminSupportTicketRow, "attachmentCount"> {
  userId: string | null;
  description: string;
  errorId: string | null;
  userAgent: string | null;
  locale: string;
  adminNote: string | null;
  resolvedAt: Date | null;
  updatedAt: Date;
  author: { id: string; name: string | null; role: string; blocked: boolean } | null;
  // Przy zgłoszeniu gościa: konto o tym samym e mailu, jeśli istnieje (np. zablokowany producent).
  matchingAccount: { id: string; name: string | null; role: string; blocked: boolean } | null;
  attachments: { id: string; fileName: string; mimeType: string; sizeBytes: number; purged: boolean }[];
}

async function accountSummary(where: SQL) {
  const [row] = await db
    .select({ id: users.id, name: users.name, role: users.role, blockedAt: users.blockedAt })
    .from(users)
    .where(where);
  return row ? { id: row.id, name: row.name, role: row.role, blocked: row.blockedAt !== null } : null;
}

export async function getSupportTicketForAdmin(id: string): Promise<AdminSupportTicketDetail | null> {
  const [ticket] = await db.select().from(supportTicket).where(eq(supportTicket.id, id));
  if (!ticket) return null;
  const [attachments, author, matchingAccount] = await Promise.all([
    db
      .select({
        id: supportTicketAttachment.id,
        fileName: supportTicketAttachment.fileName,
        mimeType: supportTicketAttachment.mimeType,
        sizeBytes: supportTicketAttachment.sizeBytes,
        purgedAt: supportTicketAttachment.purgedAt,
      })
      .from(supportTicketAttachment)
      .where(eq(supportTicketAttachment.ticketId, id))
      .orderBy(asc(supportTicketAttachment.createdAt)),
    ticket.userId ? accountSummary(eq(users.id, ticket.userId)) : Promise.resolve(null),
    ticket.actorKind === "guest"
      ? accountSummary(sql`lower(${users.email}) = ${ticket.contactEmail.toLowerCase()}`)
      : Promise.resolve(null),
  ]);
  return {
    id: ticket.id,
    reference: ticket.reference,
    actorKind: ticket.actorKind as SupportActorKind,
    contactEmail: ticket.contactEmail,
    category: ticket.category as SupportCategory,
    status: ticket.status as SupportStatus,
    pagePath: ticket.pagePath,
    createdAt: ticket.createdAt,
    userId: ticket.userId,
    description: ticket.description,
    errorId: ticket.errorId,
    userAgent: ticket.userAgent,
    locale: ticket.locale,
    adminNote: ticket.adminNote,
    resolvedAt: ticket.resolvedAt,
    updatedAt: ticket.updatedAt,
    author,
    matchingAccount,
    attachments: attachments.map((a) => ({
      id: a.id,
      fileName: a.fileName,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      purged: a.purgedAt !== null,
    })),
  };
}
