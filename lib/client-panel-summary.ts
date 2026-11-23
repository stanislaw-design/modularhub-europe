import { and, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { bulkProductInquiry, projectQuote, projectRequest } from "@/lib/db/schema";

// Spec 0088: liczniki panelu inwestora. clientId zawsze z sesji wywołującego, nigdy z przeglądarki.

// Statusy wycen, które klient widzi na /panel/quotes (jak getProjectRequestsWithQuotesForClient).
export const CLIENT_VISIBLE_QUOTE_STATUSES = ["active", "accepted", "rejected"] as const;

// Warunek „wycena należy do zapytania tego klienta”, obie ścieżki (project_request i bulk).
export function quoteBelongsToClientSql(clientId: string) {
  return or(
    inArray(
      projectQuote.projectRequestId,
      db.select({ id: projectRequest.id }).from(projectRequest).where(eq(projectRequest.clientId, clientId)),
    ),
    inArray(
      projectQuote.bulkProductInquiryId,
      db
        .select({ id: bulkProductInquiry.id })
        .from(bulkProductInquiry)
        .where(eq(bulkProductInquiry.clientId, clientId)),
    ),
  );
}

// Spec 0088 AC-24: wyceny opublikowane temu klientowi, których jeszcze nie obejrzał na /panel/quotes.
export async function getUnseenPublishedQuotesCount(clientId: string): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(projectQuote)
    .where(
      and(
        isNotNull(projectQuote.publishedToClientAt),
        isNull(projectQuote.clientViewedAt),
        inArray(projectQuote.status, [...CLIENT_VISIBLE_QUOTE_STATUSES]),
        quoteBelongsToClientSql(clientId),
      ),
    );
  return row?.count ?? 0;
}
