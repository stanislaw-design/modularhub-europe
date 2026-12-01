import { and, asc, desc, eq, inArray, isNotNull, isNull, sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { producerMatchesProjectRequestSql } from "@/lib/db/project-request-matching";
import {
  bulkProductInquiry,
  country,
  inquiry,
  inquiryItem,
  producer,
  producerCertification,
  product,
  projectQuote,
  projectRequest,
  projectRequestView,
} from "@/lib/db/schema";
import { getProducerVolumeVerificationStatus } from "@/lib/db/queries";
import { PRODUCER_VISIBLE_STATUSES } from "@/lib/project-request-statuses";

// Spec 0074 (redesign panelu producenta): liczniki pulpitu i menu w jednym miejscu.
// Każda funkcja dostaje producerId wyprowadzony z sesji przez wywołującego
// (requirePanelProducerSession + getProducerIdForUser), nigdy z przeglądarki (AC-15).

// Statusy, w których zapytanie przyjmuje wyceny (jak BOARD_OPEN_STATUSES w queries.ts).
const OPEN_STATUSES = PRODUCER_VISIBLE_STATUSES;
const LEGACY_STAGE = "legacy_direct" as const;

// Jak PRODUCT_ID niżej: zapytanie z jedną tabelą traci kwalifikator kolumny w podzapytaniu.
const REQUEST_ID = sql.raw(`"project_request"."id"`);

export type VolumeVerificationStatus = NonNullable<Awaited<ReturnType<typeof getProducerVolumeVerificationStatus>>>;

export interface PanelNavCounts {
  needsOfferCount: number;
  unreadDecisionCount: number;
  // 0, gdy producent nie ma zatwierdzonej weryfikacji wolumenowej (AC-2).
  boardWithoutQuoteCount: number;
  volumeVerificationStatus: VolumeVerificationStatus;
}

export interface NeedsOfferSummary {
  count: number;
  oldestAt: Date | null;
}

// Zapytania z listy porównań (legacy_direct, status open) z produktem tego producenta,
// plus zapytania o jego produkty, które nadal przyjmują wyceny i nie mają jego wyceny.
export async function getNeedsOfferSummary(producerId: string): Promise<NeedsOfferSummary> {
  const [legacyRows, bulkRows] = await Promise.all([
    db
      .select({
        count: sql<number>`count(distinct ${inquiry.id})::int`,
        oldest: sql<string | null>`min(${inquiry.receivedAt})`,
      })
      .from(inquiry)
      .innerJoin(inquiryItem, eq(inquiryItem.inquiryId, inquiry.id))
      .innerJoin(product, and(eq(product.id, inquiryItem.productId), eq(product.producerId, producerId)))
      .where(and(eq(inquiry.stage, LEGACY_STAGE), eq(inquiry.status, "open"))),
    db
      .select({
        count: sql<number>`count(*)::int`,
        oldest: sql<string | null>`min(${bulkProductInquiry.createdAt})`,
      })
      .from(bulkProductInquiry)
      .innerJoin(product, and(eq(product.id, bulkProductInquiry.productId), eq(product.producerId, producerId)))
      .where(
        and(
          inArray(bulkProductInquiry.status, [...OPEN_STATUSES]),
          isNull(bulkProductInquiry.selectedQuoteId),
          sql`${bulkProductInquiry.deadlineAt} >= now()`,
          sql`not exists (
            select 1 from project_quote q
            where q.bulk_product_inquiry_id = ${bulkProductInquiry.id} and q.producer_id = ${producerId}
          )`,
        ),
      ),
  ]);

  // Agregat `min(...)` wraca z sterownika jako tekst, nie Date.
  const dates = [legacyRows[0]?.oldest, bulkRows[0]?.oldest]
    .filter((value): value is string => value != null)
    .map((value) => new Date(value));
  return {
    count: (legacyRows[0]?.count ?? 0) + (bulkRows[0]?.count ?? 0),
    oldestAt: dates.length > 0 ? new Date(Math.min(...dates.map((date) => date.getTime()))) : null,
  };
}

// Spec 0089 AC-1: jedna definicja „projektu do wyceny” dla sekcji pulpitu, terminów,
// kafelka i licznika menu. Otwarte, dopasowane ogłoszenie z tablicy, które nadal przyjmuje
// wyceny i nie ma żadnej wyceny tego producenta. Reguła dopasowania sama zawęża producenta
// bez zatwierdzonej weryfikacji wolumenowej do projektów własnych ModularHub (spec 0077 AC-9).
// Fragment czyta kolumny `project_request` z zapytania zewnętrznego (tabela musi być w FROM).
function requestToQuoteSql(producerId: string): SQL {
  return and(
    inArray(projectRequest.status, [...OPEN_STATUSES]),
    isNull(projectRequest.selectedQuoteId),
    sql`${projectRequest.deadlineAt} >= now()`,
    producerMatchesProjectRequestSql(producerId),
    sql`not exists (
      select 1 from project_quote q
      where q.project_request_id = ${REQUEST_ID} and q.producer_id = ${producerId}
    )`,
  ) as SQL;
}

// Spec 0088 AC-14: „nieotwarte” to brak wiersza project_request_view tego użytkownika (na osobę).
function unopenedByUserSql(userId: string): SQL {
  return sql`not exists (
    select 1 from project_request_view v
    where v.project_request_id = ${REQUEST_ID} and v.user_id = ${userId}
  )`;
}

// Liczba projektów do wyceny (AC-1). `count(*)` bez stronicowania.
export async function getBoardWithoutQuoteCount(producerId: string): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(projectRequest)
    .where(requestToQuoteSql(producerId));
  return row?.count ?? 0;
}

