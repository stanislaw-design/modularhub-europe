import { getTranslations } from "next-intl/server";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, Clock, MapPinOff } from "lucide-react";
import Link from "next/link";
import { BoardFilters } from "@/components/producent/BoardFilters";
import { BoardTabs } from "@/components/producent/BoardTabs";
import { Card, Heading, Stack, Text } from "@/components/ui";
import { daysUntil, isPast } from "@/lib/age-in-days";
import {
  getAllCountries,
  getOpenProjectRequestsForBoard,
  getProducerIdForUser,
  getProducerVolumeVerificationStatus,
  PROJECT_REQUESTS_BOARD_PAGE_SIZE,
  type ProjectRequestBoardFilters,
} from "@/lib/db/queries";
import { productFamilyEnum, projectTypeEnum } from "@/lib/db/schema";
import { requirePanelProducerSession } from "@/lib/panel-session";
import { DEFAULT_BOARD_SORT, parseBoardSort, type BoardSort } from "@/lib/board-sort";
import { getAllQuotesCount, getBoardWithoutQuoteCount, getUnopenedRequestIds } from "@/lib/producer-panel-summary";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

const PROJECT_TYPES = projectTypeEnum.enumValues;
const FAMILIES = productFamilyEnum.enumValues;


// Tablica ogłoszeń B2B (spec 0070 AC-10, AC-22): producent widzi tylko zapytania
// dopasowane do niego regułą dopasowania, z terminem ofert i stanem własnej
// oferty, nigdy ze statusem zapytania. getOpenProjectRequestsForBoard nigdy nie
// wybiera kolumn kontaktowych (maskowanie na poziomie zapytania SQL), więc nic
// więcej do ukrycia tu w renderowaniu.
export default async function ProducerPanelBoardPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ page?: string; country?: string; type?: string; family?: string; mine?: string; sort?: string }>;
}) {
  const { locale } = await params;
  const {
    page: pageParam,
    country: countryParam,
    type: typeParam,
    family: familyParam,
    mine: mineParam,
    sort: sortParam,
  } = await searchParams;
  const sort = parseBoardSort(sortParam);
  const selfHref = `/${locale}/producer/panel/board`;
  const [session, t, tProjectRequest, tOptions, tDetail] = await Promise.all([
    requirePanelProducerSession(locale, selfHref),
    getTranslations("ProducerPanelBoardPage"),
    getTranslations("ProjectRequestFlow"),
    getTranslations("ProjectOptions"),
    getTranslations("ProducerBoardDetailPage"),
  ]);
  const tDashboard = await getTranslations("ProducerPanelPage");
  const tTabs = await getTranslations("ProducerBoardTabs");
  const tBrief = await getTranslations("RequestBrief");

  const producerId = await getProducerIdForUser(session.user.id);
  const volumeStatus = producerId ? await getProducerVolumeVerificationStatus(producerId) : null;

  const quotesCount = producerId ? await getAllQuotesCount(producerId) : 0;
  const tabsFor = (availableCount: number | undefined) => (
    <BoardTabs
      ariaLabel={tTabs("ariaLabel")}
      tabs={[
        { key: "board", label: tTabs("available"), href: selfHref, active: true, count: availableCount },
        {
          key: "quotes",
          label: tTabs("myQuotes"),
          href: `/${locale}/producer/panel/board-quotes`,
          active: false,
          count: quotesCount,
        },
      ]}
    />
  );

  // Spec 0077 AC-9: producent bez weryfikacji wolumenowej widzi tablicę, jeśli ma projekt własny
  // ModularHub (dopasowanie robi wiersz include). Bez takich projektów dostaje komunikat jak dotąd.
  const notApprovedView = (
    <Stack gap={4}>
      <Heading level="h1" className="sr-only">
        {t("heading")}
      </Heading>
      {tabsFor(undefined)}
      <Card as="div" padding="lg" className="flex flex-col items-center gap-brand-2 py-brand-5 text-center">
        <Heading level="h2">{t("notApprovedHeading")}</Heading>
        <Text tone="muted" measure className="mx-auto">
          {t("notApprovedDescription")}
        </Text>
        <Link href={`/${locale}/producer/panel/capacity`} className="focus-ring rounded-data font-medium text-brand-foundation-navy underline underline-offset-2">
          {t("completeProfileLink")}
        </Link>
      </Card>
    </Stack>
  );
  if (!producerId) return notApprovedView;

  const dateFormatter = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);
  const countries = await getAllCountries();
  const filters: ProjectRequestBoardFilters = {
    countryCode: countries.find((c) => c.code === countryParam)?.code,
    projectType: PROJECT_TYPES.find((v) => v === typeParam),
    family: FAMILIES.find((v) => v === familyParam),
    onlyDeliveryCountries: mineParam === "1" || undefined,
  };
  const hasFilters = Object.values(filters).some(Boolean);
  const [{ items, totalCount, outsideDeliveryCount }, availableCount] = await Promise.all([
    getOpenProjectRequestsForBoard({ producerId, page, filters, sort }),
    getBoardWithoutQuoteCount(producerId),
  ]);
  // Bez weryfikacji wolumenowej lista zawiera wyłącznie projekty własne ModularHub (AC-9); gdy ich nie ma, komunikat jak dotąd.
  if (volumeStatus !== "approved" && totalCount === 0 && !hasFilters) return notApprovedView;
  const totalPages = Math.max(1, Math.ceil(totalCount / PROJECT_REQUESTS_BOARD_PAGE_SIZE));
  // Spec 0088 AC-16: etykieta „Nowe” przy ogłoszeniach, których ta osoba jeszcze nie otworzyła
  // (ta sama definicja „nieotwarte” co licznik w menu).
  const unopenedIds = await getUnopenedRequestIds(
    session.user.id,
    items.map((row) => row.id),
  );

  const ownQuoteLabel: Record<string, string> = {
    active: tDetail("ownQuoteStatusActive"),
    accepted: tDetail("ownQuoteStatusAccepted"),
    rejected: tDetail("ownQuoteStatusRejected"),
    superseded: tDetail("ownQuoteStatusSuperseded"),
  };
  // Adres listy z bieżącymi filtrami: zmienia stronę albo sortowanie, resztę zostawia.
  function listHref(targetPage: number, targetSort: BoardSort = sort): string {
    const params = new URLSearchParams();
    if (filters.countryCode) params.set("country", filters.countryCode);
    if (filters.projectType) params.set("type", filters.projectType);
    if (filters.family) params.set("family", filters.family);
    if (filters.onlyDeliveryCountries) params.set("mine", "1");
    if (targetSort !== DEFAULT_BOARD_SORT) params.set("sort", targetSort);
    if (targetPage > 1) params.set("page", String(targetPage));
    const query = params.toString();
    return query ? `${selfHref}?${query}` : selfHref;
  }


  // Spec 0093 AC-25: rodzina z podkategorią („Spa · sauna”, „Kontener · gastronomiczny”).
  const familyLabel = (row: (typeof items)[number]) => {
    const subcategory = row.spaSubcategory ?? row.containerSubcategory;
    if (row.families.length === 1 && subcategory) {
      return tBrief("boardFamily", {
        family: tBrief(`familyShort.${row.families[0]}`),
        subcategory: tBrief(`subcategoryShort.${subcategory}`),
      });
    }
    return row.families.map((family) => tOptions(`family.${family}`)).join(", ");
  };

  // Linijka szczegółu wiersza: kupujący ModularHub i kraj (gdy nazwą jest tytuł), typ, rodziny,
  // liczba domów, metraż. Zastępuje pięć osobnych kolumn, które na liście rzadko się różnią.
  const metaFor = (row: (typeof items)[number]) =>
    [
      row.isPlatformOwned ? `${tDetail("platformBuyerLabel")}: ${tDetail("platformBuyerValue")} · ${row.countryName}` : null,
      tProjectRequest(`projectType.${row.projectType}`),
      familyLabel(row),
      tDashboard("projectUnits", { count: row.unitCount }),
      row.floorAreaM2Min ? `${row.floorAreaM2Min}${row.floorAreaM2Max ? `–${row.floorAreaM2Max}` : "+"} m²` : null,
    ]
      .filter(Boolean)
      .join(" · ");
  const ownQuoteText = (row: (typeof items)[number]) =>
    row.ownQuoteStatus
      ? row.isPlatformOwned && row.ownQuoteStatus !== "active"
        ? row.ownQuoteStatus === "accepted"
          ? tDetail("platformSelected")
          : tDetail("platformSelectionDone")
        : (ownQuoteLabel[row.ownQuoteStatus] ?? row.ownQuoteStatus)
      : t("ownQuoteNone");
  // Termin w ciągu 3 dni dostaje tekst „dziś” albo „za N dni” (jak na pulpicie, spec 0089 AC-3).
  const deadlineSoonText = (deadlineAt: Date) => {
    if (isPast(deadlineAt)) return null;
    const days = daysUntil(deadlineAt);
    if (days > 3) return null;
    return days === 0 ? tDashboard("projectsDeadlineToday") : tDashboard("projectsDeadlineDays", { days });
  };
  const deadlineCell = (row: (typeof items)[number]) => {
    const soon = deadlineSoonText(row.deadlineAt);
    return (
      <>
        <span className="block tabular-nums">{dateFormatter.format(row.deadlineAt)}</span>
        {soon && (
          <span className="inline-flex items-center gap-1 font-semibold text-brand-foundation-navy">
            <Clock className="size-3.5 text-status-conditional" aria-hidden="true" />
            {soon}
          </span>
        )}
      </>
    );
  };

  return (
    <Stack gap={4}>
      {/* Tytuł tylko dla czytników ekranu: aktywna pozycja menu i zakładki już mówią, gdzie jesteś. */}
      <Heading level="h1" className="sr-only">
        {t("heading")}
      </Heading>
      {tabsFor(availableCount)}
      <Text tone="muted" className="text-data">
        {t("intro")}
      </Text>
      <BoardFilters
        countries={countries}
        projectTypes={[...PROJECT_TYPES]}
        families={[...FAMILIES]}
        labels={{
          projectType: Object.fromEntries(PROJECT_TYPES.map((v) => [v, tProjectRequest(`projectType.${v}`)])),
          family: Object.fromEntries(FAMILIES.map((v) => [v, tOptions(`family.${v}`)])),
        }}
      />
      {/* Jedna belka zamiast ostrzeżenia w każdym wierszu (spec 0070: znacznik w wierszu zostaje, cichy). */}
      {outsideDeliveryCount > 0 && (
        <div role="status" className="flex flex-wrap items-center gap-x-brand-2 gap-y-1 rounded-card border border-brand-steel px-4 py-3">
          <MapPinOff className="size-4 shrink-0 text-brand-technical-graphite" aria-hidden="true" />
          <Text className="text-data">
            {filters.onlyDeliveryCountries
              ? t("hiddenByDelivery", { count: outsideDeliveryCount })
              : t("outsideDelivery", { count: outsideDeliveryCount })}
          </Text>
          <Link
            href={`/${locale}/producer/panel/capacity`}
            className="focus-ring rounded-data text-data font-medium text-brand-foundation-navy underline underline-offset-2"
          >
            {t("notDeliveringLink")}
          </Link>
        </div>
      )}
      {items.length === 0 ? (
        <Card as="div" padding="md">
          <Text tone="muted">{hasFilters ? t("emptyFiltered") : t("emptyMessage")}</Text>
        </Card>
      ) : (
        <Card padding="none" className="overflow-hidden">
          <table className="w-full border-collapse text-data">
            <thead className="max-sm:sr-only">
              <tr className="border-b border-brand-steel text-left text-brand-technical-graphite">
                <th className="px-4 py-2 font-medium sm:px-5">{t("columnRequest")}</th>
                {/* Klik w nagłówek przełącza najbliższy i najdalszy termin; pozostałe kolejności w „Sortuj”. */}
                <th
                  className="px-4 py-2 font-medium"
                  aria-sort={sort === "deadline-soon" ? "ascending" : sort === "deadline-late" ? "descending" : undefined}
                >
                  <Link
                    href={listHref(1, sort === "deadline-soon" ? "deadline-late" : "deadline-soon")}
                    className="focus-ring -mx-1 inline-flex min-h-8 items-center gap-1 rounded-data px-1 hover:text-brand-foundation-navy"
                  >
                    {t("columnDeadline")}
                    {sort === "deadline-soon" ? (
                      <ArrowUp className="size-3.5" aria-hidden="true" />
                    ) : sort === "deadline-late" ? (
                      <ArrowDown className="size-3.5" aria-hidden="true" />
                    ) : (
                      <ArrowUpDown className="size-3.5 opacity-60" aria-hidden="true" />
                    )}
                    <span className="sr-only">{t("sortByDeadline")}</span>
                  </Link>
                </th>
                <th className="px-4 py-2 font-medium">{t("columnOwnQuote")}</th>
                <th className="w-10 px-2 py-2">
                  <span className="sr-only">{t("columnRequest")}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-steel/60">
              {items.map((row) => (
                <tr key={row.id} className="relative align-top transition-colors hover:bg-brand-steel/20">
                  <td className="px-4 py-3 sm:px-5">
                    <Link
                      href={`/${locale}/producer/panel/board/${row.id}`}
                      className="focus-ring rounded-data text-body font-medium text-brand-foundation-navy after:absolute after:inset-0 after:content-['']"
                    >
                      {row.isPlatformOwned && row.title ? row.title : row.countryName}
                    </Link>
                    {unopenedIds.has(row.id) && (
                      <span className="ml-2 inline-flex items-center rounded-data bg-brand-foundation-navy px-1.5 align-[0.125rem] text-label font-semibold leading-5 text-brand-warm-white">
                        {t("newLabel")}
                      </span>
                    )}
                    <Text tone="muted" className="text-data">
                      {metaFor(row)}
                    </Text>
                    {(row.trustSignal === "new" || !row.deliversToCountry) && (
                      <Text tone="muted" className="mt-0.5 flex flex-wrap gap-x-brand-2 text-data">
                        {!row.deliversToCountry && (
                          <span className="inline-flex items-center gap-1">
                            <MapPinOff className="size-3.5" aria-hidden="true" />
                            {t("notDeliveringNote")}
                          </span>
                        )}
                        {row.trustSignal === "new" && <span>{t("trustSignalNew")}</span>}
                      </Text>
                    )}
                    {/* Na telefonie termin i stan oferty schodzą pod nazwę (kolumny są ukryte). */}
                    <div className="mt-1 flex flex-wrap gap-x-brand-2 text-brand-technical-graphite sm:hidden">
                      <span>{deadlineCell(row)}</span>
                      <span>{ownQuoteText(row)}</span>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-brand-technical-graphite max-sm:hidden">{deadlineCell(row)}</td>
                  <td className="px-4 py-3 text-brand-technical-graphite max-sm:hidden">{ownQuoteText(row)}</td>
                  <td className="w-10 px-2 py-3 align-middle">
                    <ChevronRight className="size-4 text-brand-technical-graphite" aria-hidden="true" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {totalPages > 1 && (
        <nav aria-label={t("paginationAriaLabel")} className="flex items-center gap-brand-3">
          {page > 1 ? (
            <Link href={listHref(page - 1)} className="focus-ring rounded-data font-medium text-brand-foundation-navy underline underline-offset-2">
              {t("previousPage")}
            </Link>
          ) : (
            <span className="text-brand-technical-graphite">{t("previousPage")}</span>
          )}
          <Text as="span" tone="muted">
            {t("pageLabel", { current: page, total: totalPages })}
          </Text>
          {page < totalPages ? (
            <Link href={listHref(page + 1)} className="focus-ring rounded-data font-medium text-brand-foundation-navy underline underline-offset-2">
              {t("nextPage")}
            </Link>
          ) : (
            <span className="text-brand-technical-graphite">{t("nextPage")}</span>
          )}
        </nav>
      )}
    </Stack>
  );
}
