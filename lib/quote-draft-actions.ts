"use server";

import { z } from "zod";
import { sql } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/lib/db/client";
import { getOwnActiveQuotesForForm, getProducerIdForUser } from "@/lib/db/queries";
import { captureError, trackEvent } from "@/lib/observability";
import {
  checkQuoteTargetAccess,
  openForQuotesSql,
  ownPublishedQuoteSql,
  type QuoteTarget,
} from "@/lib/project-quote-access";
import {
  formValuesToDraftPayload,
  QUOTE_DRAFT_MAX_BYTES,
  quoteDraftPayloadSchema,
  quoteVariantKey,
} from "@/lib/quote-draft";

// Spec 0095: autozapis szkicu wyceny. Szkic nigdy nie trafia do project_quote. Dostęp jak przy
// wysyłce oferty (checkQuoteTargetAccess), producent zawsze z sesji, nigdy z przeglądarki.

// "error": chwilowy błąd zapisu, kreator ponawia (AC-7).
export type SaveQuoteDraftErrorCode = "closed" | "locked" | "no_access" | "conflict" | "gone" | "invalid" | "error";

export type SaveQuoteDraftResult =
  | { ok: true; revision: number; created: boolean }
  | { ok: false; errorCode: SaveQuoteDraftErrorCode };

const linkSchema = {
  projectRequestId: z.uuid().optional(),
  bulkProductInquiryId: z.uuid().optional(),
  variantKey: z.string().max(60),
};

const saveSchema = z
  .object({
    ...linkSchema,
    payload: quoteDraftPayloadSchema,
    lastStep: z.number().int().min(1).max(5),
    knownRevision: z.number().int().positive().optional(),
  })
  .refine((data) => Boolean(data.projectRequestId) !== Boolean(data.bulkProductInquiryId));

const discardSchema = z.object(linkSchema).refine((data) => Boolean(data.projectRequestId) !== Boolean(data.bulkProductInquiryId));

export type SaveQuoteDraftInput = z.input<typeof saveSchema>;

function targetOf(data: { projectRequestId?: string; bulkProductInquiryId?: string }): QuoteTarget {
  return data.projectRequestId ? { projectRequestId: data.projectRequestId } : { bulkProductInquiryId: data.bulkProductInquiryId! };
}

function draftKeySql(target: QuoteTarget, producerId: string, variantKey: string) {
  return "projectRequestId" in target
    ? sql`"producer_id" = ${producerId} AND "project_request_id" = ${target.projectRequestId} AND "variant_key" = ${variantKey}`
    : sql`"producer_id" = ${producerId} AND "bulk_product_inquiry_id" = ${target.bulkProductInquiryId} AND "variant_key" = ''`;
}

// Aktywna oferta producenta dla klucza szkicu (ta sama normalizacja nazwy co indeks ofert).
function activeQuoteForKeySql(target: QuoteTarget, producerId: string, variantKey: string) {
  return "projectRequestId" in target
    ? sql`(SELECT q."id" FROM "project_quote" q
        WHERE q."project_request_id" = ${target.projectRequestId} AND q."producer_id" = ${producerId} AND q."status" = 'active'
          AND coalesce(lower(btrim(q."variant_label")), '') = ${variantKey} LIMIT 1)`
    : sql`(SELECT q."id" FROM "project_quote" q
        WHERE q."bulk_product_inquiry_id" = ${target.bulkProductInquiryId} AND q."producer_id" = ${producerId} AND q."status" = 'active' LIMIT 1)`;
}

async function loadProducer(): Promise<{ producerId: string; userId: string } | null> {
  const session = await auth();
  if (!session || session.user.role !== "producer") return null;
  const producerId = await getProducerIdForUser(session.user.id);
  return producerId ? { producerId, userId: session.user.id } : null;
}

// AC-9: niepusty klucz to poprawka istniejącego wariantu projektu własnego, więc musi wskazywać
// aktywny wariant tego producenta. Zapytania klientów i o produkt mają zawsze klucz ''.
async function isValidVariantKey(target: QuoteTarget, producerId: string, variantKey: string, isPlatformOwned: boolean) {
  if (variantKey === "") return true;
  if (!isPlatformOwned || !("projectRequestId" in target) || variantKey !== quoteVariantKey(variantKey)) return false;
  const result = await db.execute<{ id: string | null }>(sql`SELECT ${activeQuoteForKeySql(target, producerId, variantKey)} AS "id"`);
  return Boolean(result.rows[0]?.id);
}

