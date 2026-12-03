import { getTranslations } from "next-intl/server";
import { DownloadQuotePdfButton } from "@/components/producent/DownloadQuotePdfButton";
import { BoardTabs } from "@/components/producent/BoardTabs";
import { QuoteOutcomeControl } from "@/components/producent/QuoteOutcomeControl";
import { DiscardQuoteDraftButton } from "@/components/producent/quote-wizard/DiscardQuoteDraftButton";
import { Button, Card, DataText, Heading, Stack, StatusPill, Text } from "@/components/ui";
import {
  getProducerIdForUser,
  getProjectQuotesForProducer,
  getQuoteDraftsForProducer,
  type ProducerQuoteDraft,
  type ProjectQuoteForProducer,
} from "@/lib/db/queries";
import { requirePanelProducerSession } from "@/lib/panel-session";
import { getBoardWithoutQuoteCount } from "@/lib/producer-panel-summary";
import { quoteWizardVariantHref } from "@/lib/quote-draft";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

const dateFormatter = new Intl.DateTimeFormat("pl-PL", { dateStyle: "medium", timeStyle: "short" });
const priceFormatter = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 0 });

// Status własnych wycen producenta (spec 0062 AC-5, AC-7, AC-12, AC-15):
// obie ścieżki (tablica i modal bulk_product_inquiry), kontakt inwestora
// widoczny wyłącznie dla wiersza z contactRevealedAt ustawionym (maskowanie
// na poziomie zapytania SQL, getProjectQuotesForProducer). Nie wymaga
// volumeVerificationStatus = approved (AC-12): producent widzi swoje
// dawniejsze wyceny nawet po cofnięciu weryfikacji.
export default async function ProducerPanelBoardQuotesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const selfHref = `/${locale}/producer/panel/board-quotes`;
  const [session, t, tTabs, tPlatform, tDetail, tWizard] = await Promise.all([
    requirePanelProducerSession(locale, selfHref),
    getTranslations("ProducerPanelBoardQuotesPage"),
    getTranslations("ProducerBoardTabs"),
    getTranslations("ProducerPlatformVariants"),
    getTranslations("ProducerBoardDetailPage"),
    getTranslations("QuoteWizard"),
  ]);

  const producerId = await getProducerIdForUser(session.user.id);
  // Spec 0095 AC-16: szkice stoją nad wysłanymi ofertami i nie liczą się do liczników (AC-18).
  const [quotes, drafts] = producerId
    ? await Promise.all([getProjectQuotesForProducer(producerId), getQuoteDraftsForProducer(producerId)])
    : [[], []];
  // Liczba przy "Dostępne ogłoszenia" tak jak w menu; bez weryfikacji wolumenowej obejmuje tylko projekty własne ModularHub.
  const availableCount = producerId ? await getBoardWithoutQuoteCount(producerId) : undefined;

  const statusLabel: Record<ProjectQuoteForProducer["status"], string> = {
    active: t("statusActive"),
    accepted: t("statusAccepted"),
    rejected: t("statusRejected"),
    superseded: t("statusSuperseded"),
  };
  const sourceLabel: Record<ProjectQuoteForProducer["source"], string> = {
    project_request: t("sourceProjectRequest"),
    bulk_product_inquiry: t("sourceBulkProductInquiry"),
  };

  const draftTitle = (draft: ProducerQuoteDraft) =>
    draft.productName ??
    draft.projectTitle ??
    tWizard("untitledRequest", { count: draft.unitCount, country: draft.countryName });
  const draftHref = (draft: ProducerQuoteDraft) => {
    if ("bulkProductInquiryId" in draft.link) {
      return `/${locale}/producer/panel/product-inquiries/${draft.link.bulkProductInquiryId}/quote`;
    }
    const requestHref = `/${locale}/producer/panel/board/${draft.link.projectRequestId}`;
    return draft.isPlatformOwned ? quoteWizardVariantHref(requestHref, draft.variantKey || null) : `${requestHref}/quote`;
  };

  return (
    <Stack gap={4}>
      {/* Jak na zakładce „Dostępne zapytania”: tytuł tylko dla czytników ekranu, widoczne są zakładki. */}
      <Heading level="h1" className="sr-only">
        {t("heading")}
      </Heading>
      <BoardTabs
        ariaLabel={tTabs("ariaLabel")}
        tabs={[
          { key: "board", label: tTabs("available"), href: `/${locale}/producer/panel/board`, active: false, count: availableCount },
          { key: "quotes", label: tTabs("myQuotes"), href: selfHref, active: true, count: quotes.length },
        ]}
      />
      {quotes.length === 0 && drafts.length === 0 ? (
        <Card as="div" padding="md">
          <Text tone="muted">{t("emptyMessage")}</Text>
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-data border border-brand-steel">
          <table className="w-full min-w-[42rem] border-collapse text-body">
            <thead>
              <tr className="border-b border-brand-steel bg-brand-steel/20 text-left">
                <Text as="th" className="p-brand-2 font-medium">
                  {t("columnSource")}
                </Text>
                <Text as="th" className="p-brand-2 font-medium">
                  {t("columnPrice")}
                </Text>
                <Text as="th" className="p-brand-2 font-medium">
                  {t("columnStatus")}
                </Text>
                <Text as="th" className="p-brand-2 font-medium">
                  {t("columnDate")}
                </Text>
                <th className="p-brand-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {drafts.map((draft) => (
                <tr key={draft.id} className="border-b border-brand-steel/50 align-top last:border-b-0">
                  <td className="p-brand-2">
                    <Text>{draftTitle(draft)}</Text>
                    {draft.variantLabel && (
                      <Text tone="muted" variant="label" className="mt-1">
                        {tPlatform("columnVariant")}: {draft.variantLabel}
                      </Text>
                    )}
                  </td>
                  <Text as="td" className="p-brand-2" tone="muted">
                    —
                  </Text>
                  <td className="p-brand-2">
                    <StatusPill status="conditional">{draft.hasActiveQuote ? t("statusDraftRevision") : t("statusDraft")}</StatusPill>
                  </td>
                  <Text as="td" className="p-brand-2">
                    {dateFormatter.format(draft.updatedAt)}
                  </Text>
                  <td className="p-brand-2">
                    <div className="flex flex-wrap justify-end gap-brand-2">
                      <Button as="a" href={draftHref(draft)} size="sm" aria-label={t("draftContinueNamed", { title: draftTitle(draft) })}>
                        {t("draftContinue")}
                      </Button>
                      <DiscardQuoteDraftButton link={draft.link} variantKey={draft.variantKey} title={draftTitle(draft)} />
                    </div>
                  </td>
                </tr>
              ))}
              {quotes.map((quote) => (
                <tr key={quote.id} className="border-b border-brand-steel/50 align-top last:border-b-0">
                  <td className="p-brand-2">
                    <Text>{quote.isPlatformOwned && quote.projectTitle ? quote.projectTitle : sourceLabel[quote.source]}</Text>
                    {quote.isPlatformOwned && quote.variantLabel && (
                      <Text tone="muted" variant="label" className="mt-1">
                        {tPlatform("columnVariant")}: {quote.variantLabel}
                      </Text>
                    )}
                    {quote.contactEmail && (
                      <Text tone="muted" variant="label" className="mt-1">
                        {t("contactRevealedLabel")}: {quote.contactName} · {quote.contactEmail}
                        {quote.contactPhone ? ` · ${quote.contactPhone}` : ""}
                      </Text>
                    )}
                  </td>
                  <Text as="td" className="p-brand-2">
                    <DataText>{quote.totalPriceCents === null ? t("priceInPdf") : `${priceFormatter.format(quote.totalPriceCents / 100)} €`}</DataText>
                  </Text>
                  <Text as="td" className="p-brand-2">
                    {quote.isPlatformOwned && quote.status === "rejected" ? tDetail("platformSelectionDone") : statusLabel[quote.status]}
                  </Text>
                  <Text as="td" className="p-brand-2">
                    {dateFormatter.format(quote.submittedAt)}
                  </Text>
                  <td className="p-brand-2 text-right">
                    <div className="flex flex-col items-end gap-brand-2">
                      {quote.hasPdf && <DownloadQuotePdfButton quoteId={quote.id} />}
                      {!quote.hasPdf && quote.kind === "pdf_only" && (
                        <Text tone="muted" variant="label">
                          {t("pdfUnavailable")}
                        </Text>
                      )}
                      {quote.status === "accepted" && quote.contactEmail && (
                        <QuoteOutcomeControl quoteId={quote.id} outcome={quote.producerOutcome} />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Stack>
  );
}