// Spec 0088 AC-14: licznik w menu. Te same warunki co getBoardWithoutQuoteCount, plus brak
// wiersza project_request_view tego użytkownika. Etykieta „Nowe” na liście używa tej samej
// definicji „nieotwarte” (getUnopenedRequestIds).
export async function getUnopenedBoardCount(producerId: string, userId: string): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(projectRequest)
    .where(and(requestToQuoteSql(producerId), unopenedByUserSql(userId)));
  return row?.count ?? 0;
}

// Spec 0089: kolumny projektu na pulpicie, podzbiór BOARD_COLUMNS z queries.ts. Nigdy kolumny
// kontaktowe inwestora (Key invariants).
const DASHBOARD_PROJECT_COLUMNS = {
  id: projectRequest.id,
  isPlatformOwned: projectRequest.isPlatformOwned,
  title: projectRequest.title,
  countryName: country.name,
  unitCount: projectRequest.unitCount,
  families: projectRequest.families,
  deadlineAt: projectRequest.deadlineAt,
} as const;

export interface DashboardProject {
  id: string;
  isPlatformOwned: boolean;
  title: string | null;
  countryName: string;
  unitCount: number;
  families: (typeof projectRequest.$inferSelect)["families"];
  deadlineAt: Date;
}

export interface DashboardModularProject extends DashboardProject {
  unopened: boolean;
}

// Spec 0089 AC-2: do trzech projektów do wyceny, najpierw nieotwarte przez tego użytkownika,
// w każdej grupie od najnowszego. Wybór i sortowanie w jednym zapytaniu z LIMIT 3.
export async function getDashboardModularProjects(
  producerId: string,
  userId: string,
): Promise<DashboardModularProject[]> {
  const unopened = unopenedByUserSql(userId);
  const rows = await db
    .select({ ...DASHBOARD_PROJECT_COLUMNS, unopened: sql<boolean>`${unopened}` })
    .from(projectRequest)
    .innerJoin(country, eq(country.code, projectRequest.countryCode))
    .where(requestToQuoteSql(producerId))
    .orderBy(sql`${unopened} desc`, desc(projectRequest.createdAt))
    .limit(3);
  return rows.map((row) => ({ ...row, unopened: row.unopened === true }));
}

