"use server";

import { randomUUID } from "node:crypto";
import { inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { product, projectRequest, projectRequestGroup } from "@/lib/db/schema";
import { resolveProductDocumentPhotos } from "@/lib/data/projects";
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
import { computeTrustSignal, isBulkRequestEmailLimitError, normalizeContactEmail } from "@/lib/project-request-specs";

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
  errorCode?: "validation" | "email_limit" | "generic";
  // Polski tekst zapasowy; interfejs tłumaczy kod błędu.
  error?: string;
  // AC-17: przy email_limit, ile pozycji można teraz wysłać (nie mniej niż 0).
  remaining?: number;
}

const GENERIC_ERROR = "Nie udało się wysłać zapytania. Spróbuj ponownie.";

interface InspirationSnapshot {
  id: string;
  name: string | null;
  family: (typeof product.$inferSelect)["family"];
  imageUrl: string | null;
}

// AC-15: nazwa, rodzina i okładka inspiracji czytane z bazy po id (zaufane źródło), nie z
// przeglądarki. Okładka tak samo jak na karcie ściany: zdjęcie z document, inaczej
// product.cover_image_url. Produkt usunięty z bazy po prostu nie trafia do mapy.
async function loadInspirations(productIds: string[]): Promise<Map<string, InspirationSnapshot>> {
  if (productIds.length === 0) return new Map();
  const [rows, photos] = await Promise.all([
    db
      .select({ id: product.id, name: product.name, family: product.family, coverImageUrl: product.coverImageUrl })
      .from(product)
      .where(inArray(product.id, productIds)),
    resolveProductDocumentPhotos(productIds),
  ]);
  return new Map(
    rows.map((row) => [
      row.id,
      {
        id: row.id,
        name: row.name?.trim() ? row.name.trim() : null,
        family: row.family,
        imageUrl: photos.get(row.id)?.coverUrl ?? (row.coverImageUrl?.trim() ? row.coverImageUrl.trim() : null),
      },
    ]),
  );
}

// Ta sama reguła liczenia co wyzwalacz enforce_bulk_request_email_limit (drizzle/0079), tylko
// do komunikatu AC-17 po odrzuceniu wysyłki.
async function countActiveRequestsForEmail(contactEmail: string): Promise<number> {
  const result = await db.execute<{ count: string }>(sql`
    SELECT count(*)::text AS count FROM (
      SELECT id FROM "project_request" WHERE "contact_email" = ${contactEmail} AND NOT "is_platform_owned" AND "status" IN ('open', 'quoted', 'published')
      UNION ALL
      SELECT id FROM "bulk_product_inquiry" WHERE "contact_email" = ${contactEmail} AND "status" IN ('open', 'quoted', 'published')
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
  let requests: Array<{ id: string; positionIndex: number; deadlineAt: Date }>;
  let prepared: Array<{
    id: string;
    family: InspirationSnapshot["family"];
    unitCount: number;
    name: string | null;
    imageUrl: string | null;
    isOwnProject: boolean;
  }>;

  try {
    const [clientId, inspirations] = await Promise.all([
      resolveSignedInClientId(contactEmail),
      loadInspirations([
        ...new Set(positions.map((position) => position.inspirationProductId).filter((id): id is string => Boolean(id))),
      ]),
    ]);

    groupId = randomUUID();
    prepared = positions.map((position) => {
      const inspiration = position.inspirationProductId ? inspirations.get(position.inspirationProductId) : undefined;
      const isOwnProject = !position.inspirationProductId;
      return {
        id: randomUUID(),
        family: inspiration?.family ?? position.family,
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
      floorAreaM2Min: general.floorAreaM2Min ?? null,
      floorAreaM2Max: general.floorAreaM2Max ?? null,
      completionStandard: general.completionStandard ?? null,
      extrasNote: general.extrasNote ?? null,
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
          contactName: contact.contactName,
          contactEmail,
          contactPhone,
          countryCode: general.countryCode,
          locationDetail: general.locationDetail ?? null,
          projectType: general.projectType,
          families: [row.family],
          unitCount: position.unitCount,
          ...mergePositionWithGeneral(general, position),
          extrasNote: general.extrasNote ?? null,
          ...intendedUseColumns(general),
          trustSignal: computeTrustSignal(contactEmail, contactPhone),
          contactLocale: locale,
          inspirationProductId: inspiration ? inspiration.id : null,
          inspirationName: row.name,
          inspirationImageUrl: row.imageUrl,
          positionNote: position.note ?? null,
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
      positions: positionsForMail.map((position, index) => ({ ...position, matchedProducerCount: matchedCounts[index] })),
    });
  } catch (error) {
    captureError(error, { path: "submitProjectRequestGroup:notifyTeam" });
  }
  try {
    await notifyProducersOfNewGroup({ groupId, countryCode: general.countryCode, deadlineAt, positions: positionsForMail });
  } catch (error) {
    captureError(error, { path: "submitProjectRequestGroup:notifyProducers" });
  }
  try {
    await notifyClientOfGroupReceived({
      groupId,
      email: contactEmail,
      name: contact.contactName,
      locale,
      countryCode: general.countryCode,
      deadlineAt,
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
    requests: requests.map(({ id, positionIndex }) => ({ id, positionIndex })),
    groupUploadToken: issueUploadToken("group", groupId, GROUP_UPLOAD_TOKEN_TTL_MS),
    uploadTokens,
  };
}
