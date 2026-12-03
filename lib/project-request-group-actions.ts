"use server";

import { randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { auth } from "@/auth";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { projectRequest, projectRequestGroup } from "@/lib/db/schema";
import { readModelSpecs, type ModelSpecs } from "@/lib/project-request-model-specs";
import { resolvePositionSpecs, type PositionSpecsOutcome } from "@/lib/project-request-position-specs";
import { GROUP_UPLOAD_TOKEN_TTL_MS } from "@/lib/inquiry-attachment-specs";
import { intendedUseColumns } from "@/lib/intended-use";
import { notifyClientOfGroupReceived, notifyProducersOfNewGroup, notifyTeamOfNewGroup } from "@/lib/notifications/large-order-group";
import { captureError, trackEvent } from "@/lib/observability";
import {
  groupContactSchema,
  groupGeneralSchema,
  groupPositionSchema,
  mergePositionWithGeneral,
  PROJECT_REQUEST_GROUP_MAX_POSITIONS,
  remainingRequestSlots,
  type GroupContactInput,
  type GroupGeneralInput,
  type GroupPositionInput,
} from "@/lib/project-request-group-specs";
import {
  contactLocaleSchema,
  countMatchedProducers,
  issueUploadToken,
  resolveSignedInClientId,
} from "@/lib/project-request-shared";
import {
  computeTrustSignal,
  isBulkRequestEmailLimitError,
  isProjectRequestGroupFullError,
  normalizeContactEmail,
} from "@/lib/project-request-specs";
import { getClientIdForUser } from "@/lib/db/queries";
import { closeLargeOrder } from "@/lib/large-order-close";
import { notifyClientOfRequestReceived } from "@/lib/notifications/large-order-client";
import { notifyProducersOfNewLargeOrder } from "@/lib/notifications/large-order-producer";
import { notifyTeamOfClientCancelledGroup, notifyTeamOfNewLargeOrder } from "@/lib/notifications/large-order-team";
import { linkRequestsToClientOnLogin } from "@/lib/project-quote-actions";
import { reviewStateForClientId, type ReviewState } from "@/lib/project-request-review-gate";
import { OWNER_ACTIVE_STATUSES,OWNER_ACTIVE_STATUSES_SQL_LIST, PRODUCER_VISIBLE_STATUSES_SQL_LIST } from "@/lib/project-request-statuses";

// Spec 0092 AC-13, AC-14, AC-15, AC-17: wysyłka kreatora. Jedna grupa i N zwykłych zapytań 0070
// w jednym db.batch (neon-http nie ma db.transaction; batch to jedna transakcja, więc błąd
// wyzwalacza w dowolnym wierszu cofa całość). Id nadawane w kodzie, numer pozycji nadaje baza.

const submitProjectRequestGroupSchema = z.object({
  general: groupGeneralSchema,
  positions: z
    .array(groupPositionSchema)
    .min(1, "Dodaj co najmniej jedną pozycję.")
    .max(PROJECT_REQUEST_GROUP_MAX_POSITIONS, `Najwyżej ${PROJECT_REQUEST_GROUP_MAX_POSITIONS} pozycji.`),
  contact: groupContactSchema,
  locale: contactLocaleSchema,
});

export interface SubmitProjectRequestGroupInput {
  general: GroupGeneralInput;
  positions: GroupPositionInput[];
  contact: GroupContactInput;
  locale?: string;
}

export interface SubmitProjectRequestGroupResult {
  ok: boolean;
  groupId?: string;
  // W kolejności pozycji (position_index od 1).
  requests?: Array<{ id: string; positionIndex: number }>;
  // Spec 0092 Rozstrzygnięcia: jeden token na pliki wspólne i po jednym na zapytanie, ważne co
  // najmniej 60 minut. Brak tokenu nie psuje zapytań, tylko wgrywanie.
  groupUploadToken?: string;
  uploadTokens?: Record<number, string>;
  // Spec 0094 AC-5: czy zapytania czekają na zatwierdzenie (pending_review) czy są od razu widoczne
  // dla producentów (published). Ustala serwer z sesji.
  reviewState?: "pending_review" | "published";
  errorCode?: PositionErrorCode | "email_limit" | "generic";
  // Polski tekst zapasowy; interfejs tłumaczy kod błędu.
  error?: string;
  // AC-17: przy email_limit, ile pozycji można teraz wysłać (nie mniej niż 0).
  remaining?: number;
  // Spec 0093 AC-12: która pozycja (od 1, kolejność wysyłki) i który wiersz ma błąd.
  positionIndex?: number;
  field?: string;
}

type PositionErrorCode = "validation" | "subcategory_required" | "position_model_changed";
type ResolvedPosition = Extract<PositionSpecsOutcome, { ok: true }>;

const POSITION_ERRORS: Record<PositionErrorCode, string> = {
  validation: "Sprawdź wartości pozycji.",
  subcategory_required: "Wybierz rodzaj obiektu w pozycji.",
  position_model_changed: "Model w tej pozycji zmienił się w katalogu. Sprawdź pozycję i wyślij ponownie.",
};

// Spec 0093 AC-7, AC-12: rodzina, podkategoria i dokument pól każdej pozycji, z wartościami modelu
// z bazy. Pierwszy błąd odrzuca całą wysyłkę (nic nie powstaje).
function resolvePositions(
  positions: z.output<typeof groupPositionSchema>[],
  inspirations: Map<string, ModelSpecs>,
): { ok: true; resolved: ResolvedPosition[] } | { ok: false; result: SubmitProjectRequestGroupResult } {
  const resolved: ResolvedPosition[] = [];
  for (const [index, position] of positions.entries()) {
    const source = position.inspirationProductId ? inspirations.get(position.inspirationProductId) : undefined;
    const outcome = resolvePositionSpecs(position, source);
    if (!outcome.ok) {
      return {
        ok: false,
        result: {
          ok: false,
          errorCode: outcome.errorCode,
          error: POSITION_ERRORS[outcome.errorCode],
          positionIndex: index + 1,
          field: outcome.field,
        },
      };
    }
    resolved.push(outcome);
  }
  return { ok: true, resolved };
}

// Kolumny podkategorii pasują do rodziny (CHECK w bazie), dokument pól obok.
function positionColumns(outcome: ResolvedPosition) {
  return {
    spaSubcategory: outcome.family === "spa-modulowe" ? (outcome.subcategory as "sauna" | "jacuzzi" | "wellness-combo" | null) : null,
    containerSubcategory:
      outcome.family === "kontenery-modulowe" ? (outcome.subcategory as "mieszkalne" | "gastronomiczne" | "uslugowe" | null) : null,
    positionSpecs: outcome.positionSpecs,
  };
}

const GENERIC_ERROR = "Nie udało się wysłać zapytania. Spróbuj ponownie.";

// Ta sama reguła liczenia co wyzwalacz enforce_bulk_request_email_limit (drizzle/0079), tylko
// do komunikatu AC-17 po odrzuceniu wysyłki.
async function countActiveRequestsForEmail(contactEmail: string): Promise<number> {
  const result = await db.execute<{ count: string }>(sql`
    SELECT count(*)::text AS count FROM (
      SELECT id FROM "project_request" WHERE "contact_email" = ${contactEmail} AND NOT "is_platform_owned" AND "status" IN ${sql.raw(OWNER_ACTIVE_STATUSES_SQL_LIST)}
      UNION ALL
      SELECT id FROM "bulk_product_inquiry" WHERE "contact_email" = ${contactEmail} AND "status" IN ${sql.raw(PRODUCER_VISIBLE_STATUSES_SQL_LIST)}
    ) combined
  `);
  return Number(result.rows[0]?.count ?? 0);
}

export async function submitProjectRequestGroup(input: SubmitProjectRequestGroupInput): Promise<SubmitProjectRequestGroupResult> {
  const parsed = submitProjectRequestGroupSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, errorCode: "validation", error: parsed.error.issues[0]?.message ?? "Sprawdź dane formularza." };
  }
  const { general, positions, contact, locale } = parsed.data;
  const contactEmail = normalizeContactEmail(contact.contactEmail);
  const contactPhone = contact.contactPhone ?? null;

  let groupId: string;
  let reviewState: ReviewState;
  let resolved: ResolvedPosition[];
  let requests: Array<{ id: string; positionIndex: number; deadlineAt: Date }>;
  let prepared: Array<{
    id: string;
    family: ModelSpecs["family"];
    subcategory: string | null;
    unitCount: number;
    name: string | null;
    imageUrl: string | null;
    isOwnProject: boolean;
  }>;

  try {
    const [clientId, inspirations] = await Promise.all([
      resolveSignedInClientId(contactEmail),
      readModelSpecs(positions.map((position) => position.inspirationProductId).filter((id): id is string => Boolean(id))),
    ]);
    // Spec 0094 AC-1: bramka z sesji i B2B klienta, nigdy z danych przeglądarki.
    reviewState = await reviewStateForClientId(clientId);
    const outcomes = resolvePositions(positions, inspirations);
    if (!outcomes.ok) return outcomes.result;
    resolved = outcomes.resolved;

    groupId = randomUUID();
    // Spec 0093 AC-17: ten sam dokument w grupie i w kopii w każdym zapytaniu.
    const siteScope = general.siteScope ?? null;
    prepared = positions.map((position, index) => {
      const inspiration = position.inspirationProductId ? inspirations.get(position.inspirationProductId) : undefined;
      const isOwnProject = !position.inspirationProductId;
      return {
        id: randomUUID(),
        family: resolved[index].family,
        subcategory: resolved[index].subcategory,
        unitCount: position.unitCount,
        // AC-15: produkt w bazie daje nazwę i okładkę; produkt usunięty daje nazwę z przeglądarki i bez zdjęcia.
        name: isOwnProject ? null : (inspiration?.name ?? position.fallbackName ?? null),
        imageUrl: inspiration?.imageUrl ?? null,
        isOwnProject,
      };
    });

    const groupInsert = db.insert(projectRequestGroup).values({
      id: groupId,
      contactName: contact.contactName,
      contactEmail,
      contactPhone,
      contactLocale: locale,
      countryCode: general.countryCode,
      locationDetail: general.locationDetail ?? null,
      projectType: general.projectType,
      startWindowFrom: general.startWindowFrom ?? null,
      startWindowTo: general.startWindowTo ?? null,
      deliveryWindowFrom: general.deliveryWindowFrom ?? null,
      deliveryWindowTo: general.deliveryWindowTo ?? null,
      ...intendedUseColumns(general),
      // Spec 0093 AC-5: metraż i standard grupy nie są już zapisywane (kolumny zostają, NULL).
      extrasNote: general.extrasNote ?? null,
      siteScope,
    });

    // Kolejność w batchu jest kolejnością pozycji: wyzwalacz nadaje position_index po kolei.
    const requestInserts = positions.map((position, index) => {
      const row = prepared[index];
      const inspiration = position.inspirationProductId ? inspirations.get(position.inspirationProductId) : undefined;
      return db
        .insert(projectRequest)
        .values({
          id: row.id,
          clientId,
          groupId,
          status: reviewState,
          heldForReview: reviewState === "pending_review",
          contactName: contact.contactName,
          contactEmail,
          contactPhone,
          countryCode: general.countryCode,
          locationDetail: general.locationDetail ?? null,
          projectType: general.projectType,
          families: [row.family],
          unitCount: position.unitCount,
          ...mergePositionWithGeneral(general, position, row.family),
          extrasNote: general.extrasNote ?? null,
          ...intendedUseColumns(general),
          trustSignal: computeTrustSignal(contactEmail, contactPhone),
          contactLocale: locale,
          inspirationProductId: inspiration ? inspiration.id : null,
          inspirationName: row.name,
          inspirationImageUrl: row.imageUrl,
          positionNote: position.note ?? null,
          ...positionColumns(resolved[index]),
          siteScope,
        })
        .returning({ id: projectRequest.id, positionIndex: projectRequest.positionIndex, deadlineAt: projectRequest.deadlineAt });
    });

    const [, ...inserted] = await db.batch([groupInsert, ...requestInserts]);
    requests = inserted
      .map(([row]) => ({ id: row.id, positionIndex: row.positionIndex ?? 0, deadlineAt: row.deadlineAt }))
      .sort((a, b) => a.positionIndex - b.positionIndex);
  } catch (error) {
    if (isBulkRequestEmailLimitError(error)) {
      let remaining = 0;
      try {
        remaining = remainingRequestSlots(await countActiveRequestsForEmail(contactEmail));
      } catch (countError) {
        captureError(countError, { path: "submitProjectRequestGroup:remaining" });
      }
      return {
        ok: false,
        errorCode: "email_limit",
        remaining,
        error: `Możesz teraz wysłać jeszcze ${remaining} pozycji. Usuń nadmiarowe albo zamknij starsze zapytania w panelu.`,
      };
    }
    captureError(error, { path: "submitProjectRequestGroup" });
    return { ok: false, errorCode: "generic", error: GENERIC_ERROR };
  }

  // Od tego miejsca grupa i zapytania istnieją: nic poniżej nie zmienia wyniku dla inwestora.
  const byId = new Map(prepared.map((row) => [row.id, row]));
  const positionsForMail = requests.map((request) => {
    const row = byId.get(request.id)!;
    return {
      requestId: request.id,
      positionIndex: request.positionIndex,
      name: row.name,
      imageUrl: row.imageUrl,
      unitCount: row.unitCount,
      family: row.family,
    };
  });
  const deadlineAt = requests[0]?.deadlineAt ?? new Date();
  const families = [...new Set(prepared.map((row) => row.family))];

  for (const request of requests) {
    trackEvent(
      "project_request_submitted",
      { countryCode: general.countryCode, unitCount: byId.get(request.id)!.unitCount, grouped: true },
      request.id,
    );
  }
  trackEvent(
    "project_request_group_submitted",
    {
      positionCount: requests.length,
      families,
      countryCode: general.countryCode,
      hasOwnProject: prepared.some((row) => row.isOwnProject),
      // Spec 0093 AC-27: podkategorie pozycji bez powtórzeń.
      subcategories: [...new Set(prepared.map((row) => row.subcategory).filter((value): value is string => Boolean(value)))],
      hasSiteScope: Boolean(general.siteScope),
      // Spec 0094 AC-14.
      reviewState: reviewState === "open" ? "published" : "pending_review",
    },
    groupId,
  );

  const matchedCounts = await Promise.all(requests.map((request) => countMatchedProducers(request.id)));

  try {
    await notifyTeamOfNewGroup({
      groupId,
      countryCode: general.countryCode,
      contactLocale: locale,
      deadlineAt,
      reviewState,
      positions: positionsForMail.map((position, index) => ({ ...position, matchedProducerCount: matchedCounts[index] })),
    });
  } catch (error) {
    captureError(error, { path: "submitProjectRequestGroup:notifyTeam" });
  }
  // Spec 0094 AC-5: zapytanie z bramki nie idzie do producentów; mail wychodzi po zatwierdzeniu.
  if (reviewState === "open") {
    try {
      await notifyProducersOfNewGroup({ groupId, countryCode: general.countryCode, deadlineAt, positions: positionsForMail });
    } catch (error) {
      captureError(error, { path: "submitProjectRequestGroup:notifyProducers" });
    }
  }
  try {
    await notifyClientOfGroupReceived({
      groupId,
      email: contactEmail,
      name: contact.contactName,
      locale,
      countryCode: general.countryCode,
      deadlineAt,
      reviewState,
      positions: positionsForMail,
    });
  } catch (error) {
    captureError(error, { path: "submitProjectRequestGroup:notifyClient" });
  }

  const uploadTokens: Record<number, string> = {};
  for (const request of requests) {
    const token = issueUploadToken("request", request.id, GROUP_UPLOAD_TOKEN_TTL_MS);
    if (token) uploadTokens[request.positionIndex] = token;
  }

  return {
    ok: true,
    groupId,
    reviewState: reviewState === "open" ? "published" : "pending_review",
    requests: requests.map(({ id, positionIndex }) => ({ id, positionIndex })),
    groupUploadToken: issueUploadToken("group", groupId, GROUP_UPLOAD_TOKEN_TTL_MS),
    uploadTokens,
  };
}

