import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { doesProducerMatchProjectRequest } from "@/lib/db/project-request-matching";
import { bulkProductInquiry, product, producerCapacityProfile, projectQuote, projectRequest } from "@/lib/db/schema";
import { PRODUCER_VISIBLE_STATUSES, PRODUCER_VISIBLE_STATUSES_SQL_LIST } from "@/lib/project-request-statuses";

// Wspólne reguły "czy ten producent może teraz złożyć ofertę na to zapytanie" (spec 0070 AC-12,
// AC-13, spec 0077 AC-9, AC-14). Używane przez wysyłkę oferty (submitProjectQuote) i przez szkic
// wyceny (spec 0095, saveQuoteDraft), żeby producent, który nie może wysłać oferty, nie mógł też
// założyć szkicu. Zwykły moduł serwerowy, nie "use server", bo eksportuje też funkcje synchroniczne.

export const DEADLINE_PASSED_ERROR = "Termin składania ofert na to zapytanie minął.";
export const SELECTION_MADE_ERROR = "Klient wybrał już ofertę na to zapytanie — nie można składać nowych.";
export const NOT_OPEN_ERROR = "To zapytanie nie jest już otwarte na wyceny.";
export const PUBLISHED_LOCK_ERROR =
  "Ta oferta jest już opublikowana klientowi. Nową wersję złożysz, gdy ModularHub cofnie jej publikację.";
export const PLATFORM_SELECTION_DONE_ERROR = "Wybór w tym projekcie został już zakończony — nie można składać nowych ofert.";
export const ALREADY_ACCEPTED_ERROR = "Klient już przyjął wcześniejszą wycenę na to zapytanie — nie można jej zastąpić.";
export const NOT_VERIFIED_ERROR = "Twój profil zdolności produkcyjnej nie jest jeszcze zweryfikowany wolumenowo.";
export const REQUEST_NOT_FOUND_ERROR = "Nie znaleziono zapytania.";
export const PRODUCT_INQUIRY_NOT_FOUND_ERROR = "Nie znaleziono zapytania dla Twojego produktu.";

export type QuoteTarget = { projectRequestId: string } | { bulkProductInquiryId: string };

// Stan zapytania, od którego zależy przyjęcie oferty (spec 0070 AC-12): termin, wybór klienta i
// status. Czytany przed zapisem tylko po to, żeby producent dostał czytelny komunikat; prawdziwą
// granicą jest ten sam warunek w SQL (openForQuotesSql).
export function quoteBlockReason(
  state: { status: string; deadlineAt: Date; selectedQuoteId: string | null },
  now: Date,
): string | null {
  if (!(PRODUCER_VISIBLE_STATUSES as readonly string[]).includes(state.status)) return NOT_OPEN_ERROR;
  if (state.selectedQuoteId) return SELECTION_MADE_ERROR;
  if (state.deadlineAt.getTime() < now.getTime()) return DEADLINE_PASSED_ERROR;
  return null;
}

// Warunek AC-12 w SQL: zapytanie przed terminem, bez wyboru klienta i w statusie, który widzi
// producent. Wstawiany do każdego zapisu, bo samo sprawdzenie w odczycie nie zatrzyma wyścigu.
export function openForQuotesSql(target: QuoteTarget) {
  const [table, id] =
    "projectRequestId" in target
      ? (["project_request", target.projectRequestId] as const)
      : (["bulk_product_inquiry", target.bulkProductInquiryId] as const);
  return sql`EXISTS (
    SELECT 1 FROM ${sql.identifier(table)} r
    WHERE r."id" = ${id} AND r."deadline_at" >= now() AND r."selected_quote_id" IS NULL
      AND r."status" IN ${sql.raw(PRODUCER_VISIBLE_STATUSES_SQL_LIST)}
  )`;
}

// Oferta opublikowana klientowi nie jest zastępowana nową wersją, dopóki administrator nie cofnie
// jej publikacji (spec 0070 AC-14).
export function ownPublishedQuoteSql(target: QuoteTarget, producerId: string) {
  const [column, id] =
    "projectRequestId" in target
      ? (["project_request_id", target.projectRequestId] as const)
      : (["bulk_product_inquiry_id", target.bulkProductInquiryId] as const);
  return sql`EXISTS (
    SELECT 1 FROM "project_quote" pq
    WHERE pq.${sql.identifier(column)} = ${id} AND pq."producer_id" = ${producerId}
      AND pq."status" = 'active' AND pq."published_to_client_at" IS NOT NULL
  )`;
}

export async function isOwnQuotePublished(target: QuoteTarget, producerId: string): Promise<boolean> {
  const result = await db.execute<{ locked: boolean }>(sql`SELECT ${ownPublishedQuoteSql(target, producerId)} AS locked`);
  return result.rows[0]?.locked === true;
}

