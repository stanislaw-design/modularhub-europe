import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { InquiryAttachmentsPanel } from "@/components/inquiry-attachments/InquiryAttachmentsPanel";
import { getInquiryAttachmentLabels } from "@/components/inquiry-attachments/getInquiryAttachmentLabels";
import { QuoteWizardLayout } from "@/components/producent/quote-wizard/QuoteWizardLayout";
import {
  getOwnActiveQuotesForForm,
  getProducerIdForUser,
  getProducerVolumeVerificationStatus,
  getProjectRequestForBoardDetail,
  getQuoteDraft,
} from "@/lib/db/queries";
import { listInquiryAttachments, listSharedGroupAttachments } from "@/lib/inquiry-attachment-actions";
import { requirePanelProducerSession } from "@/lib/panel-session";
import {
  draftPayloadToFormValues,
  emptyQuoteFormValues,
  parseQuoteWizardStep,
  quoteDraftBaseState,
  quoteVariantKey,
} from "@/lib/quote-draft";
import { daysUntilDeadline, titleNounKey } from "@/lib/request-brief";
import { readRequestBrief } from "@/lib/request-brief-server";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
export const instant = false;

// "Teraz" dla dni do terminu ofert; osobna funkcja tylko dla reguły react-hooks/purity.
const getNow = () => Date.now();

