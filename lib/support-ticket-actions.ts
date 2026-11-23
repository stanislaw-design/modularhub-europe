"use server";

import { createHmac, randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { notifySupportTeamOfTicket, sendSupportTicketConfirmation } from "@/lib/notifications/support-ticket";
import { captureError, trackEvent } from "@/lib/observability";
import { safeInternalPath } from "@/lib/safe-internal-path";
import { detectImageMimeType } from "@/lib/storage/document-validation";
import {
  createIntent,
  discardIntentObject,
  loadIntent,
  pendingForTarget,
  rejectIntent,
  supersedeSameUpload,
  UPLOAD_URL_TTL_SECONDS,
} from "@/lib/storage/direct-upload";
import {
  buildSignedUploadUrl,
  copyPrivateObject,
  headPrivateObject,
  PrivateObjectTooLargeError,
  readPrivateObjectBytes,
} from "@/lib/storage/private-r2-client";
import {
  CATEGORIES_BY_ACTOR,
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  ERROR_ID_MAX,
  PAGE_PATH_MAX,
  RATE_LIMITS,
  SCREENSHOT_MAX_BYTES,
  SCREENSHOT_MAX_COUNT,
  SCREENSHOT_MIME_TYPES,
  SCREENSHOT_WINDOW_MS,
  SUPPORT_LOCALES,
  supportReference,
  USER_AGENT_MAX,
  type CreateSupportTicketErrorCode,
  type SupportActorKind,
  type SupportAttachmentErrorCode,
  type SupportCategory,
} from "@/lib/support-ticket-specs";

// Spec 0087 część D: zgłoszenia problemów z Pomocy. Zgłoszenie zapisuje się zanim pójdzie
// jakikolwiek mail (AC-19); zrzuty ekranu dochodzą potem ścieżką bezpośredniego wgrywania
// (spec 0085), tylko od autora zgłoszenia (AC-20).

export interface CreateSupportTicketInput {
  category: string;
  description: string;
  from?: string;
  errorId?: string;
  // Tylko gość (bez sesji). Zalogowanemu adres bierzemy z konta.
  email?: string;
  // Pułapka na boty: prawdziwy użytkownik nie widzi tego pola.
  website?: string;
  locale: string;
  // Ile zrzutów formularz zamierza dołączyć; tylko do zdarzenia analitycznego.
  plannedScreenshots?: number;
}

export type CreateSupportTicketResult =
  | { ok: true; ticketId: string; reference: string }
  | {
      ok: false;
      errorCode: CreateSupportTicketErrorCode;
      fieldErrors?: Partial<Record<"category" | "description" | "email", "required" | "invalid" | "too_short" | "too_long">>;
    };

const ERROR_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

interface Actor {
  kind: SupportActorKind;
  userId: string | null;
}

// Sesja producenta albo klienta to zalogowany autor. Admin i brak sesji wypełniają formularz jak gość.
async function resolveActor(): Promise<Actor> {
  const session = await auth();
  const role = session?.user.role;
  if (session && (role === "producer" || role === "client")) return { kind: role, userId: session.user.id };
  return { kind: "guest", userId: null };
}

// Adres IP z nagłówka ustawianego przez Vercel, nie z pierwszego wpisu `x-forwarded-for`, który
// klient może podrobić (AC-21). Zapisujemy wyłącznie HMAC, nigdy surowy adres.
function hashIp(headerList: Headers): string | null {
  const ip = headerList.get("x-real-ip") ?? headerList.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  const secret = process.env.AUTH_SECRET;
  if (!ip || !secret) return null;
  return createHmac("sha256", secret).update(ip).digest("hex");
}

function truncate(value: string | null | undefined, max: number): string | null {
  if (!value) return null;
  return value.length > max ? value.slice(0, max) : value;
}

export async function createSupportTicket(input: CreateSupportTicketInput): Promise<CreateSupportTicketResult> {
  try {
    const actor = await resolveActor();
    const locale = (SUPPORT_LOCALES as readonly string[]).includes(input?.locale) ? input.locale : "pl";

    // Pułapka: odpowiedź wygląda na sukces, nic się nie zapisuje i nic nie wychodzi.
    if (typeof input?.website === "string" && input.website.trim() !== "") {
      const fakeId = randomUUID();
      return { ok: true, ticketId: fakeId, reference: supportReference(fakeId) };
    }

    const fieldErrors: NonNullable<Extract<CreateSupportTicketResult, { ok: false }>["fieldErrors"]> = {};
    const allowed = CATEGORIES_BY_ACTOR[actor.kind];
    const category = (allowed as readonly string[]).includes(input?.category) ? (input.category as SupportCategory) : null;
    if (!category) fieldErrors.category = input?.category ? "invalid" : "required";

    const description = typeof input?.description === "string" ? input.description.trim() : "";
    if (description.length === 0) fieldErrors.description = "required";
    else if (description.length < DESCRIPTION_MIN) fieldErrors.description = "too_short";
    else if (description.length > DESCRIPTION_MAX) fieldErrors.description = "too_long";

    let contactEmail: string | null = null;
    if (actor.kind === "guest") {
      const parsed = z.email().safeParse(typeof input?.email === "string" ? input.email.trim().toLowerCase() : "");
      if (!input?.email?.trim()) fieldErrors.email = "required";
      else if (!parsed.success) fieldErrors.email = "invalid";
      else contactEmail = parsed.data;
    } else {
      const [row] = await db.select({ email: users.email }).from(users).where(eq(users.id, actor.userId!));
      contactEmail = row?.email ?? null;
      if (!contactEmail) return { ok: false, errorCode: "generic" };
    }

    if (Object.keys(fieldErrors).length > 0 || !category || !contactEmail) {
      return { ok: false, errorCode: "invalid", fieldErrors };
    }

    const pagePath = truncateToNull(safeInternalPath(input.from, { stripQuery: true }), PAGE_PATH_MAX);
    const errorId =
      typeof input.errorId === "string" && input.errorId.length <= ERROR_ID_MAX && ERROR_ID_PATTERN.test(input.errorId)
        ? input.errorId
        : null;
    const headerList = await headers();
    const userAgent = truncate(headerList.get("user-agent"), USER_AGENT_MAX);
    const ipHash = actor.kind === "guest" ? hashIp(headerList) : null;

    const id = randomUUID();
    const reference = supportReference(id);

    // Zapis i limity w jednym poleceniu: wiersz powstaje tylko, gdy żaden limit z ostatniej godziny
    // nie jest wyczerpany, więc dwa równoległe żądania nie omijają sprawdzenia osobnym odczytem.
    const limitCondition =
      actor.kind === "guest"
        ? sql`
            (SELECT count(*) FROM "support_ticket" WHERE "actor_kind" = 'guest' AND "contact_email" = ${contactEmail}
              AND "created_at" > now() - interval '1 hour') < ${RATE_LIMITS.guestPerEmail}
            AND (${ipHash}::text IS NULL OR (SELECT count(*) FROM "support_ticket" WHERE "ip_hash" = ${ipHash}
              AND "created_at" > now() - interval '1 hour') < ${RATE_LIMITS.guestPerIp})
            AND (SELECT count(*) FROM "support_ticket" WHERE "actor_kind" = 'guest'
              AND "created_at" > now() - interval '1 hour') < ${RATE_LIMITS.guestTotal}`
        : sql`
            (SELECT count(*) FROM "support_ticket" WHERE "user_id" = ${actor.userId}
              AND "created_at" > now() - interval '1 hour') < ${RATE_LIMITS.userPerAccount}`;

    const inserted = await db.execute<{ id: string }>(sql`
      INSERT INTO "support_ticket" (
        "id", "reference", "user_id", "actor_kind", "contact_email", "category", "description",
        "page_path", "error_id", "user_agent", "locale", "ip_hash"
      )
      SELECT ${id}::uuid, ${reference}, ${actor.userId}, ${actor.kind}, ${contactEmail}, ${category}, ${description},
        ${pagePath}, ${errorId}, ${userAgent}, ${locale}, ${ipHash}
      WHERE ${limitCondition}
      RETURNING "id"
    `);
    if ((inserted.rows?.length ?? 0) === 0) return { ok: false, errorCode: "rate_limited" };

    const ticketForEmail = {
      id,
      reference,
      actorKind: actor.kind,
      contactEmail,
      category,
      description,
      pagePath,
      errorId,
      userAgent,
      locale,
      userId: actor.userId,
    };
    await Promise.all([sendSupportTicketConfirmation(ticketForEmail), notifySupportTeamOfTicket(ticketForEmail)]);

    trackEvent(
      "support_ticket_submitted",
      {
        role: actor.kind,
        category,
        hasScreenshot: actor.kind !== "guest" && (input.plannedScreenshots ?? 0) > 0,
      },
      actor.userId ?? id,
    );

    return { ok: true, ticketId: id, reference };
  } catch (error) {
    captureError(error, { path: "createSupportTicket" });
    return { ok: false, errorCode: "generic" };
  }
}

function truncateToNull(value: string | undefined, max: number): string | null {
  if (!value || value.length > max) return null;
  return value;
}

// ---------------------------------------------------------------------------
// Zrzuty ekranu (AC-20)
// ---------------------------------------------------------------------------

export interface SupportAttachmentDeclaration {
  fileName: string;
  mimeType: string;
  size: number;
}

export type RequestSupportAttachmentUploadResult =
  | { ok: true; intentId: string; uploadUrl: string; mimeType: string }
  | { ok: false; errorCode: SupportAttachmentErrorCode };

const uuidSchema = z.uuid();

interface OwnedTicket {
  id: string;
  expired: boolean;
}

// Zgłoszenie, którego autorem jest zalogowana osoba; `expired`, gdy minęła godzina od utworzenia.
async function loadOwnedTicket(ticketId: string, userId: string): Promise<OwnedTicket | null> {
  const result = await db.execute<{ id: string; expired: boolean }>(sql`
    SELECT "id", ("created_at" <= now() - make_interval(secs => ${SCREENSHOT_WINDOW_MS / 1000})) AS expired
    FROM "support_ticket" WHERE "id" = ${ticketId} AND "user_id" = ${userId}
  `);
  const row = result.rows[0];
  return row ? { id: row.id, expired: row.expired } : null;
}

async function storedAttachmentCount(ticketId: string): Promise<number> {
  const result = await db.execute<{ count: string }>(sql`
    SELECT count(*)::text AS count FROM "support_ticket_attachment" WHERE "ticket_id" = ${ticketId}
  `);
  return Number(result.rows[0]?.count ?? 0);
}

function sanitizeFileName(name: string): string {
  const cleaned = name.replace(/[\u0000-\u001f\u007f/\\]/g, "_").trim();
  return (cleaned || "zrzut").slice(0, 120);
}

function extensionFor(mimeType: string): string {
  return mimeType === "image/png" ? ".png" : mimeType === "image/webp" ? ".webp" : ".jpg";
}

async function requireAuthor(): Promise<{ kind: "producer" | "client"; userId: string } | null> {
  const session = await auth();
  const role = session?.user.role;
  if (!session || (role !== "producer" && role !== "client")) return null;
  return { kind: role, userId: session.user.id };
}

export async function requestSupportAttachmentUpload(
  ticketId: string,
  declaration: SupportAttachmentDeclaration,
): Promise<RequestSupportAttachmentUploadResult> {
  if (!uuidSchema.safeParse(ticketId).success) return { ok: false, errorCode: "no_access" };
  try {
    const author = await requireAuthor();
    if (!author) return { ok: false, errorCode: "no_access" };
    const ticket = await loadOwnedTicket(ticketId, author.userId);
    if (!ticket) return { ok: false, errorCode: "no_access" };
    if (ticket.expired) return { ok: false, errorCode: "expired" };

    const mimeType = declaration?.mimeType;
    const size = Number(declaration?.size);
    if (!(SCREENSHOT_MIME_TYPES as readonly string[]).includes(mimeType)) return { ok: false, errorCode: "invalid_type" };
    if (!Number.isInteger(size) || size < 1) return { ok: false, errorCode: "invalid_type" };
    if (size > SCREENSHOT_MAX_BYTES) return { ok: false, errorCode: "too_large" };

    const intentInput = {
      purpose: "support_attachment" as const,
      target: { supportTicketId: ticket.id },
      actorKind: author.kind,
      actorUserId: author.userId,
      mimeType,
      declaredSizeBytes: size,
      filename: sanitizeFileName(String(declaration.fileName ?? "")),
      consentConfirmed: false,
    };
    await supersedeSameUpload(intentInput);

    const [stored, pending] = await Promise.all([storedAttachmentCount(ticket.id), pendingForTarget(intentInput.target)]);
    if (stored + pending.count + 1 > SCREENSHOT_MAX_COUNT) return { ok: false, errorCode: "limit_count" };

    const intent = await createIntent(intentInput);
    let uploadUrl: string;
    try {
      uploadUrl = await buildSignedUploadUrl(intent.r2Key, UPLOAD_URL_TTL_SECONDS, mimeType, size);
    } catch (error) {
      captureError(error, { path: "requestSupportAttachmentUpload:sign" });
      await rejectIntent({ id: intent.id, r2Key: intent.r2Key });
      return { ok: false, errorCode: "storage_failed" };
    }
    return { ok: true, intentId: intent.id, uploadUrl, mimeType };
  } catch (error) {
    captureError(error, { path: "requestSupportAttachmentUpload" });
    return { ok: false, errorCode: "generic" };
  }
}

export type ConfirmSupportAttachmentResult = { ok: true } | { ok: false; errorCode: SupportAttachmentErrorCode };

// Stała kolejność jak w spec 0085: uprawnienia, HEAD, zawartość (sygnatura obrazu), kopia na
// klucz ostateczny, a na końcu jedno polecenie SQL zużywa zamiar i wstawia wiersz, tylko gdy
// zgłoszenie ma mniej niż 3 zrzuty.
export async function confirmSupportAttachment(intentId: string): Promise<ConfirmSupportAttachmentResult> {
  if (!uuidSchema.safeParse(intentId).success) return { ok: false, errorCode: "no_access" };
  try {
    const author = await requireAuthor();
    if (!author) return { ok: false, errorCode: "no_access" };
    const intent = await loadIntent(intentId);
    if (
      !intent ||
      intent.purpose !== "support_attachment" ||
      !intent.supportTicketId ||
      intent.consumedAt ||
      intent.purgedAt ||
      intent.actorUserId !== author.userId
    ) {
      return { ok: false, errorCode: "no_access" };
    }
    const ticket = await loadOwnedTicket(intent.supportTicketId, author.userId);
    if (!ticket) return { ok: false, errorCode: "no_access" };
    if (intent.expired) return { ok: false, errorCode: "expired" };

    const head = await headPrivateObject(intent.r2Key);
    if (!head) return { ok: false, errorCode: "not_uploaded" };
    if (head.size !== intent.declaredSizeBytes || head.size > SCREENSHOT_MAX_BYTES) {
      await rejectIntent(intent);
      return { ok: false, errorCode: "file_rejected" };
    }

    let bytes: Buffer;
    let etag: string | null;
    try {
      ({ bytes, etag } = await readPrivateObjectBytes(intent.r2Key, intent.declaredSizeBytes));
    } catch (error) {
      if (error instanceof PrivateObjectTooLargeError) {
        await rejectIntent(intent);
        return { ok: false, errorCode: "file_rejected" };
      }
      throw error;
    }
    const detected = detectImageMimeType(bytes);
    if (bytes.byteLength !== intent.declaredSizeBytes || !detected || detected !== intent.mimeType) {
      await rejectIntent(intent);
      return { ok: false, errorCode: "file_rejected" };
    }

    const finalKey = `support/${ticket.id}/${randomUUID()}${extensionFor(detected)}`;
    try {
      await copyPrivateObject(intent.r2Key, finalKey, etag, detected);
    } catch (error) {
      captureError(error, { path: "confirmSupportAttachment:copy" });
      return { ok: false, errorCode: "storage_failed" };
    }

    const result = await db.execute<{ id: string }>(sql`
      WITH c AS (
        UPDATE "upload_intent" SET "consumed_at" = now()
        WHERE "id" = ${intent.id} AND "consumed_at" IS NULL AND "expires_at" > now()
          AND (SELECT count(*) FROM "support_ticket_attachment" WHERE "ticket_id" = ${ticket.id}) < ${SCREENSHOT_MAX_COUNT}
        RETURNING "id"
      )
      INSERT INTO "support_ticket_attachment" ("ticket_id", "r2_key", "file_name", "mime_type", "size_bytes")
      SELECT ${ticket.id}::uuid, ${finalKey}, ${intent.filename}, ${detected}, ${bytes.byteLength} FROM c
      RETURNING "id"
    `);
    if ((result.rows?.length ?? 0) === 0) {
      await discardIntentObject({ r2Key: finalKey });
      const full = (await storedAttachmentCount(ticket.id)) >= SCREENSHOT_MAX_COUNT;
      if (full) await rejectIntent(intent);
      return { ok: false, errorCode: full ? "limit_count" : "expired" };
    }

    await discardIntentObject(intent);
    return { ok: true };
  } catch (error) {
    captureError(error, { path: "confirmSupportAttachment" });
    return { ok: false, errorCode: "generic" };
  }
}
