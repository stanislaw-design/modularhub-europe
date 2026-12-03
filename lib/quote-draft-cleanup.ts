import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";

// Spec 0095 AC-14: fizyczne usunięcie szkiców, których zapytanie minęło termin ponad 7 dni temu.
// Wcześniej odczyty je pomijają (openDraftParentSql), więc przedłużenie terminu w tym czasie
// przywraca szkic. Szkice zapytań zamkniętych i rozstrzygniętych usuwają od razu triggery bazy.
// Bez "use server": woła to tylko cykliczne zadanie large-orders-reminders.

export const QUOTE_DRAFT_GRACE_DAYS = 7;

// `onlyIds` zawęża do podanych zapytań (testy na wspólnej bazie dev), jak w przypomnieniach.
export async function purgeExpiredQuoteDrafts(now: Date = new Date(), onlyIds?: string[]): Promise<number> {
  if (onlyIds && onlyIds.length === 0) return 0;
  const cutoff = new Date(now.getTime() - QUOTE_DRAFT_GRACE_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const scope = onlyIds
    ? sql`AND coalesce(d."project_request_id", d."bulk_product_inquiry_id") IN (${sql.join(onlyIds.map((id) => sql`${id}::uuid`), sql`, `)})`
    : sql``;
  const result = await db.execute(sql`
    DELETE FROM "project_quote_draft" d
    WHERE (
      EXISTS (SELECT 1 FROM "project_request" r WHERE r."id" = d."project_request_id" AND r."deadline_at" < ${cutoff}::timestamptz)
      OR EXISTS (SELECT 1 FROM "bulk_product_inquiry" b WHERE b."id" = d."bulk_product_inquiry_id" AND b."deadline_at" < ${cutoff}::timestamptz)
    ) ${scope}
    RETURNING d."id"
  `);
  return result.rows.length;
}