// ---------------------------------------------------------------------------
// Panel inwestora (spec 0092 kawałek 4): anulowanie całej inwestycji i nowa pozycja.
// Grupa nie ma właściciela; właścicielem jest klient przypisany do jej zapytań (client_id).
// ---------------------------------------------------------------------------

const ACTIVE_STATUSES = OWNER_ACTIVE_STATUSES;

// Zalogowany klient plus dowiązanie zapytań złożonych tym samym adresem bez logowania (jak
// cancelRequest, spec 0037 AC-7). null: brak sesji klienta.
async function resolveGroupClient(): Promise<string | null> {
  const session = await auth();
  if (!session || session.user.role !== "client") return null;
  const clientId = await getClientIdForUser(session.user.id);
  if (!clientId) return null;
  if (session.user.email) await linkRequestsToClientOnLogin(normalizeContactEmail(session.user.email), clientId);
  return clientId;
}

export interface CancelGroupResult {
  ok: boolean;
  errorCode?: "not_found";
  // AC-25: ile aktywnych zapytań grupy zamknęła ta chwila i ile pominęła (już zamknięte,
  // rozstrzygnięte albo przypisane do innego klienta).
  closed?: number;
  skipped?: number;
}

// AC-25: zamyka każde aktywne zapytanie grupy tą samą ścieżką co pojedyncze anulowanie
// (closeLargeOrder z warunkiem właściciela i statusu w SQL, neutralny mail do producentów z
// aktywną ofertą), a zespół dostaje jeden zbiorczy mail zamiast jednego na zapytanie.
export async function cancelGroup(groupId: string): Promise<CancelGroupResult> {
  if (!z.uuid().safeParse(groupId).success) return { ok: false, errorCode: "not_found" };
  try {
    const clientId = await resolveGroupClient();
    if (!clientId) return { ok: false, errorCode: "not_found" };

    const [group] = await db
      .select({ countryCode: projectRequestGroup.countryCode })
      .from(projectRequestGroup)
      .where(eq(projectRequestGroup.id, groupId));
    const requests = await db
      .select({
        id: projectRequest.id,
        clientId: projectRequest.clientId,
        status: projectRequest.status,
        selectedQuoteId: projectRequest.selectedQuoteId,
        positionIndex: projectRequest.positionIndex,
        name: projectRequest.inspirationName,
        unitCount: projectRequest.unitCount,
      })
      .from(projectRequest)
      .where(eq(projectRequest.groupId, groupId))
      .orderBy(asc(projectRequest.positionIndex));
    if (!group || !requests.some((request) => request.clientId === clientId)) return { ok: false, errorCode: "not_found" };

    const closedPositions: Parameters<typeof notifyTeamOfClientCancelledGroup>[0]["closed"] = [];
    let skipped = 0;
    // Kolejno, nie równolegle: każde zamknięcie wysyła własny neutralny mail do producentów.
    for (const request of requests) {
      const own = request.clientId === clientId;
      const active = (ACTIVE_STATUSES as readonly string[]).includes(request.status);
      const closed =
        own && active
          ? await closeLargeOrder({ kind: "request", id: request.id, reason: "client_cancelled", fromStatuses: ACTIVE_STATUSES, clientId })
          : false;
      if (!closed) {
        skipped += 1;
        continue;
      }
      trackEvent("request_cancelled_by_client", { kind: "request", grouped: true }, request.id);
      closedPositions.push({
        id: request.id,
        positionIndex: request.positionIndex ?? 0,
        name: request.name,
        unitCount: request.unitCount,
        wasPublished: request.status === "published",
        hadPendingSelection: request.selectedQuoteId !== null,
      });
    }

    if (closedPositions.length > 0) {
      await notifyTeamOfClientCancelledGroup({ groupId, countryCode: group.countryCode, closed: closedPositions });
    }
    return { ok: true, closed: closedPositions.length, skipped };
  } catch (error) {
    captureError(error, { path: "cancelGroup" });
    return { ok: false, errorCode: "not_found" };
  }
}

