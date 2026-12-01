import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { InquiryAttachmentsPanel } from "@/components/inquiry-attachments/InquiryAttachmentsPanel";
import { getInquiryAttachmentLabels } from "@/components/inquiry-attachments/getInquiryAttachmentLabels";
import { QuoteRequestSummary } from "@/components/producent/quote-wizard/QuoteRequestSummary";
import { QuoteWizard } from "@/components/producent/quote-wizard/QuoteWizard";
import { Heading, Stack, Text } from "@/components/ui";
import {
  getOwnActiveQuotesForForm,
  getProducerIdForUser,
  getProducerVolumeVerificationStatus,
  getProjectRequestForBoardDetail,
  getQuoteDraft,
} from "@/lib/db/queries";
import { listInquiryAttachments, listSharedGroupAttachments } from "@/lib/inquiry-attachment-actions";
import { requirePanelProducerSession } from "@/lib/panel-session";
import { draftPayloadToFormValues, emptyQuoteFormValues, parseQuoteWizardStep, quoteVariantKey } from "@/lib/quote-draft";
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
  if (isVariantRevision && !baseQuote) notFound();

  const draft = blockedReason ? null : await getQuoteDraft(producerId, link, variantKey);
  // AC-8, AC-10: szkic ma pierwszeństwo, bez szkicu start z aktualnej oferty dla klucza.
  const initialValues = draft
    ? draftPayloadToFormValues(draft.payload)
    : (baseQuote?.initialValues ?? emptyQuoteFormValues());
  if (isVariantRevision && baseQuote) initialValues.variantLabel = baseQuote.variantLabel;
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
    <Stack gap={5}>
      <Link
        href={requestHref}
        className="focus-ring inline-flex w-fit items-center gap-brand-1 rounded-data text-body text-brand-technical-graphite hover:text-brand-foundation-navy"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("backToRequest")}
      </Link>
      <Stack gap={1}>
        <Text variant="label" tone="muted">
          {isVariantRevision ? t("eyebrowVariant", { variant: baseQuote!.variantLabel }) : t("eyebrow")}
        </Text>
        <Heading level="h1">{title}</Heading>
      </Stack>

      {/* AC-6: podsumowanie zapytania po prawej, na węższym ekranie zwinięte nad formularzem. */}
      <div className="flex flex-col gap-brand-4 xl:grid xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
        <aside className="min-w-0 xl:order-2">
          <QuoteRequestSummary
            title={title}
            positions={[
              {
                name: brief.inspiration?.name ?? tBrief("ownProject"),
                units: tBrief(`noun.${titleNounKey(brief)}`, { count: brief.unitCount }),
              },
            ]}
            place={brief.locationDetail ? `${brief.countryName}, ${brief.locationDetail}` : brief.countryName}
            deadline={new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(brief.deadlineAt)}
            deadlineNote={daysLeft < 0 ? tBrief("deadlinePassed") : tBrief("daysLeft", { days: daysLeft })}
            deadlineUrgent={daysLeft >= 0 && daysLeft <= 3}
            fullRequestHref={requestHref}
            files={files}
          />
        </aside>
        <div className="min-w-0 xl:order-1">
          {blockedReason ? (
            <div role="alert" className="flex flex-col gap-brand-2 rounded-card border border-brand-steel p-brand-4">
              <Text className="font-medium">{blockedReason}</Text>
              <Link href={requestHref} className="focus-ring w-fit rounded-data font-medium text-brand-passage-blue hover:underline">
                {t("backToRequest")}
              </Link>
            </div>
          ) : (
            <QuoteWizard
              link={link}
              variantKey={variantKey}
              requireVariant={isPlatform}
              variantReadOnly={isVariantRevision}
              isRevision={baseQuote !== undefined}
              initialValues={initialValues}
              initialStep={initialStep}
              draftRevision={draft?.revision ?? null}
              backHref={requestHref}
            />
          )}
        </div>
      </div>
    </Stack>
  );
}