// AC-7, AC-21: pierwszy zapis tworzy szkic (revision 1), kolejne podają znany numer wersji i
// podbijają go o jeden. Wyższy numer w bazie oznacza zapis z innego okna (conflict), brak
// szkicu przy znanym numerze oznacza szkic wysłany albo odrzucony (gone), nigdy wskrzeszony.
export async function saveQuoteDraft(input: SaveQuoteDraftInput): Promise<SaveQuoteDraftResult> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errorCode: "invalid" };
  const data = parsed.data;
  const payloadJson = JSON.stringify(data.payload);
  if (Buffer.byteLength(payloadJson, "utf8") > QUOTE_DRAFT_MAX_BYTES) return { ok: false, errorCode: "invalid" };

  const actor = await loadProducer();
  if (!actor) return { ok: false, errorCode: "no_access" };
  const { producerId, userId } = actor;
  const target = targetOf(data);

  try {
    const access = await checkQuoteTargetAccess(producerId, target);
    if (!access.ok) return { ok: false, errorCode: access.code };
    if (!(await isValidVariantKey(target, producerId, data.variantKey, access.isPlatformOwned))) {
      return { ok: false, errorCode: "no_access" };
    }

    const writable = sql`${openForQuotesSql(target)} AND NOT ${ownPublishedQuoteSql(target, producerId)}`;
    const keyMatch = draftKeySql(target, producerId, data.variantKey);

    if (data.knownRevision === undefined) {
      const conflictTarget =
        "projectRequestId" in target
          ? sql`("producer_id", "project_request_id", "variant_key") WHERE "project_request_id" IS NOT NULL`
          : sql`("producer_id", "bulk_product_inquiry_id") WHERE "bulk_product_inquiry_id" IS NOT NULL`;
      const inserted = await db.execute<{ revision: number; base_quote_id: string | null }>(sql`
        INSERT INTO "project_quote_draft" ("producer_id", "project_request_id", "bulk_product_inquiry_id", "variant_key", "base_quote_id", "payload", "last_step", "revision", "updated_by_user_id")
        SELECT ${producerId}, ${"projectRequestId" in target ? target.projectRequestId : null}::uuid,
          ${"bulkProductInquiryId" in target ? target.bulkProductInquiryId : null}::uuid, ${data.variantKey},
          ${activeQuoteForKeySql(target, producerId, data.variantKey)}, ${payloadJson}::jsonb, ${data.lastStep}, 1, ${userId}
        WHERE ${writable}
        ON CONFLICT ${conflictTarget} DO NOTHING
        RETURNING "revision", "base_quote_id"
      `);
      const created = inserted.rows[0];
      if (created) {
        trackEvent(
          "quote_draft_saved",
          { source: "projectRequestId" in target ? "project_request" : "bulk_product_inquiry", isRevision: created.base_quote_id !== null },
          userId,
        );
        return { ok: true, revision: Number(created.revision), created: true };
      }
    } else {
      const updated = await db.execute<{ revision: number }>(sql`
        UPDATE "project_quote_draft"
        SET "payload" = ${payloadJson}::jsonb, "last_step" = ${data.lastStep}, "revision" = "revision" + 1,
          "updated_at" = now(), "updated_by_user_id" = ${userId}
        WHERE ${keyMatch} AND "revision" = ${data.knownRevision} AND ${writable}
        RETURNING "revision"
      `);
      if (updated.rows[0]) return { ok: true, revision: Number(updated.rows[0].revision), created: false };
    }

    // Zapis nic nie zmienił: ustalamy powód.
    const current = await db.execute<{ revision: number }>(sql`SELECT "revision" FROM "project_quote_draft" WHERE ${keyMatch}`);
    const row = current.rows[0];
    if (data.knownRevision !== undefined && !row) return { ok: false, errorCode: "gone" };
    if (row && (data.knownRevision === undefined || Number(row.revision) !== data.knownRevision)) {
      return { ok: false, errorCode: "conflict" };
    }
    const recheck = await checkQuoteTargetAccess(producerId, target);
    return { ok: false, errorCode: recheck.ok ? "conflict" : recheck.code };
  } catch (error) {
    captureError(error, { path: "saveQuoteDraft", userId });
    return { ok: false, errorCode: "error" };
  }
}

export type DiscardQuoteDraftInput = z.input<typeof discardSchema>;