export type QuoteAccessResult =
  | { ok: true; isPlatformOwned: boolean }
  | { ok: false; code: "no_access" | "closed" | "locked"; error: string };

// Sprawdzenie przed zapisem: sesja producenta jest już ustalona (producerId z serwera). Projekt
// własny ModularHub omija bramkę weryfikacji wolumenowej (spec 0077 AC-9), dopasowanie sprawdza ta
// sama reguła co tablica (spec 0070 AC-10). Niedopasowany producent dostaje ten sam komunikat co
// przy braku zapytania, żeby nie dowiedział się, że ono istnieje.
export async function checkQuoteTargetAccess(producerId: string, target: QuoteTarget): Promise<QuoteAccessResult> {
  let isPlatformOwned = false;
  let state: { status: string; deadlineAt: Date; selectedQuoteId: string | null };
  if ("projectRequestId" in target) {
    const [requestRow] = await db
      .select({
        status: projectRequest.status,
        deadlineAt: projectRequest.deadlineAt,
        selectedQuoteId: projectRequest.selectedQuoteId,
        isPlatformOwned: projectRequest.isPlatformOwned,
      })
      .from(projectRequest)
      .where(eq(projectRequest.id, target.projectRequestId));
    if (!requestRow) return { ok: false, code: "no_access", error: REQUEST_NOT_FOUND_ERROR };
    isPlatformOwned = requestRow.isPlatformOwned;
    if (!isPlatformOwned) {
      const [capacityRow] = await db
        .select({ status: producerCapacityProfile.volumeVerificationStatus })
        .from(producerCapacityProfile)
        .where(eq(producerCapacityProfile.producerId, producerId));
      if (capacityRow?.status !== "approved") return { ok: false, code: "no_access", error: NOT_VERIFIED_ERROR };
    }
    if (!(await doesProducerMatchProjectRequest(producerId, target.projectRequestId))) {
      return { ok: false, code: "no_access", error: REQUEST_NOT_FOUND_ERROR };
    }
    state = requestRow;
  } else {
    const [inquiryRow] = await db
      .select({
        status: bulkProductInquiry.status,
        deadlineAt: bulkProductInquiry.deadlineAt,
        selectedQuoteId: bulkProductInquiry.selectedQuoteId,
      })
      .from(bulkProductInquiry)
      .innerJoin(product, and(eq(product.id, bulkProductInquiry.productId), eq(product.producerId, producerId)))
      .where(eq(bulkProductInquiry.id, target.bulkProductInquiryId));
    if (!inquiryRow) return { ok: false, code: "no_access", error: PRODUCT_INQUIRY_NOT_FOUND_ERROR };
    state = inquiryRow;
  }

  const blockReason = quoteBlockReason(state, new Date());
  if (blockReason) return { ok: false, code: "closed", error: blockReason };
  if (await isOwnQuotePublished(target, producerId)) return { ok: false, code: "locked", error: PUBLISHED_LOCK_ERROR };
  return { ok: true, isPlatformOwned };
}

// Gdy zapis nie przeszedł (wyścig z terminem, wyborem albo zamknięciem między odczytem a zapisem),
// czytamy stan jeszcze raz i podajemy producentowi konkretny powód zamiast ogólnego błędu.
export async function explainRejectedQuote(target: QuoteTarget, producerId: string): Promise<string> {
  if (await isOwnQuotePublished(target, producerId)) return PUBLISHED_LOCK_ERROR;
  if ("projectRequestId" in target) {
    const [accepted] = await db
      .select({ id: projectQuote.id })
      .from(projectQuote)
      .where(and(eq(projectQuote.projectRequestId, target.projectRequestId), eq(projectQuote.status, "accepted")))
      .limit(1);
    if (accepted) {
      const [owner] = await db
        .select({ isPlatformOwned: projectRequest.isPlatformOwned })
        .from(projectRequest)
        .where(eq(projectRequest.id, target.projectRequestId));
      return owner?.isPlatformOwned ? PLATFORM_SELECTION_DONE_ERROR : ALREADY_ACCEPTED_ERROR;
    }
  }

  const [state] =
    "projectRequestId" in target
      ? await db
          .select({ status: projectRequest.status, deadlineAt: projectRequest.deadlineAt, selectedQuoteId: projectRequest.selectedQuoteId })
          .from(projectRequest)
          .where(eq(projectRequest.id, target.projectRequestId))
      : await db
          .select({ status: bulkProductInquiry.status, deadlineAt: bulkProductInquiry.deadlineAt, selectedQuoteId: bulkProductInquiry.selectedQuoteId })
          .from(bulkProductInquiry)
          .where(eq(bulkProductInquiry.id, target.bulkProductInquiryId));
  return (state && quoteBlockReason(state, new Date())) ?? NOT_OPEN_ERROR;
}