export interface OwnGroupOverview {
  countryCode: string;
  locationDetail: string | null;
  projectType: string;
  contactEmail: string;
  positionCount: number;
}

// AC-26: kreator w trybie „Dodaj pozycję” pokazuje informacje ogólne i kontakt inwestycji tylko do
// wglądu. Tylko dla właściciela (klient przypisany do co najmniej jednego zapytania grupy).
export async function getOwnGroupOverview(groupId: string): Promise<OwnGroupOverview | null> {
  if (!z.uuid().safeParse(groupId).success) return null;
  try {
    const clientId = await resolveGroupClient();
    if (!clientId) return null;
    const [group] = await db.select().from(projectRequestGroup).where(eq(projectRequestGroup.id, groupId));
    if (!group) return null;
    const rows = await db
      .select({ clientId: projectRequest.clientId })
      .from(projectRequest)
      .where(eq(projectRequest.groupId, groupId));
    if (!rows.some((row) => row.clientId === clientId)) return null;
    return {
      countryCode: group.countryCode,
      locationDetail: group.locationDetail,
      projectType: group.projectType,
      contactEmail: group.contactEmail,
      positionCount: rows.length,
    };
  } catch (error) {
    captureError(error, { path: "getOwnGroupOverview" });
    return null;
  }
}