// AC-13: odrzucenie szkicu. Złożona oferta, jeśli była, zostaje bez zmian.
export async function discardQuoteDraft(input: DiscardQuoteDraftInput): Promise<{ ok: boolean; errorCode?: "no_access" }> {
  const parsed = discardSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errorCode: "no_access" };
  const actor = await loadProducer();
  if (!actor) return { ok: false, errorCode: "no_access" };
  try {
    await db.execute(sql`DELETE FROM "project_quote_draft" WHERE ${draftKeySql(targetOf(parsed.data), actor.producerId, parsed.data.variantKey)}`);
    return { ok: true };
  } catch (error) {
    captureError(error, { path: "discardQuoteDraft", userId: actor.userId });
    return { ok: false };
  }
}

const rebaseSchema = z
  .object({ ...linkSchema, mode: z.enum(["continue", "restart"]), knownRevision: z.number().int().positive() })
  .refine((data) => Boolean(data.projectRequestId) !== Boolean(data.bulkProductInquiryId));

export type RebaseQuoteDraftInput = z.input<typeof rebaseSchema>;

export type RebaseQuoteDraftErrorCode = Exclude<SaveQuoteDraftErrorCode, "invalid"> | "no_active_version";

export type RebaseQuoteDraftResult = { ok: true; revision: number } | { ok: false; errorCode: RebaseQuoteDraftErrorCode };

// AC-11: oferta dla klucza zmieniła się od rozpoczęcia szkicu. "continue" przestawia tylko
// base_quote_id (wysłanie zastąpi aktualną wersję), "restart" nadpisuje szkic danymi aktualnej
// oferty. Znany numer wersji jak przy zapisie (AC-21), więc nowszy szkic z innego okna zostaje.
export async function rebaseQuoteDraft(input: RebaseQuoteDraftInput): Promise<RebaseQuoteDraftResult> {
  const parsed = rebaseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errorCode: "no_access" };
  const data = parsed.data;
  const actor = await loadProducer();
  if (!actor) return { ok: false, errorCode: "no_access" };
  const { producerId, userId } = actor;
  const target = targetOf(data);

  try {
    const access = await checkQuoteTargetAccess(producerId, target);
    if (!access.ok) return { ok: false, errorCode: access.code };
    const active = (await getOwnActiveQuotesForForm(producerId, target)).find(
      (quote) => quoteVariantKey(quote.variantLabel) === data.variantKey,
    );
    if (!active) return { ok: false, errorCode: "no_active_version" };

    const keyMatch = draftKeySql(target, producerId, data.variantKey);
    const restart =
      data.mode === "restart"
        ? sql`"payload" = ${JSON.stringify(formValuesToDraftPayload(active.initialValues, false))}::jsonb, "last_step" = 1,`
        : sql``;
    const updated = await db.execute<{ revision: number }>(sql`
      UPDATE "project_quote_draft"
      SET ${restart} "base_quote_id" = ${active.id}, "revision" = "revision" + 1, "updated_at" = now(), "updated_by_user_id" = ${userId}
      WHERE ${keyMatch} AND "revision" = ${data.knownRevision}
        AND ${openForQuotesSql(target)} AND NOT ${ownPublishedQuoteSql(target, producerId)}
      RETURNING "revision"
    `);
    if (updated.rows[0]) return { ok: true, revision: Number(updated.rows[0].revision) };

    const current = await db.execute<{ revision: number }>(sql`SELECT "revision" FROM "project_quote_draft" WHERE ${keyMatch}`);
    if (!current.rows[0]) return { ok: false, errorCode: "gone" };
    if (Number(current.rows[0].revision) !== data.knownRevision) return { ok: false, errorCode: "conflict" };
    const recheck = await checkQuoteTargetAccess(producerId, target);
    return { ok: false, errorCode: recheck.ok ? "conflict" : recheck.code };
  } catch (error) {
    captureError(error, { path: "rebaseQuoteDraft", userId });
    return { ok: false, errorCode: "error" };
  }
}

const wizardEventSchema = z.object({
  source: z.enum(["project_request", "bulk_product_inquiry"]),
  isRevision: z.boolean(),
  // Brak kroku to pierwsze otwarcie kreatora bez szkicu.
  step: z.number().int().min(1).max(5).optional(),
});

// AC-28: zdarzenia kreatora idą z serwera, bo analityka w przeglądarce działa tylko na stronach
// klienta. Bez identyfikatorów, kwot i treści.
export async function trackQuoteWizardEvent(input: z.input<typeof wizardEventSchema>): Promise<void> {
  const parsed = wizardEventSchema.safeParse(input);
  if (!parsed.success) return;
  const session = await auth();
  if (!session || session.user.role !== "producer") return;
  const { source, isRevision, step } = parsed.data;
  if (step === undefined) trackEvent("quote_wizard_started", { source, isRevision }, session.user.id);
  else trackEvent("quote_wizard_step_viewed", { source, isRevision, step }, session.user.id);
}