// Spec 0089 AC-7 grupa 2: projekty do wyceny z terminem w ciągu najbliższych 3 dni,
// najbliższy termin najpierw.
export async function getDeadlineSoonRequests(producerId: string): Promise<DashboardProject[]> {
  return db
    .select(DASHBOARD_PROJECT_COLUMNS)
    .from(projectRequest)
    .innerJoin(country, eq(country.code, projectRequest.countryCode))
    .where(and(requestToQuoteSql(producerId), sql`${projectRequest.deadlineAt} <= now() + interval '3 days'`))
    .orderBy(asc(projectRequest.deadlineAt));
}

export interface UnseenQuoteDecision {
  requestId: string;
  outcome: "accepted" | "rejected";
  isPlatformOwned: boolean;
  title: string | null;
  countryName: string;
  unitCount: number;
  selectedAt: Date | null;
}

// Spec 0089 AC-7 grupy 1 i 3: decyzje w sprawie ofert tego producenta, których firma jeszcze
// nie zobaczyła. Jeden wiersz na project_request; accepted wygrywa nad rejected (warianty 0077).
// Tylko oferty z project_request_id, nigdy z bulk_product_inquiry_id. Najnowszy wybór najpierw.
export async function getUnseenQuoteDecisions(producerId: string): Promise<UnseenQuoteDecision[]> {
  const rows = await db
    .select({
      requestId: projectRequest.id,
      accepted: sql<boolean>`bool_or(${projectQuote.status} = 'accepted')`,
      hasAnyAccepted: sql<boolean>`exists (
        select 1 from project_quote a
        where a.project_request_id = ${projectRequest.id} and a.producer_id = ${producerId} and a.status = 'accepted'
      )`,
      isPlatformOwned: projectRequest.isPlatformOwned,
      title: projectRequest.title,
      countryName: country.name,
      unitCount: projectRequest.unitCount,
      selectedAt: projectRequest.selectedAt,
    })
    .from(projectQuote)
    .innerJoin(projectRequest, eq(projectRequest.id, projectQuote.projectRequestId))
    .innerJoin(country, eq(country.code, projectRequest.countryCode))
    .where(
      and(
        eq(projectQuote.producerId, producerId),
        isNotNull(projectQuote.projectRequestId),
        inArray(projectQuote.status, ["accepted", "rejected"]),
        isNull(projectQuote.producerDecisionViewedAt),
      ),
    )
    .groupBy(
      projectRequest.id,
      projectRequest.isPlatformOwned,
      projectRequest.title,
      country.name,
      projectRequest.unitCount,
      projectRequest.selectedAt,
    )
    .orderBy(sql`${projectRequest.selectedAt} desc nulls last`);

  // Odrzucona oferta liczy się tylko, gdy producent nie ma w tym projekcie oferty accepted
  // (także już obejrzanej): wtedy wynikiem projektu jest wybór, nie odrzucenie.
  return rows
    .filter((row) => row.accepted || !row.hasAnyAccepted)
    .map((row) => ({
      requestId: row.requestId,
      outcome: row.accepted ? "accepted" : "rejected",
      isPlatformOwned: row.isPlatformOwned,
      title: row.title,
      countryName: row.countryName,
      unitCount: row.unitCount,
      selectedAt: row.selectedAt,
    }));
}

// Spec 0088 AC-16: które z podanych ogłoszeń ten użytkownik jeszcze nie otworzył.
export async function getUnopenedRequestIds(userId: string, requestIds: string[]): Promise<Set<string>> {
  if (requestIds.length === 0) return new Set();
  const rows = await db
    .select({ id: projectRequestView.projectRequestId })
    .from(projectRequestView)
    .where(and(eq(projectRequestView.userId, userId), inArray(projectRequestView.projectRequestId, requestIds)));
  const opened = new Set(rows.map((row) => row.id));
  return new Set(requestIds.filter((id) => !opened.has(id)));
}

// Spec 0088 AC-18: nazwa firmy na przycisku konta.
export async function getProducerDisplayName(producerId: string): Promise<string | null> {
  const [row] = await db.select({ name: producer.name }).from(producer).where(eq(producer.id, producerId));
  return row?.name ?? null;
}