const addPositionToGroupSchema = z.object({
  groupId: z.uuid(),
  position: groupPositionSchema,
});

export interface AddPositionToGroupInput {
  groupId: string;
  position: GroupPositionInput;
}

export interface AddPositionToGroupResult {
  ok: boolean;
  requestId?: string;
  positionIndex?: number;
  uploadToken?: string;
  // Spec 0094 AC-12: pozycja dołączona do grupy czekającej na zatwierdzenie też czeka.
  reviewState?: "pending_review" | "published";
  errorCode?: "not_found" | "group_full" | "email_limit" | PositionErrorCode | "generic";
  error?: string;
  // Przy email_limit: ile pozycji można teraz wysłać (AC-17).
  remaining?: number;
  field?: string;
}

// Informacje ogólne grupy z powrotem w kształcie wejścia kreatora, żeby nowa pozycja dziedziczyła
// je tą samą funkcją co przy wysyłce (mergePositionWithGeneral). Metraż i standard zapisane w
// starszych wierszach grupy celowo pomijamy (spec 0093 AC-15): nowa pozycja ich nie dziedziczy.
function groupGeneralFromRow(row: typeof projectRequestGroup.$inferSelect) {
  const value = <T,>(input: T | null): T | undefined => (input === null ? undefined : input);
  return groupGeneralSchema.safeParse({
    countryCode: row.countryCode,
    locationDetail: value(row.locationDetail),
    projectType: row.projectType,
    startWindowFrom: value(row.startWindowFrom),
    startWindowTo: value(row.startWindowTo),
    deliveryWindowFrom: value(row.deliveryWindowFrom),
    deliveryWindowTo: value(row.deliveryWindowTo),
    intendedUse: value(row.intendedUse),
    intendedUseMonths: value(row.intendedUseMonths),
    extrasNote: value(row.extrasNote),
  });
}

