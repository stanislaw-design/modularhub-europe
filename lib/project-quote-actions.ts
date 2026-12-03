"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { and, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/lib/db/client";
import { getPgErrorCode, getPgErrorMessage } from "@/lib/db/pg-error";
import { withAdminActor } from "@/lib/db/with-admin-actor";
import { getClientIdForUser, getProducerIdForUser } from "@/lib/db/queries";
import {
  bulkProductInquiry,
  client,
  document,
  producer,
  producerCapacityProfile,
  producerDeliveryCountry,
  projectQuote,
  projectRequest,
} from "@/lib/db/schema";
import {
  completionStandardsSupportedSchema,
  leadTimeTiersSchema,
  pastProjectReferencesSchema,
} from "@/lib/producer-capacity-profile-specs";
import { connectPendingSelectionsForClient, connectSelection } from "@/lib/large-order-connection";
import { notifyTeamOfPendingSelection } from "@/lib/notifications/large-order-connection";
import { notifyTeamOfNewQuote } from "@/lib/notifications/large-order-team";
import { captureError, trackEvent } from "@/lib/observability";
import {
  DELIVERY_WINDOW_ORDER_MESSAGE,
  isDeliveryWindowOrdered,
  projectQuoteFieldsShape,
  toStoredLogistics,
} from "@/lib/project-quote-specs";
import { validateDocumentPdf } from "@/lib/storage/document-pdf-validation";
import { sanitizeAttachmentFilename } from "@/lib/inquiry-attachment-specs";
import { PRODUCER_VISIBLE_STATUSES_SQL_LIST } from "@/lib/project-request-statuses";
import {
  checkQuoteTargetAccess,
  explainRejectedQuote,
  openForQuotesSql,
  ownPublishedQuoteSql,
  type QuoteTarget,
} from "@/lib/project-quote-access";
import { quoteVariantKey } from "@/lib/quote-draft";
import {
  createIntent,
  discardIntentObject,
  loadIntent,
  rejectIntent,
  supersedeSameUpload,
  UPLOAD_URL_TTL_SECONDS,
  type UploadIntentRow,
} from "@/lib/storage/direct-upload";
import {
  buildSignedDownloadUrl,
  buildSignedUploadUrl,
  copyPrivateObject,
  headPrivateObject,
  PrivateObjectTooLargeError,
  readPrivateObjectBytes,
} from "@/lib/storage/private-r2-client";

interface ActionResult {
  ok: boolean;
  error?: string;
}

// quoteId w wyniku (spec 0063 AC-1): pozwala QuoteForm wywołać
// uploadQuotePdf (components/producent/upload-quote-pdf.ts) zaraz po udanym złożeniu, bez osobnego odczytu.
interface SubmitProjectQuoteResult extends ActionResult {
  quoteId?: string;
}

const GENERIC_ERROR = "Nie udało się zapisać wyceny. Spróbuj ponownie.";
const RACE_ERROR = "Ta wycena nie jest już aktywna — mogła zostać właśnie zastąpiona lub jej stan się zmienił. Odśwież stronę.";

// getPgErrorCode (nie samo error.code) odpakowuje kod spod DrizzleQueryError.cause
// -- patrz lib/db/pg-error.ts; ta sama /debug naprawa co isBulkRequestEmailLimitError.
function isUniqueViolation(error: unknown): boolean {
  return getPgErrorCode(error) === "23505";
}

// ---------------------------------------------------------------------------
// Wycena producenta (AC-3, AC-5, AC-11): współdzielona dla obu ścieżek.
// ---------------------------------------------------------------------------

const submitProjectQuoteSchema = z
  .object({
    projectRequestId: z.uuid().optional(),
    bulkProductInquiryId: z.uuid().optional(),
    // Spec 0077 AC-11: nazwa wariantu, wymagana tylko przy projekcie własnym (sprawdza akcja).
    variantLabel: z.string().optional(),
    // Spec 0095 AC-12: wysyłka z kreatora, klucz szkicu do usunięcia razem z powstałą ofertą.
    fromDraft: z.boolean().optional(),
    draftVariantKey: z.string().max(60).optional(),
    // Spec 0095 AC-27: poprzednia wersja, której PDF przechodzi do nowej (jako kopia obiektu).
    keepPdfFromQuoteId: z.uuid().optional(),
    ...projectQuoteFieldsShape,
  })
  .refine((data) => Boolean(data.projectRequestId) !== Boolean(data.bulkProductInquiryId), {
    message: "Podaj dokładnie jedno z projectRequestId/bulkProductInquiryId.",
    path: ["projectRequestId"],
  })
  .refine(isDeliveryWindowOrdered, { message: DELIVERY_WINDOW_ORDER_MESSAGE, path: ["deliveryWindowTo"] });

export type SubmitProjectQuoteInput = z.input<typeof submitProjectQuoteSchema>;

function toPriceCents(value: number): number {
  return Math.round(value * 100);
}

const VARIANT_REQUIRED_ERROR = "Podaj nazwę wariantu (1 do 60 znaków).";
const VARIANT_NOT_ALLOWED_ERROR = "To zapytanie klienta nie przyjmuje wariantów oferty.";
const VARIANT_LIMIT_ERROR = "Masz już pięć aktywnych wariantów w tym projekcie. Wycofaj jeden, żeby dodać kolejny.";
const DRAFT_KEY_MISMATCH_ERROR = "Szkic nie pasuje do tej oferty. Odśwież stronę.";
const KEPT_PDF_UNAVAILABLE_ERROR = "Plik z poprzedniej wersji jest niedostępny. Wybierz plik jeszcze raz albo go usuń.";

