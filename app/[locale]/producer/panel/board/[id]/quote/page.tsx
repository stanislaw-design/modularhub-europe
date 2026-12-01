import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { QuoteWizard } from "@/components/producent/quote-wizard/QuoteWizard";
import { Heading, Stack, Text } from "@/components/ui";
import {
  getOwnActiveQuotesForForm,
  getProducerIdForUser,
  getProducerVolumeVerificationStatus,
  getProjectRequestForBoardDetail,
  getQuoteDraft,
} from "@/lib/db/queries";
import { requirePanelProducerSession } from "@/lib/panel-session";
import { draftPayloadToFormValues, emptyQuoteFormValues, parseQuoteWizardStep, quoteVariantKey } from "@/lib/quote-draft";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
export const instant = false;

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
  const [session, t, tDetail] = await Promise.all([
    requirePanelProducerSession(locale, `${requestHref}/quote`),
    getTranslations("QuoteWizard"),
    getTranslations("ProducerBoardDetailPage"),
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
  const activeQuotes = await getOwnActiveQuotesForForm(producerId, link);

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
    </Stack>
  );
}