// AC-26: nowe zapytanie w istniejącej grupie z kopią jej danych, kontaktem grupy, client_id
// właściciela i własnym terminem 14 dni. Numer pozycji i limit 10 nadaje wyzwalacz w bazie
// (project_request_group_full), limit 15 aktywnych zapytań na e mail też. Maile jak przy
// pojedynczym zapytaniu.
export async function addPositionToGroup(input: AddPositionToGroupInput): Promise<AddPositionToGroupResult> {
  if (!z.uuid().safeParse(input?.groupId).success) return { ok: false, errorCode: "not_found" };
  const parsed = addPositionToGroupSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, errorCode: "validation", error: parsed.error.issues[0]?.message ?? "Sprawdź dane pozycji." };
  }
  const { groupId, position } = parsed.data;

  let clientId: string | null;
  let group: typeof projectRequestGroup.$inferSelect | undefined;
  try {
    clientId = await resolveGroupClient();
    if (!clientId) return { ok: false, errorCode: "not_found" };
    [group] = await db.select().from(projectRequestGroup).where(eq(projectRequestGroup.id, groupId));
    const [owned] = await db
      .select({ id: projectRequest.id })
      .from(projectRequest)
      .where(and(eq(projectRequest.groupId, groupId), eq(projectRequest.clientId, clientId)))
      .limit(1);
    if (!group || !owned) return { ok: false, errorCode: "not_found" };
  } catch (error) {
    captureError(error, { path: "addPositionToGroup:load" });
    return { ok: false, errorCode: "generic", error: GENERIC_ERROR };
  }

  const general = groupGeneralFromRow(group);
  if (!general.success) {
    captureError(new Error("Dane grupy nie przechodzą schematu informacji ogólnych."), { path: "addPositionToGroup:general" });
    return { ok: false, errorCode: "generic", error: GENERIC_ERROR };
  }

  let inserted: { id: string; positionIndex: number | null; deadlineAt: Date; status: string };
  try {
    const inspirations = await readModelSpecs(position.inspirationProductId ? [position.inspirationProductId] : []);
    const inspiration = position.inspirationProductId ? inspirations.get(position.inspirationProductId) : undefined;
    const isOwnProject = !position.inspirationProductId;
    const outcome = resolvePositionSpecs(position, inspiration);
    if (!outcome.ok) return { ok: false, errorCode: outcome.errorCode, error: POSITION_ERRORS[outcome.errorCode], field: outcome.field };
    const family = outcome.family;
    [inserted] = await db
      .insert(projectRequest)
      .values({
        clientId,
        groupId,
        contactName: group.contactName,
        contactEmail: group.contactEmail,
        contactPhone: group.contactPhone,
        countryCode: group.countryCode,
        locationDetail: group.locationDetail,
        projectType: group.projectType,
        families: [family],
        unitCount: position.unitCount,
        ...mergePositionWithGeneral(general.data, position, family),
        extrasNote: group.extrasNote,
        ...intendedUseColumns(general.data),
        trustSignal: computeTrustSignal(group.contactEmail, group.contactPhone),
        contactLocale: group.contactLocale,
        inspirationProductId: inspiration ? inspiration.id : null,
        inspirationName: isOwnProject ? null : (inspiration?.name ?? position.fallbackName ?? null),
        inspirationImageUrl: inspiration?.imageUrl ?? null,
        positionNote: position.note ?? null,
        ...positionColumns(outcome),
        // Spec 0093 AC-17: kopia „Zakresu i terenu” grupy; pozycja nie ma własnego nadpisania.
        siteScope: group.siteScope ?? null,
      })
      .returning({
        id: projectRequest.id,
        positionIndex: projectRequest.positionIndex,
        deadlineAt: projectRequest.deadlineAt,
        status: projectRequest.status,
      });
  } catch (error) {
    if (isProjectRequestGroupFullError(error)) {
      return { ok: false, errorCode: "group_full", error: `Inwestycja ma już ${PROJECT_REQUEST_GROUP_MAX_POSITIONS} pozycji.` };
    }
    if (isBulkRequestEmailLimitError(error)) {
      let remaining = 0;
      try {
        remaining = remainingRequestSlots(await countActiveRequestsForEmail(group.contactEmail));
      } catch (countError) {
        captureError(countError, { path: "addPositionToGroup:remaining" });
      }
      return {
        ok: false,
        errorCode: "email_limit",
        remaining,
        error: `Możesz teraz wysłać jeszcze ${remaining} pozycji. Usuń nadmiarowe albo zamknij starsze zapytania w panelu.`,
      };
    }
    captureError(error, { path: "addPositionToGroup" });
    return { ok: false, errorCode: "generic", error: GENERIC_ERROR };
  }

  // Zapytanie istnieje: maile i zdarzenie nie zmieniają wyniku dla inwestora.
  trackEvent(
    "project_request_submitted",
    { countryCode: group.countryCode, unitCount: position.unitCount, grouped: true },
    inserted.id,
  );
  try {
    await notifyTeamOfNewLargeOrder({
      kind: "request",
      id: inserted.id,
      countryCode: group.countryCode,
      unitCount: position.unitCount,
      deadlineAt: inserted.deadlineAt,
      contactLocale: group.contactLocale,
      matchedProducerCount: await countMatchedProducers(inserted.id),
    });
  } catch (error) {
    captureError(error, { path: "addPositionToGroup:notifyTeam" });
  }
  // Spec 0094 AC-12: pozycja dołączona do grupy czekającej na zatwierdzenie dziedziczy ten stan
  // (wyzwalacz w bazie), więc bez maili do producentów i bez terminu ofert dla inwestora.
  const heldByGate = inserted.status === "pending_review";
  if (!heldByGate) {
    try {
      await notifyProducersOfNewLargeOrder({ kind: "request", id: inserted.id });
    } catch (error) {
      captureError(error, { path: "addPositionToGroup:notifyProducers" });
    }
  }
  try {
    if (!heldByGate) await notifyClientOfRequestReceived({
      kind: "request",
      id: inserted.id,
      email: group.contactEmail,
      name: group.contactName,
      locale: group.contactLocale,
      countryCode: group.countryCode,
      unitCount: position.unitCount,
      deadlineAt: inserted.deadlineAt,
    });
  } catch (error) {
    captureError(error, { path: "addPositionToGroup:notifyClient" });
  }

  return {
    ok: true,
    requestId: inserted.id,
    reviewState: heldByGate ? "pending_review" : "published",
    positionIndex: inserted.positionIndex ?? undefined,
    uploadToken: issueUploadToken("request", inserted.id, GROUP_UPLOAD_TOKEN_TTL_MS),
  };
}
