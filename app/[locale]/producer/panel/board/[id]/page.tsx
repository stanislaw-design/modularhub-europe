import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { MarkProjectRequestViewed } from "@/components/panel/MarkSeen";
import { InquiryAttachmentsPanel } from "@/components/inquiry-attachments/InquiryAttachmentsPanel";
import { getInquiryAttachmentLabels } from "@/components/inquiry-attachments/getInquiryAttachmentLabels";
import { AnswerChecklist } from "@/components/producent/AnswerChecklist";
import { PlatformVariantsPanel } from "@/components/producent/PlatformVariantsPanel";
import { RequestBrief } from "@/components/producent/RequestBrief";
import { Button, Heading, Stack, StatusPill, Text } from "@/components/ui";
import {
  getProducerIdForUser,
  getProducerVolumeVerificationStatus,
  getProjectRequestForBoardDetail,
  getQuoteDraft,
  getQuoteDraftVariantKeys,
} from "@/lib/db/queries";
import { listInquiryAttachments, listSharedGroupAttachments } from "@/lib/inquiry-attachment-actions";
import { resolveProductHref } from "@/lib/product-family-groups";
import { requirePanelProducerSession } from "@/lib/panel-session";
import { briefRows, buildAnswerChecklist } from "@/lib/request-brief";
import { readRequestBrief } from "@/lib/request-brief-server";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

const dateFormatter = new Intl.DateTimeFormat("pl-PL", { dateStyle: "medium" });

// "Teraz" dla dni do terminu ofert; osobna funkcja tylko dla reguły react-hooks/purity.
const getNow = () => Date.now();