// Spec 0095 AC-1: kreator wyceny zapytania ModularProjects (także projektu własnego 0077) jako
// osobna strona. `?variant=<nazwa>` poprawia istniejący wariant, `?variant=new` dodaje nowy,
// `?step=1..5` otwiera krok. Dostęp jak przy wysyłce: sesja producenta, weryfikacja wolumenowa
// (poza projektem własnym), dopasowanie. Brak dostępu daje 404.
export default async function ProducerBoardQuotePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ variant?: string; step?: string }>;
}) {
  const [{ locale, id }, query] = await Promise.all([params, searchParams]);
  const requestHref = `/${locale}/producer/panel/board/${id}`;
  const [session, t, tDetail, tBrief] = await Promise.all([
    requirePanelProducerSession(locale, `${requestHref}/quote`),
    getTranslations("QuoteWizard"),
    getTranslations("ProducerBoardDetailPage"),
    getTranslations("RequestBrief"),
  ]);

  const producerId = await getProducerIdForUser(session.user.id);
  if (!producerId) notFound();
  const [volumeStatus, detail] = await Promise.all([
    getProducerVolumeVerificationStatus(producerId),
    getProjectRequestForBoardDetail(id, producerId),
  ]);
  if (!detail) notFound();
  if (volumeStatus !== "approved" && !detail.isPlatformOwned) redirect(`/${locale}/producer/panel/board`);

  const isPlatform = detail.isPlatformOwned;
  const title = detail.title ?? t("untitledRequest", { count: detail.unitCount, country: detail.countryName });

  // Powód, dla którego oferty nie da się teraz złożyć: od razu, bez formularza (AC-1).
  const blockedReason = !detail.acceptingQuotes
    ? tDetail("quotesClosedNote")
    : detail.ownQuotePublished
      ? tDetail("ownQuotePublishedNote")
      : null;

  const link = { projectRequestId: id };
  // AC-6: te same odczyty plików (i ta sama reguła dostępu) co na stronie zapytania.
  const [activeQuotes, attachments, sharedAttachments, attachmentLabels] = await Promise.all([
    getOwnActiveQuotesForForm(producerId, link),
    listInquiryAttachments("request", id),
    listSharedGroupAttachments(id),
    getInquiryAttachmentLabels(locale),
  ]);
  const brief = readRequestBrief(id, detail, { path: `${requestHref}/quote`, viewer: "producer" });
  const daysLeft = daysUntilDeadline(brief.deadlineAt, getNow());
  const showOwnFiles = attachments.length > 0 || (detail.filesChangedAfterOwnQuote && sharedAttachments.length === 0);

  // AC-9: klucz szkicu. Przy projekcie własnym `?variant=<nazwa>` wskazuje aktywny wariant.
  const variantParam = query.variant?.trim() ?? "";
  const isVariantRevision = isPlatform && variantParam !== "" && variantParam !== "new";
  const variantKey = isVariantRevision ? quoteVariantKey(variantParam) : "";
  const baseQuote = isPlatform
    ? isVariantRevision
      ? activeQuotes.find((quote) => quoteVariantKey(quote.variantLabel) === variantKey)
      : undefined
    : activeQuotes[0];

  const draft = blockedReason ? null : await getQuoteDraft(producerId, link, variantKey);
  // Wariant wycofany: strona istnieje tylko wtedy, gdy został po nim szkic (AC-11).
  if (isVariantRevision && !baseQuote && !draft) notFound();
  const variantName = baseQuote?.variantLabel ?? variantParam;
  const draftBase = draft ? quoteDraftBaseState(draft.baseQuoteId, baseQuote?.id ?? null) : "current";
  // AC-8, AC-10: szkic ma pierwszeństwo, bez szkicu start z aktualnej oferty dla klucza.
  const initialValues = draft
    ? draftPayloadToFormValues(draft.payload)
    : (baseQuote?.initialValues ?? emptyQuoteFormValues());
  if (isVariantRevision) initialValues.variantLabel = variantName;
  const initialStep = parseQuoteWizardStep(query.step) ?? (draft ? (parseQuoteWizardStep(String(draft.lastStep)) ?? 1) : 1);

  const files =
    showOwnFiles || sharedAttachments.length > 0 ? (
      <>
        {showOwnFiles && (
          <InquiryAttachmentsPanel
            kind="request"
            inquiryId={detail.id}
            items={attachments}
            viewer="producer"
            labels={attachmentLabels}
            locale={locale}
            surface="v3"
            changedAfterQuote={detail.filesChangedAfterOwnQuote}
          />
        )}
        {sharedAttachments.length > 0 && (
          <InquiryAttachmentsPanel
            kind="group"
            inquiryId={detail.id}
            items={sharedAttachments}
            viewer="producer"
            labels={attachmentLabels}
            locale={locale}
            surface="v3"
            shared
            contextRequestId={detail.id}
            changedAfterQuote={detail.filesChangedAfterOwnQuote && !showOwnFiles}
          />
        )}
      </>
    ) : null;

  return (
    <QuoteWizardLayout
      eyebrow={isVariantRevision ? t("eyebrowVariant", { variant: variantName }) : t("eyebrow")}
      title={title}
      summary={{
        positions: [
          {
            name: brief.inspiration?.name ?? tBrief("ownProject"),
            units: tBrief(`noun.${titleNounKey(brief)}`, { count: brief.unitCount }),
          },
        ],
        place: brief.locationDetail ? `${brief.countryName}, ${brief.locationDetail}` : brief.countryName,
        deadline: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(brief.deadlineAt),
        deadlineNote: daysLeft < 0 ? tBrief("deadlinePassed") : tBrief("daysLeft", { days: daysLeft }),
        deadlineUrgent: daysLeft >= 0 && daysLeft <= 3,
        files,
      }}
      blockedReason={blockedReason}
      wizard={{
        link,
        variantKey,
        requireVariant: isPlatform,
        variantReadOnly: isVariantRevision,
        isRevision: baseQuote !== undefined,
        initialValues,
        initialStep,
        draftRevision: draft?.revision ?? null,
        draftBase,
        // AC-22: nowa oferta i poprawka oferty pdf_only bez szkicu zaczynają od wyboru ścieżki.
        startWithChoice: !draft && !query.step && (!baseQuote || baseQuote.kind === "pdf_only"),
        basePdf:
          baseQuote?.kind === "pdf_only" && baseQuote.pdfFilename
            ? { quoteId: baseQuote.id, filename: baseQuote.pdfFilename }
            : null,
        backHref: requestHref,
      }}
    />
  );
}