// Producent odpowiada wyceną na project_request (musi mieć
// volumeVerificationStatus = 'approved', pasować do zapytania regułą
// dopasowania spec 0070 AC-10 i zapytanie musi być wciąż open/quoted/published,
// AC-13 spec 0062) lub na bulk_product_inquiry dla własnego produktu (AC-3, AC-5 spec
// 0037, niezmienione). Rewizja tego samego producenta na to samo zapytanie
// zastępuje poprzednią aktywną wycenę atomowo (ten sam wzorzec co submitOffer,
// spec 0033), nie sprawdzeniem przed zapisem. Reguły dostępu: lib/project-quote-access.ts.
//
// Spec 0095 AC-12: `fromDraft` (wysyłka z kreatora) usuwa szkic o kluczu `draftVariantKey` w tym
// samym batchu, ale tylko gdy oferta faktycznie powstała (INSERT odrzucony warunkiem wstawia
// 0 wierszy i nie przerywa batcha, stąd warunek EXISTS na nowym id). Ten sam warunek ma wiersz
// `document` z PDF przeniesionym z poprzedniej wersji (`keepPdfFromQuoteId`, AC-27).
export async function submitProjectQuote(input: SubmitProjectQuoteInput): Promise<SubmitProjectQuoteResult> {
  const parsed = submitProjectQuoteSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Sprawdź dane formularza." };
  }
  const data = parsed.data;

  const session = await auth();
  if (!session || session.user.role !== "producer") {
    return { ok: false, error: "Musisz być zalogowany jako producent." };
  }
  const producerId = await getProducerIdForUser(session.user.id);
  if (!producerId) {
    return { ok: false, error: "Nie znaleziono konta producenta." };
  }

  const target: QuoteTarget = data.projectRequestId
    ? { projectRequestId: data.projectRequestId }
    : { bulkProductInquiryId: data.bulkProductInquiryId! };
  // AC-13: realna granica bezpieczeństwa żyje tutaj, w samej akcji serwerowej, nie tylko w
  // bramce ekranu /producer/panel/board, bo ta akcja jest wołalna niezależnie od UI.
  const access = await checkQuoteTargetAccess(producerId, target);
  if (!access.ok) return { ok: false, error: access.error };
  const isPlatformOwned = access.isPlatformOwned;

  // Spec 0077 AC-11: etykieta wariantu wymagana wtedy i tylko wtedy, gdy projekt jest własny.
  const variantLabel = data.variantLabel?.trim() ?? "";
  if (isPlatformOwned) {
    if (variantLabel.length < 1 || variantLabel.length > 60) return { ok: false, error: VARIANT_REQUIRED_ERROR };
  } else if (variantLabel.length > 0) {
    return { ok: false, error: VARIANT_NOT_ALLOWED_ERROR };
  }
  const storedVariantLabel = isPlatformOwned ? variantLabel : null;

  // Spec 0095 AC-9: szkic poprawki ma klucz równy nazwie wariantu, szkic nowego wariantu klucz ''.
  const draftVariantKey = data.draftVariantKey ?? quoteVariantKey(storedVariantLabel);
  if (data.fromDraft && draftVariantKey !== "" && draftVariantKey !== quoteVariantKey(storedVariantLabel)) {
    return { ok: false, error: DRAFT_KEY_MISMATCH_ERROR };
  }

  const newQuoteId = crypto.randomUUID();
  const totalPriceCents = toPriceCents(data.totalPriceEur);
  const unitPriceCents = data.unitPriceEur !== undefined ? toPriceCents(data.unitPriceEur) : null;
  const logisticsJson = JSON.stringify(toStoredLogistics(data.logistics ?? {}));
  const openForQuotes = openForQuotesSql(target);
  const ownPublishedQuote = ownPublishedQuoteSql(target, producerId);

  // AC-27: kopia pliku powstaje przed batchem (nigdy wspólny klucz R2 dla dwóch wierszy `document`).
  let keptPdf: CopiedQuotePdf | null = null;
  if (data.keepPdfFromQuoteId) {
    try {
      const copy = await copyPdfOfPreviousVersion(data.keepPdfFromQuoteId, producerId, target);
      if (!copy) return { ok: false, error: KEPT_PDF_UNAVAILABLE_ERROR };
      keptPdf = copy;
    } catch (error) {
      captureError(error, { path: "submitProjectQuote:copyPdf", userId: session.user.id });
      return { ok: false, error: GENERIC_ERROR };
    }
  }
  let isRevision = false;

  try {
    // Oba kroki niosą warunek openForQuotes: batch jest atomowy, ale jego kroki
    // nie zależą od siebie, więc bez tego samego warunku w kroku zastąpienia
    // przegrany wyścig z wyborem klienta zastąpiłby wybraną ofertę bez wstawienia nowej.
    // Spec 0077 AC-45: blokada doradcza na projekcie, ta sama co w finishPlatformSelection,
    // więc zakończenie wyboru i składanie oferty wykluczają się wzajemnie (dla zapytań
    // klientów blokada jest niegroźna, tylko serializuje oferty jednego zapytania).
    const lockStep = db.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${(data.projectRequestId ?? data.bulkProductInquiryId)!}))`);
    const draftLink = data.projectRequestId
      ? sql`"project_request_id" = ${data.projectRequestId}`
      : sql`"bulk_product_inquiry_id" = ${data.bulkProductInquiryId!}`;
    const keptPdfSteps = keptPdf
      ? [
          db.execute(sql`
            INSERT INTO "document" ("id", "r2_key", "filename", "mime_type", "size_bytes", "purpose", "owner_user_id", "project_quote_id", "created_at")
            SELECT ${randomUUID()}, ${keptPdf.r2Key}, ${keptPdf.filename}, 'application/pdf', ${keptPdf.sizeBytes}, 'project_quote_pdf', ${session.user.id}, ${newQuoteId}, now()
            WHERE EXISTS (SELECT 1 FROM "project_quote" WHERE "id" = ${newQuoteId})
          `),
        ]
      : [];
    const batchResults = await db.batch([
      lockStep,
      data.projectRequestId
        ? db.execute(sql`
            UPDATE "project_quote" SET "status" = 'superseded'
            WHERE "project_request_id" = ${data.projectRequestId} AND "producer_id" = ${producerId} AND "status" = 'active'
              AND coalesce(lower(btrim("variant_label")), '') = coalesce(lower(btrim(${storedVariantLabel}::text)), '')
              AND ${openForQuotes} AND NOT ${ownPublishedQuote}
          `)
        : db.execute(sql`
            UPDATE "project_quote" SET "status" = 'superseded'
            WHERE "bulk_product_inquiry_id" = ${data.bulkProductInquiryId} AND "producer_id" = ${producerId} AND "status" = 'active'
              AND ${openForQuotes} AND NOT ${ownPublishedQuote}
          `),
      data.projectRequestId
        ? db.execute(sql`
            INSERT INTO "project_quote" ("id", "project_request_id", "producer_id", "variant_label", "currency", "unit_price_cents", "total_price_cents", "proposed_lead_time_weeks", "notes", "price_tax_mode", "vat_rate_percent", "scope_included", "scope_excluded", "logistics", "payment_plan", "valid_until", "warranty_note", "delivery_window_from", "delivery_window_to", "published_to_client_at", "status", "submitted_at", "created_at")
            SELECT ${newQuoteId}, ${data.projectRequestId}, ${producerId}, ${storedVariantLabel}, 'EUR', ${unitPriceCents}, ${totalPriceCents}, ${data.proposedLeadTimeWeeks ?? null}, ${data.notes ?? null}, ${data.priceTaxMode}, ${data.vatRatePercent ?? null}, ${data.scopeIncluded}, ${data.scopeExcluded ?? null}, ${logisticsJson}::jsonb, ${data.paymentPlan ?? null}, ${data.validUntil}::date, ${data.warrantyNote ?? null}, ${data.deliveryWindowFrom ?? null}::date, ${data.deliveryWindowTo ?? null}::date, NULL, 'active', now(), now()
            WHERE NOT EXISTS (SELECT 1 FROM "project_quote" WHERE "project_request_id" = ${data.projectRequestId} AND "status" = 'accepted')
              AND ${openForQuotes} AND NOT ${ownPublishedQuote}
          `)
        : db.execute(sql`
            INSERT INTO "project_quote" ("id", "bulk_product_inquiry_id", "producer_id", "currency", "unit_price_cents", "total_price_cents", "proposed_lead_time_weeks", "notes", "price_tax_mode", "vat_rate_percent", "scope_included", "scope_excluded", "logistics", "payment_plan", "valid_until", "warranty_note", "delivery_window_from", "delivery_window_to", "published_to_client_at", "status", "submitted_at", "created_at")
            SELECT ${newQuoteId}, ${data.bulkProductInquiryId}, ${producerId}, 'EUR', ${unitPriceCents}, ${totalPriceCents}, ${data.proposedLeadTimeWeeks ?? null}, ${data.notes ?? null}, ${data.priceTaxMode}, ${data.vatRatePercent ?? null}, ${data.scopeIncluded}, ${data.scopeExcluded ?? null}, ${logisticsJson}::jsonb, ${data.paymentPlan ?? null}, ${data.validUntil}::date, ${data.warrantyNote ?? null}, ${data.deliveryWindowFrom ?? null}::date, ${data.deliveryWindowTo ?? null}::date, NULL, 'active', now(), now()
            WHERE NOT EXISTS (SELECT 1 FROM "project_quote" WHERE "bulk_product_inquiry_id" = ${data.bulkProductInquiryId} AND "producer_id" = ${producerId} AND "status" = 'accepted')
              AND ${openForQuotes} AND NOT ${ownPublishedQuote}
          `),
      // Spec 0095 AC-12: szkic znika tylko razem z powstałą ofertą.
      db.execute(sql`
        DELETE FROM "project_quote_draft"
        WHERE ${data.fromDraft === true} AND "producer_id" = ${producerId} AND ${draftLink} AND "variant_key" = ${draftVariantKey}
          AND EXISTS (SELECT 1 FROM "project_quote" WHERE "id" = ${newQuoteId})
      `),
      ...keptPdfSteps,
    ]);

    const supersedeResult = batchResults[1] as { rowCount: number | null };
    isRevision = (supersedeResult.rowCount ?? 0) > 0;
    const insertResult = batchResults[2] as { rowCount: number | null };
    if ((insertResult.rowCount ?? 0) === 0) {
      if (keptPdf) await discardIntentObject({ r2Key: keptPdf.r2Key });
      return { ok: false, error: await explainRejectedQuote(target, producerId) };
    }

    await markTargetQuoted(target);
  } catch (error) {
    // Plik mógł już zostać przypięty (błąd po batchu), wtedy kopia zostaje.
    if (keptPdf) await discardUnattachedPdf(keptPdf.r2Key);
    if (isVariantLimitError(error)) {
      return { ok: false, error: VARIANT_LIMIT_ERROR };
    }
    captureError(error, { path: "submitProjectQuote", userId: session.user.id });
    return { ok: false, error: isUniqueViolation(error) ? "Ktoś właśnie zapisał wycenę na to zapytanie. Odśwież i spróbuj ponownie." : GENERIC_ERROR };
  }

  trackEvent(
    "project_quote_submitted",
    { quoteId: newQuoteId, source: quoteSource(target), isRevision, fromDraft: data.fromDraft === true, kind: "form" },
    session.user.id,
  );
  await alertTeamOfNewQuote(target, producerId, totalPriceCents, storedVariantLabel);
  return { ok: true, quoteId: newQuoteId };
}

function quoteSource(target: QuoteTarget): "project_request" | "bulk_product_inquiry" {
  return "projectRequestId" in target ? "project_request" : "bulk_product_inquiry";
}

function isVariantLimitError(error: unknown): boolean {
  return getPgErrorCode(error) === "P0001" && Boolean(getPgErrorMessage(error)?.includes("platform_quote_variant_limit_exceeded"));
}

// Pierwsza oferta przenosi zapytanie z "open" na "quoted"; inne statusy zostają.
async function markTargetQuoted(target: QuoteTarget): Promise<void> {
  if ("projectRequestId" in target) {
    await db
      .update(projectRequest)
      .set({ status: "quoted" })
      .where(and(eq(projectRequest.id, target.projectRequestId), eq(projectRequest.status, "open")));
    return;
  }
  await db
    .update(bulkProductInquiry)
    .set({ status: "quoted" })
    .where(and(eq(bulkProductInquiry.id, target.bulkProductInquiryId), eq(bulkProductInquiry.status, "open")));
}

interface CopiedQuotePdf {
  r2Key: string;
  filename: string;
  sizeBytes: number;
}

// Spec 0095 AC-27: kopia PDF poprzedniej wersji pod nowym kluczem. Oferta musi należeć do tego
// producenta i tego zapytania; null, gdy nie należy albo nie ma aktywnego pliku.
async function copyPdfOfPreviousVersion(quoteId: string, producerId: string, target: QuoteTarget): Promise<CopiedQuotePdf | null> {
  const linkCondition =
    "projectRequestId" in target
      ? eq(projectQuote.projectRequestId, target.projectRequestId)
      : eq(projectQuote.bulkProductInquiryId, target.bulkProductInquiryId);
  const [row] = await db
    .select({ r2Key: document.r2Key, filename: document.filename, sizeBytes: document.sizeBytes })
    .from(projectQuote)
    .innerJoin(
      document,
      and(eq(document.projectQuoteId, projectQuote.id), eq(document.purpose, "project_quote_pdf"), isNull(document.deletedAt)),
    )
    .where(and(eq(projectQuote.id, quoteId), eq(projectQuote.producerId, producerId), linkCondition));
  if (!row) return null;
  const r2Key = `quote-pdfs/${randomUUID()}.pdf`;
  await copyPrivateObject(row.r2Key, r2Key, null, "application/pdf");
  return { r2Key, filename: row.filename, sizeBytes: Number(row.sizeBytes) };
}

async function discardUnattachedPdf(r2Key: string): Promise<void> {
  try {
    const [attached] = await db.select({ id: document.id }).from(document).where(eq(document.r2Key, r2Key)).limit(1);
    if (!attached) await discardIntentObject({ r2Key });
  } catch (error) {
    // Bez odpowiedzi z bazy nie wiemy, czy plik jest przypięty, więc zostaje.
    captureError(error, { path: "discardUnattachedPdf" });
  }
}

// Spec 0070 AC-24: zespół dostaje mail o nowej ofercie (klient jej jeszcze nie widzi).
// Best effort: błąd odczytu albo wysyłki trafia do Sentry i nie cofa zapisanej oferty.
async function alertTeamOfNewQuote(
  target: QuoteTarget,
  producerId: string,
  totalPriceCents: number | null,
  variantLabel: string | null,
): Promise<void> {
  try {
    const [producerRow] = await db.select({ name: producer.name }).from(producer).where(eq(producer.id, producerId));
    if ("projectRequestId" in target) {
      const [row] = await db
        .select({ countryCode: projectRequest.countryCode, unitCount: projectRequest.unitCount })
        .from(projectRequest)
        .where(eq(projectRequest.id, target.projectRequestId));
      if (!row) return;
      await notifyTeamOfNewQuote({
        kind: "request",
        id: target.projectRequestId,
        countryCode: row.countryCode,
        unitCount: row.unitCount,
        producerName: producerRow?.name ?? "",
        totalPriceCents,
        variantLabel,
      });
      return;
    }
    const [row] = await db
      .select({ countryCode: bulkProductInquiry.deliveryCountryCode, unitCount: bulkProductInquiry.unitCount })
      .from(bulkProductInquiry)
      .where(eq(bulkProductInquiry.id, target.bulkProductInquiryId));
    if (!row) return;
    await notifyTeamOfNewQuote({
      kind: "product",
      id: target.bulkProductInquiryId,
      countryCode: row.countryCode,
      unitCount: row.unitCount,
      producerName: producerRow?.name ?? "",
      totalPriceCents,
    });
  } catch (error) {
    captureError(error, { path: "submitProjectQuote:alertTeamOfNewQuote" });
  }
}

// Spec 0070 AC-16: klient wybiera jedną opublikowaną, aktywną ofertę na własne zapytanie i może
// zmienić wybór aż do połączenia stron. Wybór to jeden zapis jednego wiersza zapytania (bez
// indeksu unikalnego na ofertach), z warunkami w samym SQL: zapytanie jest własne, jeszcze
// nie połączone (żadna jego oferta nie ma contact_revealed_at) i wciąż aktywne, a oferta
// jest aktywna i opublikowana. Wybór nie ujawnia kontaktu: robi to dopiero connectSelection,
// które wymaga zatwierdzonego B2B (AC-17), więc ta akcja nie sprawdza B2B.
export type SelectProjectQuoteErrorCode = "not_found" | "already_connected" | "closed" | "stale" | "generic";

export interface SelectProjectQuoteResult extends ActionResult {
  // Kod dla interfejsu, który tłumaczy komunikat na język strony; error zostaje polskim zapasem.
  errorCode?: SelectProjectQuoteErrorCode;
  // connected: strony połączone od razu; pending_b2b: wybór zapisany, czeka na zatwierdzenie B2B.
  outcome?: "connected" | "pending_b2b";
}

const ALREADY_CONNECTED_ERROR = "Strony są już połączone. Skontaktuj się z ModularHub, jeśli chcesz coś zmienić.";
const REQUEST_CLOSED_ERROR = "To zapytanie jest już zamknięte.";

export async function selectProjectQuote(quoteId: string): Promise<SelectProjectQuoteResult> {
  if (!z.uuid().safeParse(quoteId).success) return { ok: false, error: QUOTE_NOT_FOUND_ERROR, errorCode: "not_found" };

  const session = await auth();
  if (!session || session.user.role !== "client") {
    return { ok: false, error: "Musisz być zalogowany jako klient." };
  }
  const clientId = await getClientIdForUser(session.user.id);
  if (!clientId) {
    return { ok: false, error: "Nie znaleziono konta klienta." };
  }

  const [quoteRow] = await db
    .select({
      projectRequestId: projectQuote.projectRequestId,
      bulkProductInquiryId: projectQuote.bulkProductInquiryId,
      publishedToClientAt: projectQuote.publishedToClientAt,
    })
    .from(projectQuote)
    .where(eq(projectQuote.id, quoteId));
  // Spec 0070 AC-13: klient nie zna oferty, której administrator mu nie opublikował.
  if (!quoteRow || !quoteRow.publishedToClientAt) return { ok: false, error: QUOTE_NOT_FOUND_ERROR, errorCode: "not_found" };

  const kind = quoteRow.projectRequestId ? "request" : "product";
  const parentId = (quoteRow.projectRequestId ?? quoteRow.bulkProductInquiryId) as string;
  const parent = kind === "request" ? projectRequest : bulkProductInquiry;
  const [before] = await db
    .select({ clientId: parent.clientId, selectedQuoteId: parent.selectedQuoteId })
    .from(parent)
    .where(eq(parent.id, parentId));
  // Ten sam komunikat dla cudzego i nieistniejącego zapytania, bez ujawniania istnienia.
  if (!before || before.clientId !== clientId) return { ok: false, error: QUOTE_NOT_FOUND_ERROR, errorCode: "not_found" };

  const parentTable = sql.identifier(kind === "request" ? "project_request" : "bulk_product_inquiry");
  const quoteLink = sql.identifier(kind === "request" ? "project_request_id" : "bulk_product_inquiry_id");
  try {
    const selected = await db.execute(sql`
      UPDATE ${parentTable} r SET "selected_quote_id" = q."id", "selected_at" = now(), "updated_at" = now()
      FROM "project_quote" q
      WHERE q."id" = ${quoteId} AND q.${quoteLink} = r."id"
        AND q."status" = 'active' AND q."published_to_client_at" IS NOT NULL
        AND r."client_id" = ${clientId} AND r."status" IN ${sql.raw(PRODUCER_VISIBLE_STATUSES_SQL_LIST)}
        AND NOT EXISTS (
          SELECT 1 FROM "project_quote" c WHERE c.${quoteLink} = r."id" AND c."contact_revealed_at" IS NOT NULL
        )
    `);
    if ((selected.rowCount ?? 0) === 0) return { ok: false, ...(await explainRejectedSelection(kind, parentId, quoteId)) };
  } catch (error) {
    captureError(error, { path: "selectProjectQuote", userId: session.user.id });
    return { ok: false, error: "Nie udało się zapisać wyboru. Odśwież i spróbuj ponownie.", errorCode: "generic" };
  }

  trackEvent("project_quote_selected", { quoteId, kind }, session.user.id);

  // Najpierw zapis faktu (wybór), potem połączenie: przy równoczesnym zatwierdzeniu B2B drugie
  // zdarzenie zawsze widzi oba fakty, więc wybór nie zostanie oczekujący na zawsze (AC-17).
  try {
    const outcome = await connectSelection(kind, parentId);
    if (outcome === "pending_b2b") {
      // Zespół dostaje mail tylko przy pierwszym wyborze, nie przy każdej zmianie zdania klienta.
      if (before.selectedQuoteId === null) await notifyTeamOfPendingSelection({ kind, id: parentId });
      return { ok: true, outcome: "pending_b2b" };
    }
    // already_connected nie powinno wystąpić zaraz po zapisie, który wymaga braku połączenia.
    return { ok: true, outcome: outcome === "connected" ? "connected" : undefined };
  } catch (error) {
    // Wybór jest zapisany. Połączenie dokończy cykliczne zadanie czyszczące albo administrator.
    captureError(error, { path: "selectProjectQuote:connectSelection", userId: session.user.id });
    return { ok: true };
  }
}

// Gdy UPDATE nie zmienił wiersza (wyścig albo oferta, która przestała być wybieralna),
// czytamy stan jeszcze raz i podajemy klientowi konkretny powód.
async function explainRejectedSelection(
  kind: "request" | "product",
  parentId: string,
  quoteId: string,
): Promise<{ error: string; errorCode: SelectProjectQuoteErrorCode }> {
  const parent = kind === "request" ? projectRequest : bulkProductInquiry;
  const link = kind === "request" ? projectQuote.projectRequestId : projectQuote.bulkProductInquiryId;
  const [connected] = await db
    .select({ id: projectQuote.id })
    .from(projectQuote)
    .where(and(eq(link, parentId), isNotNull(projectQuote.contactRevealedAt)))
    .limit(1);
  if (connected) return { error: ALREADY_CONNECTED_ERROR, errorCode: "already_connected" };
  const [row] = await db.select({ status: parent.status }).from(parent).where(eq(parent.id, parentId));
  if (!row || (row.status !== "open" && row.status !== "quoted" && row.status !== "published")) {
    return { error: REQUEST_CLOSED_ERROR, errorCode: "closed" };
  }
  const [quote] = await db
    .select({ status: projectQuote.status, publishedToClientAt: projectQuote.publishedToClientAt })
    .from(projectQuote)
    .where(eq(projectQuote.id, quoteId));
  if (!quote || quote.status !== "active" || !quote.publishedToClientAt) return { error: RACE_ERROR, errorCode: "stale" };
  return { error: "Nie udało się zapisać wyboru. Odśwież i spróbuj ponownie.", errorCode: "generic" };
}

export type QuoteProducerOutcome = "signed" | "no_agreement" | "withdrew";
export type ReportQuoteOutcomeErrorCode = "not_found" | "not_winner" | "already_reported";

export interface ReportQuoteOutcomeResult extends ActionResult {
  errorCode?: ReportQuoteOutcomeErrorCode;
}

const quoteOutcomeSchema = z.object({
  quoteId: z.uuid(),
  outcome: z.enum(["signed", "no_agreement", "withdrew"]),
});

// Spec 0070 AC-18: zwycięski producent (oferta accepted, kontakt ujawniony) potwierdza wynik:
// podpisano umowę, brak porozumienia albo wycofanie. Zapis tylko raz, warunek (własna oferta,
// status accepted, brak wcześniejszego wyniku) jest w samym SQL, więc dwa kliknięcia nie
// nadpiszą wyniku. Zmiana zapisanego wyniku wymaga administratora (poza tą akcją).
export async function reportQuoteOutcome(quoteId: string, outcome: QuoteProducerOutcome): Promise<ReportQuoteOutcomeResult> {
  const parsed = quoteOutcomeSchema.safeParse({ quoteId, outcome });
  if (!parsed.success) return { ok: false, error: QUOTE_NOT_FOUND_ERROR, errorCode: "not_found" };

  const session = await auth();
  if (!session || session.user.role !== "producer") {
    return { ok: false, error: "Musisz być zalogowany jako producent.", errorCode: "not_found" };
  }
  const producerId = await getProducerIdForUser(session.user.id);
  if (!producerId) return { ok: false, error: QUOTE_NOT_FOUND_ERROR, errorCode: "not_found" };

  try {
    const [updated] = await db
      .update(projectQuote)
      .set({ producerOutcome: parsed.data.outcome, producerOutcomeAt: sql`now()` })
      .where(
        and(
          eq(projectQuote.id, parsed.data.quoteId),
          eq(projectQuote.producerId, producerId),
          eq(projectQuote.status, "accepted"),
          isNotNull(projectQuote.contactRevealedAt),
          isNull(projectQuote.producerOutcome),
        ),
      )
      .returning({ id: projectQuote.id });
    if (updated) {
      trackEvent("project_quote_outcome_reported", { outcome: parsed.data.outcome }, parsed.data.quoteId);
      return { ok: true };
    }

    const [existing] = await db
      .select({ status: projectQuote.status, producerOutcome: projectQuote.producerOutcome })
      .from(projectQuote)
      .where(and(eq(projectQuote.id, parsed.data.quoteId), eq(projectQuote.producerId, producerId)));
    if (!existing) return { ok: false, error: QUOTE_NOT_FOUND_ERROR, errorCode: "not_found" };
    if (existing.producerOutcome) {
      return { ok: false, error: "Wynik został już zapisany. Aby go zmienić, skontaktuj się z ModularHub.", errorCode: "already_reported" };
    }
    return { ok: false, error: "Wynik można potwierdzić tylko dla wybranej oferty.", errorCode: "not_winner" };
  } catch (error) {
    captureError(error, { path: "reportQuoteOutcome", userId: session.user.id });
    return { ok: false, error: "Nie udało się zapisać wyniku. Spróbuj ponownie." };
  }
}

// ---------------------------------------------------------------------------
// Opcjonalny PDF wyceny (spec 0063): prywatny magazyn, nigdy publiczny R2.
// ---------------------------------------------------------------------------

const MAX_QUOTE_PDF_BYTES = 20 * 1024 * 1024;
const QUOTE_PDF_SIGNED_URL_TTL_SECONDS = 10 * 60;
const QUOTE_NOT_FOUND_ERROR = "Nie znaleziono wyceny.";

export interface UploadProjectQuotePdfResult extends ActionResult {
  documentId?: string;
}

// Spec 0085 AC-8: PDF oferty wgrywany prosto do prywatnego R2 parą kroków, jak załączniki zapytań.
// Kody błędów tłumaczy interfejs (cztery języki), polski tekst w `error` jest tylko zapasem.
export type QuotePdfErrorCode =
  | "no_access"
  | "quote_inactive"
  | "too_large"
  | "invalid_type"
  | "not_uploaded"
  | "expired"
  | "file_rejected"
  | "generic";

const QUOTE_PDF_ERROR_TEXT: Record<QuotePdfErrorCode, string> = {
  no_access: "Nie masz dostępu do tej wyceny.",
  quote_inactive: RACE_ERROR,
  too_large: "Plik jest większy niż 20 MB.",
  invalid_type: "Dozwolone są tylko pliki PDF.",
  not_uploaded: "Plik nie dotarł do magazynu. Spróbuj ponownie.",
  expired: "Wgrywanie wygasło. Dodaj plik jeszcze raz.",
  file_rejected: "Ten plik nie został przyjęty.",
  generic: "Nie udało się zapisać pliku. Spróbuj ponownie.",
};

function quotePdfFail(errorCode: QuotePdfErrorCode): { ok: false; error: string; errorCode: QuotePdfErrorCode } {
  return { ok: false, error: QUOTE_PDF_ERROR_TEXT[errorCode], errorCode };
}

export interface RequestProjectQuotePdfUploadResult extends ActionResult {
  errorCode?: QuotePdfErrorCode;
  intentId?: string;
  uploadUrl?: string;
  expiresAt?: string;
}

async function loadOwnQuote(quoteId: string, userId: string) {
  const producerId = await getProducerIdForUser(userId);
  if (!producerId) return null;
  const [quoteRow] = await db
    .select({ producerId: projectQuote.producerId, status: projectQuote.status })
    .from(projectQuote)
    .where(eq(projectQuote.id, quoteId));
  if (!quoteRow || quoteRow.producerId !== producerId) return null;
  return { producerId, status: quoteRow.status };
}

// Krok 1: wydaje podpisany adres do zapisu (PUT, 15 minut) pod kluczem tymczasowym `uploads/<uuid>`.
export async function requestProjectQuotePdfUpload(
  quoteId: string,
  declaration: { filename: string; sizeBytes: number },
): Promise<RequestProjectQuotePdfUploadResult> {
  const session = await auth();
  if (!session || session.user.role !== "producer" || !z.uuid().safeParse(quoteId).success) return quotePdfFail("no_access");

  try {
    const quote = await loadOwnQuote(quoteId, session.user.id);
    if (!quote) return quotePdfFail("no_access");
    if (quote.status !== "active") return quotePdfFail("quote_inactive");
    if (!Number.isInteger(declaration.sizeBytes) || declaration.sizeBytes < 1) return quotePdfFail("invalid_type");
    if (declaration.sizeBytes > MAX_QUOTE_PDF_BYTES) return quotePdfFail("too_large");

    const intentInput = {
      purpose: "project_quote_pdf" as const,
      target: { projectQuoteId: quoteId },
      actorKind: "producer" as const,
      actorUserId: session.user.id,
      mimeType: "application/pdf",
      declaredSizeBytes: declaration.sizeBytes,
      filename: sanitizeAttachmentFilename(String(declaration.filename ?? "")),
      consentConfirmed: false,
    };
    await supersedeSameUpload(intentInput);
    const intent = await createIntent(intentInput);
    try {
      const uploadUrl = await buildSignedUploadUrl(intent.r2Key, UPLOAD_URL_TTL_SECONDS, "application/pdf", declaration.sizeBytes);
      return {
        ok: true,
        intentId: intent.id,
        uploadUrl,
        expiresAt: new Date(Date.now() + UPLOAD_URL_TTL_SECONDS * 1000).toISOString(),
      };
    } catch (error) {
      captureError(error, { path: "requestProjectQuotePdfUpload:sign", userId: session.user.id });
      await rejectIntent({ id: intent.id, r2Key: intent.r2Key });
      return quotePdfFail("generic");
    }
  } catch (error) {
    captureError(error, { path: "requestProjectQuotePdfUpload", userId: session.user.id });
    return quotePdfFail("generic");
  }
}

// Sprawdzenie wgranego pliku (HEAD, rozmiar, cała zawartość PDF) i kopia na klucz ostateczny.
// Plik niezgodny zużywa zamiar. Wspólne dla potwierdzenia PDF oferty i oferty "sam PDF".
async function promoteUploadedQuotePdf(
  intent: UploadIntentRow,
  userId: string,
): Promise<{ ok: true; finalKey: string; sizeBytes: number } | { ok: false; errorCode: QuotePdfErrorCode }> {
  const reject = async () => {
    await rejectIntent(intent);
    return { ok: false as const, errorCode: "file_rejected" as const };
  };
  const head = await headPrivateObject(intent.r2Key);
  if (!head) return { ok: false, errorCode: "not_uploaded" };
  if (head.size !== intent.declaredSizeBytes || head.size > MAX_QUOTE_PDF_BYTES) return reject();

  let bytes: Buffer;
  let etag: string | null;
  try {
    ({ bytes, etag } = await readPrivateObjectBytes(intent.r2Key, intent.declaredSizeBytes));
  } catch (error) {
    if (error instanceof PrivateObjectTooLargeError) return reject();
    throw error;
  }
  if (bytes.byteLength !== intent.declaredSizeBytes || !validateDocumentPdf(bytes, MAX_QUOTE_PDF_BYTES).ok) return reject();

  const finalKey = `quote-pdfs/${randomUUID()}.pdf`;
  try {
    await copyPrivateObject(intent.r2Key, finalKey, etag, "application/pdf");
  } catch (error) {
    captureError(error, { path: "promoteUploadedQuotePdf:copy", userId });
    return { ok: false, errorCode: "generic" };
  }
  return { ok: true, finalKey, sizeBytes: bytes.byteLength };
}

// Krok 2: potwierdza wgranie. Sprawdza uprawnienia i powiązanie zamiaru, HEAD, zawartość (PDF w całości
// przez `validateDocumentPdf`), kopiuje na klucz ostateczny i dopiero wtedy w jednej transakcji zużywa
// zamiar, miękko usuwa stary dokument i wstawia nowy. Warunek "oferta aktywna i należy do producenta"
// jest w samym SQL (spec 0063 AC-13), więc przegrany wyścig nie kasuje istniejącego pliku.
export async function confirmProjectQuotePdfUpload(intentId: string): Promise<UploadProjectQuotePdfResult & { errorCode?: QuotePdfErrorCode }> {
  const session = await auth();
  if (!session || session.user.role !== "producer" || !z.uuid().safeParse(intentId).success) return quotePdfFail("no_access");

  try {
    const intent = await loadIntent(intentId);
    if (
      !intent ||
      intent.purpose !== "project_quote_pdf" ||
      !intent.projectQuoteId ||
      intent.actorUserId !== session.user.id ||
      intent.consumedAt ||
      intent.purgedAt
    ) {
      return quotePdfFail("no_access");
    }
    const quoteId = intent.projectQuoteId;
    const quote = await loadOwnQuote(quoteId, session.user.id);
    if (!quote) return quotePdfFail("no_access");
    if (intent.expired) return quotePdfFail("expired");
    if (quote.status !== "active") {
      await rejectIntent(intent);
      return quotePdfFail("quote_inactive");
    }

    const promoted = await promoteUploadedQuotePdf(intent, session.user.id);
    if (!promoted.ok) return quotePdfFail(promoted.errorCode);
    const { finalKey, sizeBytes } = promoted;

    const newDocumentId = randomUUID();
    const consumable = sql`EXISTS (
      SELECT 1 FROM "upload_intent" WHERE "id" = ${intent.id} AND "consumed_at" IS NULL AND "expires_at" > now()
    )`;
    const activeQuote = sql`EXISTS (
      SELECT 1 FROM "project_quote" WHERE "id" = ${quoteId} AND "producer_id" = ${quote.producerId} AND "status" = 'active'
    )`;
    try {
      // Jedna transakcja: stary dokument znika tylko, gdy nowy faktycznie powstaje (te same warunki w obu
      // krokach). Dwa kroki zamiast jednego `WITH`, bo częściowy indeks unikalny "jeden aktywny PDF na
      // ofertę" sprawdza się wiersz po wierszu i przy jednym poleceniu zależałby od kolejności zapisów.
      const results = await db.batch([
        db.execute(sql`
          UPDATE "document" SET "deleted_at" = now()
          WHERE "project_quote_id" = ${quoteId} AND "purpose" = 'project_quote_pdf' AND "deleted_at" IS NULL
            AND ${consumable} AND ${activeQuote}
        `),
        db.execute<{ id: string }>(sql`
          WITH c AS (
            UPDATE "upload_intent" SET "consumed_at" = now()
            WHERE "id" = ${intent.id} AND "consumed_at" IS NULL AND "expires_at" > now() AND ${activeQuote}
            RETURNING "id"
          )
          INSERT INTO "document" ("id", "r2_key", "filename", "mime_type", "size_bytes", "purpose", "owner_user_id", "project_quote_id", "created_at")
          SELECT ${newDocumentId}, ${finalKey}, ${intent.filename}, 'application/pdf', ${sizeBytes}, 'project_quote_pdf', ${session.user.id}, ${quoteId}, now()
          FROM c
          RETURNING "id"
        `),
      ]);
      if ((results[1].rows?.length ?? 0) === 0) {
        await discardIntentObject({ r2Key: finalKey });
        return quotePdfFail("quote_inactive");
      }
    } catch (error) {
      await discardIntentObject({ r2Key: finalKey });
      captureError(error, { path: "confirmProjectQuotePdfUpload", userId: session.user.id });
      return quotePdfFail("generic");
    }

    await discardIntentObject(intent);
    trackEvent("project_quote_pdf_uploaded", { quoteId }, session.user.id);
    return { ok: true, documentId: newDocumentId };
  } catch (error) {
    captureError(error, { path: "confirmProjectQuotePdfUpload", userId: session.user.id });
    return quotePdfFail("generic");
  }
}

// ---------------------------------------------------------------------------
// Oferta "sam PDF" (spec 0095 AC-23 do AC-25): jedno kliknięcie wgrywa plik i wysyła ofertę
// kind = 'pdf_only' bez ceny. Oferta i jej plik powstają w jednym batchu albo wcale.
// ---------------------------------------------------------------------------

export type PdfOnlyQuoteErrorCode = QuotePdfErrorCode | "closed" | "locked" | "variant_required" | "variant_limit";

type PdfOnlyFailure = { ok: false; errorCode: PdfOnlyQuoteErrorCode; error?: string };

const quoteLinkShape = {
  projectRequestId: z.uuid().optional(),
  bulkProductInquiryId: z.uuid().optional(),
};
const hasExactlyOneLink = (data: { projectRequestId?: string; bulkProductInquiryId?: string }) =>
  Boolean(data.projectRequestId) !== Boolean(data.bulkProductInquiryId);

const requestPdfOnlySchema = z
  .object({ ...quoteLinkShape, filename: z.string().max(500), sizeBytes: z.number().int().positive() })
  .refine(hasExactlyOneLink);

const submitPdfOnlySchema = z
  .object({
    ...quoteLinkShape,
    intentId: z.uuid(),
    notes: z.string().trim().max(5000).optional(),
    variantLabel: z.string().max(200).optional(),
    draftVariantKey: z.string().max(60).optional(),
  })
  .refine(hasExactlyOneLink);

function targetFromLink(data: { projectRequestId?: string; bulkProductInquiryId?: string }): QuoteTarget {
  return data.projectRequestId ? { projectRequestId: data.projectRequestId } : { bulkProductInquiryId: data.bulkProductInquiryId! };
}

export async function requestPdfOnlyQuoteUpload(
  input: z.input<typeof requestPdfOnlySchema>,
): Promise<{ ok: true; intentId: string; uploadUrl: string } | PdfOnlyFailure> {
  const session = await auth();
  if (!session || session.user.role !== "producer") return { ok: false, errorCode: "no_access" };
  const parsed = requestPdfOnlySchema.safeParse(input);
  if (!parsed.success) return { ok: false, errorCode: "invalid_type" };
  const data = parsed.data;
  if (data.sizeBytes > MAX_QUOTE_PDF_BYTES) return { ok: false, errorCode: "too_large" };
  if (!data.filename.trim().toLowerCase().endsWith(".pdf")) return { ok: false, errorCode: "invalid_type" };

  try {
    const producerId = await getProducerIdForUser(session.user.id);
    if (!producerId) return { ok: false, errorCode: "no_access" };
    const target = targetFromLink(data);
    const access = await checkQuoteTargetAccess(producerId, target);
    if (!access.ok) return { ok: false, errorCode: access.code, error: access.error };

    const intentInput = {
      purpose: "project_quote_pdf_only" as const,
      target,
      actorKind: "producer" as const,
      actorUserId: session.user.id,
      mimeType: "application/pdf",
      declaredSizeBytes: data.sizeBytes,
      filename: sanitizeAttachmentFilename(data.filename),
      consentConfirmed: false,
    };
    await supersedeSameUpload(intentInput);
    const intent = await createIntent(intentInput);
    try {
      const uploadUrl = await buildSignedUploadUrl(intent.r2Key, UPLOAD_URL_TTL_SECONDS, "application/pdf", data.sizeBytes);
      return { ok: true, intentId: intent.id, uploadUrl };
    } catch (error) {
      captureError(error, { path: "requestPdfOnlyQuoteUpload:sign", userId: session.user.id });
      await rejectIntent({ id: intent.id, r2Key: intent.r2Key });
      return { ok: false, errorCode: "generic" };
    }
  } catch (error) {
    captureError(error, { path: "requestPdfOnlyQuoteUpload", userId: session.user.id });
    return { ok: false, errorCode: "generic" };
  }
}

export async function submitPdfOnlyQuote(
  input: z.input<typeof submitPdfOnlySchema>,
): Promise<{ ok: true; quoteId: string } | PdfOnlyFailure> {
  const session = await auth();
  if (!session || session.user.role !== "producer") return { ok: false, errorCode: "no_access" };
  const parsed = submitPdfOnlySchema.safeParse(input);
  if (!parsed.success) return { ok: false, errorCode: "no_access" };
  const data = parsed.data;
  const userId = session.user.id;

  try {
    const producerId = await getProducerIdForUser(userId);
    if (!producerId) return { ok: false, errorCode: "no_access" };
    const target = targetFromLink(data);

    // Wgranie musi być producenta z tej samej firmy i do tego samego zapytania.
    const intent = await loadIntent(data.intentId);
    const sameTarget =
      intent &&
      ("projectRequestId" in target
        ? intent.projectRequestId === target.projectRequestId
        : intent.bulkProductInquiryId === target.bulkProductInquiryId);
    if (
      !intent ||
      !sameTarget ||
      intent.purpose !== "project_quote_pdf_only" ||
      intent.actorKind !== "producer" ||
      !intent.actorUserId ||
      intent.consumedAt ||
      intent.purgedAt
    ) {
      return { ok: false, errorCode: "no_access" };
    }
    if (intent.actorUserId !== userId && (await getProducerIdForUser(intent.actorUserId)) !== producerId) {
      return { ok: false, errorCode: "no_access" };
    }

    const access = await checkQuoteTargetAccess(producerId, target);
    if (!access.ok) return { ok: false, errorCode: access.code, error: access.error };
    const variantLabel = data.variantLabel?.trim() ?? "";
    if (access.isPlatformOwned) {
      if (variantLabel.length < 1 || variantLabel.length > 60) {
        return { ok: false, errorCode: "variant_required", error: VARIANT_REQUIRED_ERROR };
      }
    } else if (variantLabel.length > 0) {
      return { ok: false, errorCode: "no_access", error: VARIANT_NOT_ALLOWED_ERROR };
    }
    const storedVariantLabel = access.isPlatformOwned ? variantLabel : null;
    const draftVariantKey = data.draftVariantKey ?? quoteVariantKey(storedVariantLabel);
    if (draftVariantKey !== "" && draftVariantKey !== quoteVariantKey(storedVariantLabel)) {
      return { ok: false, errorCode: "no_access", error: DRAFT_KEY_MISMATCH_ERROR };
    }
    if (intent.expired) return { ok: false, errorCode: "expired" };

    const promoted = await promoteUploadedQuotePdf(intent, userId);
    if (!promoted.ok) return { ok: false, errorCode: promoted.errorCode };
    const { finalKey, sizeBytes } = promoted;

    const newQuoteId = randomUUID();
    const isProjectRequest = "projectRequestId" in target;
    const targetId = isProjectRequest ? target.projectRequestId : target.bulkProductInquiryId;
    const linkColumn = sql.identifier(isProjectRequest ? "project_request_id" : "bulk_product_inquiry_id");
    // Ta sama reguła co w submitProjectQuote: przyjęta wycena blokuje nowe wersje (dla zapytania o
    // produkt tylko własna). Każdy krok przed zużyciem wgrania wymaga, by było ono jeszcze wolne.
    const acceptedOwner = isProjectRequest ? sql`TRUE` : sql`"producer_id" = ${producerId}`;
    const writable = sql`${openForQuotesSql(target)} AND NOT ${ownPublishedQuoteSql(target, producerId)}
      AND NOT EXISTS (SELECT 1 FROM "project_quote" WHERE ${linkColumn} = ${targetId} AND "status" = 'accepted' AND ${acceptedOwner})
      AND EXISTS (SELECT 1 FROM "upload_intent" WHERE "id" = ${intent.id} AND "consumed_at" IS NULL AND "expires_at" > now())`;
    const sameVariant = isProjectRequest
      ? sql`coalesce(lower(btrim("variant_label")), '') = coalesce(lower(btrim(${storedVariantLabel}::text)), '')`
      : sql`TRUE`;
    const created = sql`EXISTS (SELECT 1 FROM "project_quote" WHERE "id" = ${newQuoteId})`;

    let isRevision = false;
    try {
      const results = await db.batch([
        db.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${targetId}))`),
        db.execute(sql`
          UPDATE "project_quote" SET "status" = 'superseded'
          WHERE ${linkColumn} = ${targetId} AND "producer_id" = ${producerId} AND "status" = 'active'
            AND ${sameVariant} AND ${writable}
        `),
        db.execute(sql`
          INSERT INTO "project_quote" ("id", ${linkColumn}, "producer_id", "variant_label", "currency", "kind", "notes", "status", "submitted_at", "created_at")
          SELECT ${newQuoteId}, ${targetId}, ${producerId}, ${storedVariantLabel}, 'EUR', 'pdf_only', ${data.notes || null}, 'active', now(), now()
          WHERE ${writable}
        `),
        db.execute(sql`
          INSERT INTO "document" ("id", "r2_key", "filename", "mime_type", "size_bytes", "purpose", "owner_user_id", "project_quote_id", "created_at")
          SELECT ${randomUUID()}, ${finalKey}, ${intent.filename}, 'application/pdf', ${sizeBytes}, 'project_quote_pdf', ${userId}, ${newQuoteId}, now()
          WHERE ${created}
        `),
        db.execute(sql`
          UPDATE "upload_intent" SET "consumed_at" = now()
          WHERE "id" = ${intent.id} AND "consumed_at" IS NULL AND ${created}
        `),
        db.execute(sql`
          DELETE FROM "project_quote_draft"
          WHERE "producer_id" = ${producerId} AND ${linkColumn} = ${targetId} AND "variant_key" = ${draftVariantKey} AND ${created}
        `),
      ]);
      isRevision = ((results[1] as { rowCount: number | null }).rowCount ?? 0) > 0;
      if (((results[2] as { rowCount: number | null }).rowCount ?? 0) === 0) {
        await discardIntentObject({ r2Key: finalKey });
        const recheck = await checkQuoteTargetAccess(producerId, target);
        return {
          ok: false,
          errorCode: recheck.ok ? "closed" : recheck.code,
          error: await explainRejectedQuote(target, producerId),
        };
      }
    } catch (error) {
      await discardUnattachedPdf(finalKey);
      if (isVariantLimitError(error)) return { ok: false, errorCode: "variant_limit", error: VARIANT_LIMIT_ERROR };
      captureError(error, { path: "submitPdfOnlyQuote", userId });
      return { ok: false, errorCode: "generic" };
    }

    // Oferta już istnieje: dalsze kroki są dodatkiem i ich błąd jej nie cofa.
    try {
      await markTargetQuoted(target);
    } catch (error) {
      captureError(error, { path: "submitPdfOnlyQuote:markTargetQuoted", userId });
    }
    await discardIntentObject(intent);
    trackEvent(
      "project_quote_submitted",
      { quoteId: newQuoteId, source: quoteSource(target), isRevision, fromDraft: false, kind: "pdf_only" },
      userId,
    );
    await alertTeamOfNewQuote(target, producerId, null, storedVariantLabel);
    return { ok: true, quoteId: newQuoteId };
  } catch (error) {
    captureError(error, { path: "submitPdfOnlyQuote", userId });
    return { ok: false, errorCode: "generic" };
  }
}