// Trzy lekkie liczniki dla menu (układ ładuje je przy każdym wejściu w panel).
export async function getPanelNavCounts(
  producerId: string,
  unreadDecisionCount: number,
): Promise<PanelNavCounts> {
  const verification = (await getProducerVolumeVerificationStatus(producerId)) ?? "not_submitted";
  const [needsOffer, boardWithoutQuoteCount] = await Promise.all([
    getNeedsOfferSummary(producerId),
    // Spec 0077 AC-9: bez weryfikacji wolumenowej licznik obejmuje tylko projekty własne ModularHub (reguła dopasowania).
    getBoardWithoutQuoteCount(producerId),
  ]);
  return {
    needsOfferCount: needsOffer.count,
    unreadDecisionCount,
    boardWithoutQuoteCount,
    volumeVerificationStatus: verification,
  };
}

// Wycena `active` tego producenta (obie ścieżki), kafelek "Moje wyceny" i zakładka.
export async function getActiveQuotesCount(producerId: string): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(projectQuote)
    .where(and(eq(projectQuote.producerId, producerId), eq(projectQuote.status, "active")));
  return row?.count ?? 0;
}

// Wszystkie wyceny producenta (zakładka "Moje wyceny" na tablicy, AC-9).
export async function getAllQuotesCount(producerId: string): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(projectQuote)
    .where(eq(projectQuote.producerId, producerId));
  return row?.count ?? 0;
}

// Kolumna zapytania zewnętrznego nazwana wprost: w zapytaniu z jedną tabelą drizzle pomija kwalifikator,
// a samo `id` w podzapytaniu wskazałoby jego własną tabelę (patrz lib/db/project-request-matching.ts).
const PRODUCT_ID = sql.raw(`"product"."id"`);

export type ProductMissing = "draft" | "photo" | "price" | "translation";

export interface ProductCompleteness {
  productId: string;
  status: "draft" | "published";
  // Kolejność z AC-10: szkic, zdjęcie, cena, tłumaczenie. Pierwszy element to "pierwszy brak".
  missing: ProductMissing[];
}

// Brak (AC-10) w jednym zapytaniu zamiast N+1: zdjęcie produktu (dokument
// `product_photo`), cena (domyślny wariant z ceną albo wyceną indywidualną),
// tłumaczenie nazwy w en, de i nl (tylko opublikowane), szkic.
export async function getProductCompleteness(producerId: string): Promise<ProductCompleteness[]> {
  const rows = await db
    .select({
      productId: product.id,
      status: product.status,
      hasPhoto: sql<boolean>`exists (
        select 1 from document d
        where d.product_id = ${PRODUCT_ID} and d.purpose = 'product_photo' and d.deleted_at is null
      )`,
      hasPrice: sql<boolean>`exists (
        select 1 from product_variant v
        where v.product_id = ${PRODUCT_ID} and v.is_default and v.deleted_at is null
          and (v.price_min_cents is not null or v.price_on_request)
      )`,
      translationCount: sql<number>`(
        select count(distinct t.locale)::int from product_translation t
        where t.product_id = ${PRODUCT_ID} and t.locale in ('en', 'de', 'nl') and btrim(coalesce(t.name, '')) <> ''
      )`,
    })
    .from(product)
    .where(and(eq(product.producerId, producerId), isNull(product.deletedAt)));

  return rows.map((row) => {
    const missing: ProductMissing[] = [];
    if (row.status === "draft") missing.push("draft");
    if (!row.hasPhoto) missing.push("photo");
    if (!row.hasPrice) missing.push("price");
    if (row.status === "published" && row.translationCount < 3) missing.push("translation");
    return { productId: row.productId, status: row.status, missing };
  });
}

export interface ProductsSummary {
  publishedCount: number;
  // Opublikowane z jakimkolwiek brakiem (AC-5, AC-6).
  incompleteCount: number;
}

export function summarizeProducts(completeness: ProductCompleteness[]): ProductsSummary {
  const published = completeness.filter((entry) => entry.status === "published");
  return {
    publishedCount: published.length,
    incompleteCount: published.filter((entry) => entry.missing.length > 0).length,
  };
}

export async function getCertificationsCount(producerId: string): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(producerCertification)
    .where(eq(producerCertification.producerId, producerId));
  return row?.count ?? 0;
}
