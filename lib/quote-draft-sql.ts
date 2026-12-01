import { sql, type SQL } from "drizzle-orm";
import { PRODUCER_VISIBLE_STATUSES_SQL_LIST } from "@/lib/project-request-statuses";

// Spec 0095 AC-14, AC-18: szkic jest widoczny tylko przy zapytaniu, które przyjmuje oferty. Triggery
// usuwają szkice przy zamknięciu i wyborze, ale upływ terminu nie jest zapisem, więc każdy odczyt
// szkiców dokłada ten warunek. `draft` to alias tabeli project_quote_draft w zapytaniu.
export function openDraftParentSql(draft: SQL = sql.raw(`"project_quote_draft"`)): SQL {
  return sql`(
    EXISTS (
      SELECT 1 FROM "project_request" r
      WHERE r."id" = ${draft}."project_request_id" AND r."deadline_at" >= now() AND r."selected_quote_id" IS NULL
        AND r."status" IN ${sql.raw(PRODUCER_VISIBLE_STATUSES_SQL_LIST)}
    ) OR EXISTS (
      SELECT 1 FROM "bulk_product_inquiry" b
      WHERE b."id" = ${draft}."bulk_product_inquiry_id" AND b."deadline_at" >= now() AND b."selected_quote_id" IS NULL
        AND b."status" IN ${sql.raw(PRODUCER_VISIBLE_STATUSES_SQL_LIST)}
    )
  )`;
}