export interface GetProjectQuotePdfUrlResult extends ActionResult {
  url?: string;
}

// AC-7, AC-10: ten sam błąd „nie znaleziono" dla wyceny nieistniejącej i dla
// braku uprawnień -- nigdy przecieku istnienia innemu producentowi. URL jest
// generowany na nowo przy każdym wywołaniu (nigdy zapisywany/cache'owany) i
// nigdy nie trafia do captureError/trackEvent (tylko quoteId, ten sam wzorzec
// oczyszczania co lib/observability/scrub.ts).
export async function getProjectQuotePdfUrl(quoteId: string): Promise<GetProjectQuotePdfUrlResult> {
  const session = await auth();
  if (!session) return { ok: false, error: QUOTE_NOT_FOUND_ERROR };

  const [quoteRow] = await db
    .select({
      producerId: projectQuote.producerId,
      projectRequestId: projectQuote.projectRequestId,
      bulkProductInquiryId: projectQuote.bulkProductInquiryId,
      publishedToClientAt: projectQuote.publishedToClientAt,
    })
    .from(projectQuote)
    .where(eq(projectQuote.id, quoteId));
  if (!quoteRow) return { ok: false, error: QUOTE_NOT_FOUND_ERROR };

  let allowed = false;
  if (session.user.role === "admin") {
    // Spec 0070 AC-22: administrator ma własną ścieżkę do PDF każdej oferty,
    // także nieopublikowanej (klient jej nie widzi do publikacji podsumowania).
    allowed = true;
  } else if (session.user.role === "producer") {
    const producerId = await getProducerIdForUser(session.user.id);
    allowed = producerId !== null && producerId === quoteRow.producerId;
  } else if (session.user.role === "client") {
    const clientId = await getClientIdForUser(session.user.id);
    const parentClientId = quoteRow.projectRequestId
      ? (await db.select({ clientId: projectRequest.clientId }).from(projectRequest).where(eq(projectRequest.id, quoteRow.projectRequestId)))[0]?.clientId
      : (await db.select({ clientId: bulkProductInquiry.clientId }).from(bulkProductInquiry).where(eq(bulkProductInquiry.id, quoteRow.bulkProductInquiryId!)))[0]?.clientId;
    // Spec 0070 AC-13: PDF nieopublikowanej oferty jest dla klienta niewidoczny.
    allowed = clientId !== null && parentClientId !== null && parentClientId === clientId && quoteRow.publishedToClientAt !== null;
  }
  if (!allowed) return { ok: false, error: QUOTE_NOT_FOUND_ERROR };

  const [documentRow] = await db
    .select({ r2Key: document.r2Key, filename: document.filename })
    .from(document)
    .where(and(eq(document.projectQuoteId, quoteId), eq(document.purpose, "project_quote_pdf"), isNull(document.deletedAt)));
  if (!documentRow) return { ok: false, error: QUOTE_NOT_FOUND_ERROR };

  try {
    const url = await buildSignedDownloadUrl(documentRow.r2Key, QUOTE_PDF_SIGNED_URL_TTL_SECONDS, documentRow.filename);
    return { ok: true, url };
  } catch (error) {
    captureError(error, { path: "getProjectQuotePdfUrl", userId: session.user.id });
    return { ok: false, error: "Nie udało się przygotować linku do pliku. Spróbuj ponownie." };
  }
}

