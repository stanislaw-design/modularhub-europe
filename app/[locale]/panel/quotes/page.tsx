import { getTranslations } from "next-intl/server";
import { InquiryAttachmentsPanel } from "@/components/inquiry-attachments/InquiryAttachmentsPanel";
import { getInquiryAttachmentLabels } from "@/components/inquiry-attachments/getInquiryAttachmentLabels";
import { AddGroupPositionButton } from "@/components/klient/AddGroupPositionButton";
import { CancelGroupButton } from "@/components/klient/CancelGroupButton";
import { CancelRequestButton } from "@/components/klient/CancelRequestButton";
import { InvestmentGroupCard } from "@/components/klient/InvestmentGroupCard";
import { MarkProjectQuotesViewed } from "@/components/panel/MarkSeen";
import Link from "next/link";
import { PanelEmptyState } from "@/components/klient/PanelEmptyState";
import { ReopenRequestButton } from "@/components/klient/ReopenRequestButton";
import { QuoteComparisonTable } from "@/components/klient/QuoteComparisonTable";
import { RequestHeader } from "@/components/klient/RequestHeader";
import { Button, Heading, Stack, Text } from "@/components/ui";
import {
  getClientB2bDetails,
  getClientIdForUser,
  getProjectRequestsWithQuotesForClient,
  type ClientProjectRequestWithQuotes,
  type ClientRequestGroup,
  type ClientRequestWithQuotes,
} from "@/lib/db/queries";
import { listInquiryAttachments, type InquiryAttachmentItem } from "@/lib/inquiry-attachment-actions";
import type { Locale } from "@/lib/i18n/routing";
import { requirePanelClientSession } from "@/lib/panel-session";
import { BULK_REQUEST_EMAIL_LIMIT } from "@/lib/project-request-specs";
import { OWNER_ACTIVE_STATUSES } from "@/lib/project-request-statuses";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// Zamknięte zapytanie można wznowić przez 30 dni (spec 0070 AC-19), starszych nie pokazujemy.
const CLOSED_VISIBLE_DAYS = 30;
function closedVisibleCutoff(): number {
  return Date.now() - CLOSED_VISIBLE_DAYS * 24 * 60 * 60 * 1000;
}
// Powody zamknięcia, po których klient może wznowić zapytanie (zamknięte przez ModularHub nie).
const REOPENABLE_REASONS: (string | null)[] = ["client_cancelled", "no_offers", "expired"];
const ACTIVE_STATUSES: readonly ClientRequestWithQuotes["status"][] = OWNER_ACTIVE_STATUSES;
// "Teraz" dla blokady zmian plików; osobna funkcja tylko dla reguły react-hooks/purity.
const getNow = () => Date.now();

