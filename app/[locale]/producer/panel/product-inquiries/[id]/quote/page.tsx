import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { InquiryAttachmentsPanel } from "@/components/inquiry-attachments/InquiryAttachmentsPanel";
import { getInquiryAttachmentLabels } from "@/components/inquiry-attachments/getInquiryAttachmentLabels";
import { QuoteWizardLayout } from "@/components/producent/quote-wizard/QuoteWizardLayout";
import {
  getOwnActiveQuotesForForm,
  getProducerIdForUser,
  getProductInquiryForProducerDetail,
  getQuoteDraft,
} from "@/lib/db/queries";
import { listInquiryAttachments } from "@/lib/inquiry-attachment-actions";
import { requirePanelProducerSession } from "@/lib/panel-session";
import { draftPayloadToFormValues, emptyQuoteFormValues, parseQuoteWizardStep, quoteDraftBaseState } from "@/lib/quote-draft";
import { daysUntilDeadline } from "@/lib/request-brief";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
export const instant = false;

// "Teraz" dla dni do terminu ofert; osobna funkcja tylko dla reguły react-hooks/purity.
const getNow = () => Date.now();

// Spec 0095 AC-1: kreator wyceny zapytania o produkt. `?step=1..5` otwiera krok. Dostęp jak przy
// wysyłce: sesja producenta i własny produkt, cudze i nieistniejące zapytanie dają 404.
export default async function ProducerProductInquiryQuotePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ step?: string }>;
}) {
  const [{ locale, id }, query] = await Promise.all([params, searchParams]);
  const inquiryHref = `/${locale}/producer/panel/product-inquiries/${id}`;
  const [session, t, tDetail, tBrief] = await Promise.all([
    requirePanelProducerSession(locale, `${inquiryHref}/quote`),
    getTranslations("QuoteWizard"),
    getTranslations("ProducerBoardDetailPage"),
    getTranslations("RequestBrief"),
  ]);

  const producerId = await getProducerIdForUser(session.user.id);
  const detail = producerId ? await getProductInquiryForProducerDetail(id, producerId) : null;
  if (!producerId || !detail) notFound();

  // Powód, dla którego oferty nie da się teraz złożyć: od razu, bez formularza (AC-1).
  const blockedReason = !detail.acceptingQuotes
    ? tDetail("quotesClosedNote")
    : detail.ownQuotePublished
      ? tDetail("ownQuotePublishedNote")
      : null;

  const link = { bulkProductInquiryId: id };
  // AC-6: te same odczyty plików (i ta sama reguła dostępu) co na stronie zapytania.
  const [activeQuotes, draft, attachments, attachmentLabels] = await Promise.all([
    getOwnActiveQuotesForForm(producerId, link),
    blockedReason ? null : getQuoteDraft(producerId, link, ""),
    listInquiryAttachments("product", id),
    getInquiryAttachmentLabels(locale),
  ]);
  const baseQuote = activeQuotes[0];
  const daysLeft = daysUntilDeadline(detail.deadlineAt, getNow());

  return (
    <QuoteWizardLayout
      eyebrow={t("eyebrow")}
      title={detail.productName}
      summary={{
        positions: [{ name: detail.productName, units: t("unitsCount", { count: detail.unitCount }) }],
        place: detail.countryName,
        deadline: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(detail.deadlineAt),
        deadlineNote: daysLeft < 0 ? tBrief("deadlinePassed") : tBrief("daysLeft", { days: daysLeft }),
        deadlineUrgent: daysLeft >= 0 && daysLeft <= 3,
        files:
          attachments.length > 0 || detail.filesChangedAfterOwnQuote ? (
            <InquiryAttachmentsPanel
              kind="product"
              inquiryId={detail.id}
              items={attachments}
              viewer="producer"
              labels={attachmentLabels}
              locale={locale}
              surface="v3"
              changedAfterQuote={detail.filesChangedAfterOwnQuote}
            />
          ) : null,
      }}
      blockedReason={blockedReason}
      wizard={{
        link,
        variantKey: "",
        requireVariant: false,
        variantReadOnly: false,
        isRevision: baseQuote !== undefined,
        // AC-8, AC-10: szkic ma pierwszeństwo, bez szkicu start z aktualnej oferty.
        initialValues: draft ? draftPayloadToFormValues(draft.payload) : (baseQuote?.initialValues ?? emptyQuoteFormValues()),
        initialStep: parseQuoteWizardStep(query.step) ?? parseQuoteWizardStep(String(draft?.lastStep)) ?? 1,
        draftRevision: draft?.revision ?? null,
        draftBase: draft ? quoteDraftBaseState(draft.baseQuoteId, baseQuote?.id ?? null) : "current",
        // AC-22: nowa oferta i poprawka oferty pdf_only bez szkicu zaczynają od wyboru ścieżki.
        startWithChoice: !draft && !query.step && (!baseQuote || baseQuote.kind === "pdf_only"),
        basePdf:
          baseQuote?.kind === "pdf_only" && baseQuote.pdfFilename
            ? { quoteId: baseQuote.id, filename: baseQuote.pdfFilename }
            : null,
        backHref: inquiryHref,
      }}
    />
  );
}