// ---------------------------------------------------------------------------
// Profil zdolności producenta (AC-6): rozszerzenie jeden do jednego, upsert.
// ---------------------------------------------------------------------------

const capacityProfileSchema = z.object({
  unitsPerMonth: z.number().int().positive().optional(),
  productionLines: z.number().int().positive().optional(),
  leadTimeTiers: leadTimeTiersSchema.default([]),
  maxModuleSizeM2: z.number().positive().optional(),
  completionStandardsSupported: completionStandardsSupportedSchema.default([]),
  canCustomizeClientDesign: z.boolean().default(false),
  customizationNote: z.string().trim().min(1).optional(),
  canHandleTransport: z.boolean().default(false),
  canHandleAssembly: z.boolean().default(false),
  capabilityNote: z.string().trim().min(1).optional(),
  pastProjectReferences: pastProjectReferencesSchema.default([]),
  // Spec 0070 AC-5: kraje dostawy (kody ISO), zapis do producer_delivery_country.
  deliveryCountryCodes: z
    .array(z.string().trim().length(2, "Kod kraju ma 2 litery."))
    .max(60)
    .default([]),
});

export type CapacityProfileInput = z.input<typeof capacityProfileSchema>;

// Zmiana pól nie resetuje volumeVerificationStatus na 'not_submitted' (spec
// 0037 nie tego nie wymaga): administrator zatwierdza/odrzuca osobną akcją
// (setProducerVolumeVerification), niezależnie od tego, ile razy producent
// jeszcze poprawi swój profil.
export async function updateProducerCapacityProfile(input: CapacityProfileInput): Promise<ActionResult> {
  const parsed = capacityProfileSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Sprawdź dane formularza." };
  }
  const data = parsed.data;

  const session = await auth();
  if (!session || session.user.role !== "producer") {
    return { ok: false, error: "Musisz być zalogowany jako producent." };
  }
  const producerId = await getProducerIdForUser(session.user.id);
  if (!producerId) {
    return { ok: false, error: "Nie znaleziono konta producenta." };
  }

  const values = {
    producerId,
    unitsPerMonth: data.unitsPerMonth ?? null,
    productionLines: data.productionLines ?? null,
    leadTimeTiers: data.leadTimeTiers,
    maxModuleSizeM2: data.maxModuleSizeM2 ?? null,
    completionStandardsSupported: data.completionStandardsSupported,
    canCustomizeClientDesign: data.canCustomizeClientDesign,
    customizationNote: data.customizationNote ?? null,
    canHandleTransport: data.canHandleTransport,
    canHandleAssembly: data.canHandleAssembly,
    capabilityNote: data.capabilityNote ?? null,
    pastProjectReferences: data.pastProjectReferences,
    updatedAt: new Date(),
  };

  const countryCodes = [...new Set(data.deliveryCountryCodes.map((code) => code.toUpperCase()))];

  try {
    await db.batch([
      db
        .insert(producerCapacityProfile)
        .values(values)
        .onConflictDoUpdate({ target: producerCapacityProfile.producerId, set: values }),
      ...deliveryCountryStatements(producerId, countryCodes),
    ]);
  } catch (error) {
    if (getPgErrorCode(error) === "23503") {
      return { ok: false, error: "Wybrano nieznany kraj dostawy." };
    }
    captureError(error, { path: "updateProducerCapacityProfile", userId: session.user.id });
    return { ok: false, error: "Nie udało się zapisać profilu zdolności produkcyjnej." };
  }
  return { ok: true };
}