// Duże zamówienia klienta (spec 0062 AC-6, rozszerzone w 0070 AC-40 do AC-42): wszystkie
// własne project_request i bulk_product_inquiry, także bez ofert i zamknięte z ostatnich
// 30 dni, każde z czytelnym nagłówkiem, przyciskiem zamknięcia i listą otrzymanych wycen.
// Zwykłe zapytania (tabela inquiry) i sprawy doradcze nie mieszają się z tą listą ani z
// limitem trzech zapytań (ich ekran w panelu jest wyłączony, spec 0090 AC-14).
export default async function ClientPanelQuotesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const selfHref = `/${locale}/panel/quotes`;
  const [session, t] = await Promise.all([
    requirePanelClientSession(locale, selfHref),
    getTranslations({ locale, namespace: "ClientPanelQuotesPage" }),
  ]);

  const [clientId, b2b] = await Promise.all([
    getClientIdForUser(session.user.id),
    getClientB2bDetails(session.user.id),
  ]);
  const items = clientId ? await getProjectRequestsWithQuotesForClient(clientId, locale as Locale) : [];
  // Spec 0088 AC-28: komunikat nad listą, dopóki firma nie jest zweryfikowana.
  const b2bStatus = b2b?.status ?? "not_submitted";
  const verifyMessage =
    b2bStatus === "not_submitted"
      ? t("verifyNotSubmitted")
      : b2bStatus === "pending"
        ? t("verifyPending")
        : b2bStatus === "rejected"
          ? t("verifyRejected")
          : null;

  const closedCutoff = closedVisibleCutoff();
  const shown = items.filter((item) => item.status !== "closed" || (item.closedAt !== null && item.closedAt.getTime() >= closedCutoff));

  // Spec 0092 AC-24: pozycje jednej inwestycji składają się w jedną kartę, zapytania bez grupy
  // zostają pojedynczymi kartami. Inwestycja jest „zamknięta”, gdy zamknięte są wszystkie jej
  // widoczne pozycje.
  type Entry =
    | { type: "single"; item: ClientRequestWithQuotes; createdAt: number }
    | { type: "group"; group: ClientRequestGroup; items: ClientProjectRequestWithQuotes[]; createdAt: number };
  const groupEntries = new Map<string, Extract<Entry, { type: "group" }>>();
  const entries: Entry[] = [];
  for (const item of shown) {
    if (item.source === "project_request" && item.group) {
      const existing = groupEntries.get(item.group.id);
      if (existing) {
        existing.items.push(item);
      } else {
        const entry = { type: "group" as const, group: item.group, items: [item], createdAt: item.group.createdAt.getTime() };
        groupEntries.set(item.group.id, entry);
        entries.push(entry);
      }
    } else {
      entries.push({ type: "single", item, createdAt: item.createdAt.getTime() });
    }
  }
  for (const entry of groupEntries.values()) entry.items.sort((a, b) => (a.positionIndex ?? 0) - (b.positionIndex ?? 0));
  entries.sort((a, b) => b.createdAt - a.createdAt);
  const isClosedEntry = (entry: Entry) =>
    entry.type === "single" ? entry.item.status === "closed" : entry.items.every((item) => item.status === "closed");
  const current = entries.filter((entry) => !isClosedEntry(entry));
  const closed = entries.filter(isClosedEntry);
  const activeCount = items.filter((item) => ACTIVE_STATUSES.includes(item.status)).length;
  const dateFormatter = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  // Pliki zapytań (spec 0070 część D): lista i etykiety raz na stronę, nie w pętli kart.
  const attachmentLabels = await getInquiryAttachmentLabels(locale);
  const [attachmentsByRequest, attachmentsByGroup] = await Promise.all([
    Promise.all(
      shown.map(async (item) => [
        item.id,
        await listInquiryAttachments(item.source === "project_request" ? "request" : "product", item.id),
      ] as const),
    ).then((pairs) => new Map<string, InquiryAttachmentItem[]>(pairs)),
    Promise.all(
      [...groupEntries.keys()].map(async (groupId) => [groupId, await listInquiryAttachments("group", groupId)] as const),
    ).then((pairs) => new Map<string, InquiryAttachmentItem[]>(pairs)),
  ]);
  // Klient zmienia pliki tylko, dopóki zapytanie jest aktywne, bez wyboru oferty, przed
  // terminem i przed publikacją podsumowania (AC-28, AC-33).
  const nowMs = getNow();
  function canChangeFiles(item: ClientRequestWithQuotes): boolean {
    return (
      ACTIVE_STATUSES.includes(item.status) &&
      item.selectedQuoteId === null &&
      item.summaryPublishedAt === null &&
      // Spec 0094 AC-4: przy pending_review termin jest tymczasowy i nie blokuje plików.
      (item.status === "pending_review" || item.deadlineAt.getTime() >= nowMs)
    );
  }

  function renderCard(item: ClientRequestWithQuotes) {
    const kind = item.source === "project_request" ? "request" : "product";
    return (
      <Stack key={`${item.source}-${item.id}`} gap={2}>
        <div className="flex flex-wrap items-start justify-between gap-brand-3">
          <RequestHeader item={item} locale={locale} />
          {ACTIVE_STATUSES.includes(item.status) && <CancelRequestButton id={item.id} kind={kind} neverApproved={item.status === "pending_review"} />}
          {item.status === "closed" && !item.neverApproved && REOPENABLE_REASONS.includes(item.closedReason) && (
            <ReopenRequestButton id={item.id} kind={kind} />
          )}
        </div>
        {item.quotes.length === 0 ? (
          item.status !== "closed" && (
            <Text tone="muted" surface="v5">
              {item.status === "pending_review"
                ? t("noQuotesPendingReview")
                : t("noQuotesYet", { date: dateFormatter.format(item.deadlineAt) })}
            </Text>
          )
        ) : (
          <QuoteComparisonTable
            quotes={item.quotes}
            locale={locale}
            selectedQuoteId={item.selectedQuoteId}
            requestClosed={item.status === "closed"}
          />
        )}
        <InquiryAttachmentsPanel
          kind={kind}
          inquiryId={item.id}
          items={attachmentsByRequest.get(item.id) ?? []}
          viewer="client"
          labels={attachmentLabels}
          locale={locale}
          canChange={canChangeFiles(item)}
        />
      </Stack>
    );
  }

  function renderEntry(entry: Entry) {
    if (entry.type === "single") return renderCard(entry.item);
    const { group, items: positions } = entry;
    const hasActive = positions.some((item) => ACTIVE_STATUSES.includes(item.status));
    return (
      <InvestmentGroupCard
        key={`group-${group.id}`}
        group={group}
        locale={locale}
        positions={positions.map((item) => ({ item, details: renderCard(item) }))}
        actions={
          <div className="flex flex-wrap items-center gap-brand-2">
            {/* Spec 0092 AC-26: nowa pozycja w tej inwestycji (najwyżej 10 łącznie z zamkniętymi). */}
            <AddGroupPositionButton groupId={group.id} disabled={positions.length >= 10} />
            {hasActive && <CancelGroupButton groupId={group.id} />}
          </div>
        }
        files={
          <InquiryAttachmentsPanel
            kind="group"
            inquiryId={group.id}
            items={attachmentsByGroup.get(group.id) ?? []}
            viewer="client"
            labels={attachmentLabels}
            locale={locale}
            canChange={positions.some(canChangeFiles)}
            shared
          />
        }
      />
    );
  }

  return (
    <Stack gap={4}>
      {/* Spec 0088 AC-25: oznaczenie „obejrzane” po zamontowaniu; etykiety „Nowa” pokazuje ten render. */}
      <MarkProjectQuotesViewed />
      <div className="flex flex-wrap items-center justify-between gap-brand-3">
        <Heading level="h1" surface="v5">
          {t("heading")}
        </Heading>
        <Button as="a" href={`/${locale}/project-request`} surface="v5">
          {t("addRequest")}
        </Button>
      </div>
      {verifyMessage && (
        <div
          role="status"
          className={`flex flex-wrap items-center gap-x-brand-2 gap-y-1 rounded-data border p-brand-3 text-body text-brand-v5-ink ${
            b2bStatus === "pending" ? "border-brand-v5-line" : "border-status-blocked"
          }`}
        >
          <span>{verifyMessage}</span>
          {b2bStatus !== "pending" && (
            <Link
              href={`/${locale}/panel/settings#firma`}
              className="focus-ring inline-flex min-h-11 items-center rounded-data font-medium text-brand-v5-ink underline"
            >
              {t("verifyLink")}
            </Link>
          )}
        </div>
      )}
      {shown.length === 0 ? (
        <PanelEmptyState locale={locale} title={t("emptyTitle")} description={t("emptyDescription")} />
      ) : (
        <Stack gap={4}>
          <div>
            <Text surface="v5" className="font-medium">
              {t("activeCounter", { count: activeCount, max: BULK_REQUEST_EMAIL_LIMIT })}
            </Text>
            {activeCount >= BULK_REQUEST_EMAIL_LIMIT && (
              <Text surface="v5" tone="muted">
                {t("limitHint")}
              </Text>
            )}
          </div>
          {current.map(renderEntry)}
          {closed.length > 0 && (
            <Stack gap={4}>
              <Heading level="h2" surface="v5">
                {t("closedGroupHeading")}
              </Heading>
              {closed.map(renderEntry)}
            </Stack>
          )}
        </Stack>
      )}
    </Stack>
  );
}