// Szczegóły ogłoszenia z tablicy (spec 0062 AC-4): pełne dane do wyceny, bez
// kontaktu (maskowanie na poziomie zapytania SQL, getProjectRequestForBoardDetail),
// plus status własnej wyceny tego producenta, jeśli już ją złożył.
// Spec 0093 AC-18 do AC-23: układ RequestBrief (nagłówek, pasek liczb, „Co wycenić”, zakres,
// uwagi, kontekst, pliki) z kolumną: przycisk oferty, ostrzeżenie o kraju, „Na co odpowiedzieć”.
export default async function ProducerBoardDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ draft?: string }>;
}) {
  const [{ locale, id }, query] = await Promise.all([params, searchParams]);
  const selfHref = `/${locale}/producer/panel/board/${id}`;
  const [session, t, tForm] = await Promise.all([
    requirePanelProducerSession(locale, selfHref),
    getTranslations("ProducerBoardDetailPage"),
    getTranslations("QuoteForm"),
  ]);

  const producerId = await getProducerIdForUser(session.user.id);
  const volumeStatus = producerId
    ? await getProducerVolumeVerificationStatus(producerId)
    : null;
  const detail = producerId
    ? await getProjectRequestForBoardDetail(id, producerId)
    : null;
  // Spec 0077 AC-9: projekt własny ModularHub omija bramkę weryfikacji wolumenowej
  // (dopasowanie robi wiersz include), zapytania klientów działają jak dawniej.
  if (volumeStatus !== "approved" && !detail?.isPlatformOwned) {
    redirect(`/${locale}/producer/panel/board`);
  }
  if (!detail) {
    notFound();
  }
  const isPlatform = detail.isPlatformOwned;
  // Pliki inwestora (spec 0070 AC-31): lista liczona tą samą regułą dopasowania co zapytanie.
  // Spec 0092 AC-18, AC-22: pliki wspólne inwestycji czytane przez to zapytanie, nigdy po id grupy.
  const [attachments, sharedAttachments, attachmentLabels] = await Promise.all([
    listInquiryAttachments("request", id),
    listSharedGroupAttachments(id),
    getInquiryAttachmentLabels(locale),
  ]);
  // Znacznik „pliki zmienione” (0070 AC-33) pokazujemy raz: przy plikach zapytania, a gdy ich
  // nie ma, przy plikach wspólnych (zmiana pliku wspólnego też ustawia attachments_changed_at).
  const showOwnFiles = attachments.length > 0 || (detail.filesChangedAfterOwnQuote && sharedAttachments.length === 0);
  const inspiration = detail.inspiration;
  const inspirationHref = inspiration?.product
    ? resolveProductHref(
        inspiration.product.family,
        inspiration.product.id,
        locale,
        inspiration.product.slug,
        inspiration.product.spaSubcategory,
      )
    : null;

  // Zepsuty jsonb nie psuje strony (sekcja znika), błąd idzie do Sentry (AC-26).
  const brief = readRequestBrief(id, detail, { path: selfHref, viewer: "producer" });
  const checklist = buildAnswerChecklist(briefRows(brief), brief.site);

  const ownQuoteStatusLabel: Record<string, string> = {
    active: t("ownQuoteStatusActive"),
    accepted: t("ownQuoteStatusAccepted"),
    rejected: t("ownQuoteStatusRejected"),
    superseded: t("ownQuoteStatusSuperseded"),
  };
  const trustSignalLabel: Record<typeof detail.trustSignal, string> = {
    new: t("trustSignalNew"),
    complete: t("trustSignalComplete"),
  };

  const isLocked = detail.ownQuoteStatus === "accepted";
  const showQuoteForm =
    !isPlatform && !isLocked && detail.acceptingQuotes && !detail.ownQuotePublished;
  // Spec 0095 AC-1, AC-16: oferta składana w kreatorze na osobnej stronie, szkic ma pierwszeństwo.
  const draft = showQuoteForm && producerId ? await getQuoteDraft(producerId, { projectRequestId: id }, "") : null;
  const draftVariantKeys =
    isPlatform && producerId && detail.acceptingQuotes ? await getQuoteDraftVariantKeys(producerId, id) : [];
  const ownQuoteStatusTone: Record<
    string,
    "approved" | "conditional" | "blocked"
  > = {
    active: "conditional",
    accepted: "approved",
    rejected: "blocked",
    superseded: "conditional",
  };

  const headerExtras = (
    <>
      {isPlatform ? (
        <Text as="span" className="font-medium">
          {`${t("platformBuyerLabel")}: ${t("platformBuyerValue")}`}
        </Text>
      ) : (
        <StatusPill status={detail.trustSignal === "complete" ? "approved" : "conditional"}>
          {`${t("trustSignalLabel")}: ${trustSignalLabel[detail.trustSignal]}`}
        </StatusPill>
      )}
      <Text as="span" tone="muted">
        {dateFormatter.format(detail.createdAt)}
      </Text>
    </>
  );

  // AC-22: kolumna obok treści (na telefonie nad nią). Formularz oferty bez zmian.
  const aside = (
    <>
      <div className="flex flex-col gap-brand-2 rounded-card border border-brand-steel p-brand-3">
        {isPlatform && <Text tone="muted">{t("platformIntro")}</Text>}
        {isPlatform && detail.selectionDone && (
          <StatusPill status={detail.ownQuoteSelected ? "approved" : "conditional"}>
            {detail.ownQuoteSelected ? t("platformSelected") : t("platformSelectionDone")}
          </StatusPill>
        )}
        {!isPlatform && detail.ownQuoteStatus && (
          <div className="flex flex-wrap items-center gap-brand-2">
            <Text as="span" tone="muted">
              {t("ownQuoteStatusLabel")}
            </Text>
            <StatusPill status={ownQuoteStatusTone[detail.ownQuoteStatus] ?? "conditional"}>
              {ownQuoteStatusLabel[detail.ownQuoteStatus] ?? detail.ownQuoteStatus}
            </StatusPill>
          </div>
        )}
        {detail.ownQuotePublished && detail.acceptingQuotes && !isLocked && (
          <Text tone="muted">{t("ownQuotePublishedNote")}</Text>
        )}
        {!isPlatform && !showQuoteForm && !isLocked && !detail.ownQuotePublished && (
          <Text tone="muted">{t("quotesClosedNote")}</Text>
        )}
        {detail.acceptingQuotes && (query.draft === "saved" || query.draft === "discarded") && (
          <p role="status" className="font-sans text-body text-status-approved">
            {query.draft === "saved" ? t("draftSavedNotice") : t("draftDiscardedNotice")}
          </p>
        )}
        {showQuoteForm && (
          <Stack gap={1}>
            <Button as="a" href={`${selfHref}/quote`} className="w-full">
              {draft ? t("continueDraft") : detail.ownQuoteStatus !== null ? tForm("openRevision") : tForm("open")}
            </Button>
            {draft && (
              <Text variant="label" tone="muted">
                {t("draftSavedAt", { date: dateFormatter.format(draft.updatedAt) })}
              </Text>
            )}
          </Stack>
        )}
      </div>
      {!detail.deliversToCountry && (
        <Text as="p" className="text-status-conditional">
          {t("notDeliveringNote")}{" "}
          <Link
            href={`/${locale}/producer/panel/capacity`}
            className="focus-ring rounded-data font-medium text-brand-passage-blue hover:underline"
          >
            {t("notDeliveringLink")}
          </Link>
        </Text>
      )}
      <AnswerChecklist items={checklist} />
    </>
  );

  const beforeContent =
    isPlatform && detail.platformContact ? (
      <section className="flex flex-col gap-brand-3">
        <Heading level="h3">{t("platformContactHeading")}</Heading>
        <dl className="grid grid-cols-1 gap-x-brand-4 gap-y-brand-3 sm:grid-cols-2 lg:grid-cols-3">
          <Fact label={t("platformContactName")} value={detail.platformContact.name} />
          <Fact label={t("platformContactEmail")} value={detail.platformContact.email} />
          {detail.platformContact.phone && <Fact label={t("platformContactPhone")} value={detail.platformContact.phone} />}
        </dl>
      </section>
    ) : null;

  const hasFiles = showOwnFiles || sharedAttachments.length > 0;
  const files = hasFiles ? (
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
      {/* Spec 0088 AC-15: zapis „otwarte” po zamontowaniu, dostęp sprawdzony powyżej i w akcji. */}
      <MarkProjectRequestViewed requestId={id} />
      <Link
        href={`/${locale}/producer/panel/board`}
        className="focus-ring inline-flex w-fit items-center gap-brand-1 rounded-data text-body text-brand-technical-graphite hover:text-brand-foundation-navy"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("backToBoard")}
      </Link>

      <RequestBrief
        brief={brief}
        now={getNow()}
        inspirationHref={inspirationHref}
        showMatch
        headerExtras={headerExtras}
        aside={aside}
        beforeContent={beforeContent}
        files={files}
      />

      {isPlatform && (
        <PlatformVariantsPanel
          projectRequestId={detail.id}
          variants={detail.ownVariants}
          locale={locale}
          acceptingQuotes={detail.acceptingQuotes}
          draftVariantKeys={draftVariantKeys}
        />
      )}
    </Stack>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-brand-1">
      <Text as="dt" variant="label" tone="muted">
        {label}
      </Text>
      <Text as="dd">{value}</Text>
    </div>
  );
}