// Zastępuje cały zestaw krajów dostawy producenta jedną atomową paczką: usunięcie
// starych wierszy i wstawienie nowych (lib/db/AGENTS.md: db.batch, nie transakcja).
function deliveryCountryStatements(producerId: string, countryCodes: string[]) {
  const deleteStatement = db.delete(producerDeliveryCountry).where(eq(producerDeliveryCountry.producerId, producerId));
  if (countryCodes.length === 0) return [deleteStatement] as const;
  return [
    deleteStatement,
    db.insert(producerDeliveryCountry).values(countryCodes.map((countryCode) => ({ producerId, countryCode }))),
  ] as const;
}

// Spec 0070 AC-5: "Wyślij do weryfikacji" zmienia not_submitted i rejected na
// pending. Zatwierdzony i oczekujący zostają bez zmian (edycja po zatwierdzeniu
// nie cofa statusu, spec 0037). Warunek w SQL, bez odczytu przed zapisem.
export async function submitCapacityProfileForReview(): Promise<ActionResult> {
  const session = await auth();
  if (!session || session.user.role !== "producer") {
    return { ok: false, error: "Musisz być zalogowany jako producent." };
  }
  const producerId = await getProducerIdForUser(session.user.id);
  if (!producerId) {
    return { ok: false, error: "Nie znaleziono konta producenta." };
  }
  try {
    const result = await db
      .update(producerCapacityProfile)
      .set({ volumeVerificationStatus: "pending", updatedAt: new Date() })
      .where(
        and(
          eq(producerCapacityProfile.producerId, producerId),
          // Moc przerobowa (domów na miesiąc) jest warunkiem wysyłki do weryfikacji:
          // na niej opiera się dopasowanie do dużych zamówień (spec 0070, Dopasowanie).
          isNotNull(producerCapacityProfile.unitsPerMonth),
          inArray(producerCapacityProfile.volumeVerificationStatus, ["not_submitted", "rejected"]),
        ),
      );
    if ((result.rowCount ?? 0) === 0) {
      return { ok: false, error: "Najpierw zapisz profil z mocą przerobową (liczba domów na miesiąc) albo został już wysłany do weryfikacji." };
    }
  } catch (error) {
    captureError(error, { path: "submitCapacityProfileForReview", userId: session.user.id });
    return { ok: false, error: "Nie udało się wysłać profilu do weryfikacji." };
  }
  return { ok: true };
}

// Spec 0070 AC-5: administrator poprawia kraje dostawy na ekranie producenta.
export async function setProducerDeliveryCountriesAsAdmin(
  producerId: string,
  countryCodes: string[],
): Promise<ActionResult> {
  const session = await auth();
  if (!session || session.user.role !== "admin") {
    return { ok: false, error: "Musisz być zalogowany jako administrator." };
  }
  const parsed = z.array(z.string().trim().length(2)).max(60).safeParse(countryCodes);
  if (!parsed.success) return { ok: false, error: "Sprawdź kody krajów." };
  const codes = [...new Set(parsed.data.map((code) => code.toUpperCase()))];
  try {
    await withAdminActor(session.user.id, deliveryCountryStatements(producerId, codes));
  } catch (error) {
    if (getPgErrorCode(error) === "23503") return { ok: false, error: "Wybrano nieznany kraj dostawy." };
    captureError(error, { path: "setProducerDeliveryCountriesAsAdmin", userId: session.user.id });
    return { ok: false, error: "Nie udało się zapisać krajów dostawy." };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Powiązanie po e mailu przy logowaniu (AC-7).
// ---------------------------------------------------------------------------

// Wołane z auth.ts (events.signIn) przy każdym udanym logowaniu klienta, nie
// tylko przy pierwszym: idempotentne dzięki filtrowi "clientId IS NULL", więc
// zapytanie wysłane anonimowo PO założeniu konta wciąż się dowiąże przy
// kolejnym logowaniu (spec 0037 AC-7 mówi o "pierwszym logowaniu" z
// perspektywy inwestora bez konta, nie ogranicza się do jednorazowego triggera
// po stronie aplikacji).
export async function linkRequestsToClientOnLogin(email: string, clientId: string): Promise<void> {
  await db.batch([
    // Spec 0077 AC-21: projekt własny ModularHub nigdy nie dostaje klienta z dopasowania e maila.
    db
      .update(projectRequest)
      .set({ clientId })
      .where(and(eq(projectRequest.contactEmail, email), isNull(projectRequest.clientId), eq(projectRequest.isPlatformOwned, false))),
    db.update(bulkProductInquiry).set({ clientId }).where(and(eq(bulkProductInquiry.contactEmail, email), isNull(bulkProductInquiry.clientId))),
  ]);
}

// ---------------------------------------------------------------------------
// Weryfikacja B2B klienta (AC-8): brakująca połowa AC-8 znaleziona przez
// /check verify (spec 0037) -- tabela/enum istniały od zadania 1, ale nie było
// żadnej funkcji, którą klient mógłby faktycznie uzupełnić NIP/nazwę firmy.
// ---------------------------------------------------------------------------

// Spec 0070 AC-6: NIP (10 cyfr) albo numer VAT UE (dwuliterowy prefiks kraju i
// 2 do 12 znaków alfanumerycznych), bo rynki DE i NL nie mają polskiego NIP.
// Spacje i myślniki są usuwane przed sprawdzeniem i przed zapisem.
const b2bTaxIdSchema = z
  .string()
  .trim()
  .min(1, "Podaj NIP.")
  .transform((value) => value.replace(/[\s-]/g, "").toUpperCase())
  .refine((value) => /^\d{10}$/.test(value) || /^[A-Z]{2}(?=[A-Z0-9]*\d)[A-Z0-9]{2,12}$/.test(value), {
    message: "Podaj NIP (10 cyfr) albo numer VAT UE z prefiksem kraju.",
  });

const submitClientB2bDetailsSchema = z.object({
  nip: b2bTaxIdSchema,
  companyName: z.string().trim().min(1, "Podaj nazwę firmy."),
});

export type SubmitClientB2bDetailsInput = z.input<typeof submitClientB2bDetailsSchema>;

// Uzupełnienie obu pól zawsze przenosi status na 'pending', również przy
// poprawianiu danych po 'rejected' (AC-8 nie wyklucza ponownego zgłoszenia;
// ten sam precedens co producerCapacityProfile, gdzie edycja profilu nie
// zeruje volumeVerificationStatus samoistnie, ale tu spec wprost mówi, że
// samo uzupełnienie "przenosi status na oczekujący", więc dotyczy to też
// poprawek po odrzuceniu).
export async function submitClientB2bDetails(input: SubmitClientB2bDetailsInput): Promise<ActionResult> {
  const parsed = submitClientB2bDetailsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Sprawdź dane formularza." };
  }
  const data = parsed.data;

  const session = await auth();
  if (!session || session.user.role !== "client") {
    return { ok: false, error: "Musisz być zalogowany jako klient." };
  }
  const clientId = await getClientIdForUser(session.user.id);
  if (!clientId) {
    return { ok: false, error: "Nie znaleziono konta klienta." };
  }

  try {
    await db
      .update(client)
      .set({ nip: data.nip, companyName: data.companyName, b2bVerificationStatus: "pending" })
      .where(eq(client.id, clientId));
  } catch (error) {
    captureError(error, { path: "submitClientB2bDetails", userId: session.user.id });
    return { ok: false, error: "Nie udało się zapisać danych firmy. Spróbuj ponownie." };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Decyzje administratora (AC-6, AC-8).
// ---------------------------------------------------------------------------

// reason: powód odrzucenia (spec 0070 AC-3). Dziennik audytu zapisuje zmianę
// wiersza, nie dodatkowy tekst, więc powód trafia do zdarzenia analitycznego
// obok. Opcjonalny w akcji (stare wywołania), formularz admina go wymaga.
export async function setProducerVolumeVerification(
  producerId: string,
  status: "approved" | "rejected",
  reason?: string,
): Promise<ActionResult> {
  const session = await auth();
  if (!session || session.user.role !== "admin") {
    return { ok: false, error: "Musisz być zalogowany jako administrator." };
  }
  const [updated] = await withAdminActor(session.user.id, [
    db
      .update(producerCapacityProfile)
      .set({ volumeVerificationStatus: status })
      .where(eq(producerCapacityProfile.producerId, producerId))
      .returning({ producerId: producerCapacityProfile.producerId }),
  ]);
  if (updated.length === 0) {
    return { ok: false, error: "Nie znaleziono profilu zdolności producenta." };
  }
  trackEvent("producer_volume_verification_decided", { producerId, status, reason: reason?.trim() || null }, session.user.id);
  return { ok: true };
}

export async function setClientB2bVerification(
  clientId: string,
  status: "approved" | "rejected",
  reason?: string,
): Promise<ActionResult> {
  const session = await auth();
  if (!session || session.user.role !== "admin") {
    return { ok: false, error: "Musisz być zalogowany jako administrator." };
  }
  const [updated] = await withAdminActor(session.user.id, [
    db.update(client).set({ b2bVerificationStatus: status }).where(eq(client.id, clientId)).returning({ id: client.id }),
  ]);
  if (updated.length === 0) {
    return { ok: false, error: "Nie znaleziono klienta." };
  }
  trackEvent("client_b2b_verification_decided", { clientId, status, reason: reason?.trim() || null }, session.user.id);
  // Spec 0070 AC-17: po zapisaniu faktu (zatwierdzenie) łączymy zapytania tego klienta, których
  // wybór czekał na B2B. Błąd połączenia nie cofa zatwierdzenia, zaległość zbierze zadanie czyszczące.
  if (status === "approved") await connectPendingSelectionsForClient(clientId);
  return { ok: true };
}
