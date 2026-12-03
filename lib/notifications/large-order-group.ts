import { render } from "@react-email/render";
import { getTranslations } from "next-intl/server";
import { getProducerRecipientsForLargeOrder, type LargeOrderProducerRecipient } from "@/lib/db/large-order-recipients";
import { captureError } from "@/lib/observability";
import { intlLocaleFor, type CommunicationLocale } from "@/lib/producer-communication-locale";
import type { ProductFamily } from "@/lib/product-technical-specs";
import { sendNotificationEmail } from "./send";
import { shortReference } from "./templates/reference";
import { renderTransactionalEmailText } from "./templates/text";
import { TransactionalEmail } from "./templates/TransactionalEmail";
import type { TransactionalEmailItem, TransactionalEmailProps } from "./templates/types";

// Spec 0092 AC-19, AC-20, AC-21: jeden mail na grupę zapytań z kreatora, zamiast trzech maili na
// każde zapytanie. Każda funkcja jest best effort: błąd trafia do Sentry i nigdy nie cofa zapytań.
// Maile późniejsze (podsumowanie, połączenie) dalej idą per zapytanie, jak w 0070.

function baseUrl(): string {
  return (process.env.AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

const DATE_LOCALES: Record<string, string> = { pl: "pl-PL", en: "en-GB", de: "de-DE", nl: "nl-NL" };

export interface GroupPositionForMail {
  requestId: string;
  positionIndex: number;
  // Nazwa inspiracji; null przy własnym projekcie (wtedy mail pokazuje rodzinę).
  name: string | null;
  imageUrl: string | null;
  unitCount: number;
  family: ProductFamily;
}

// Klient poczty potrzebuje pełnego adresu obrazka. Okładki z katalogu bywają ścieżką na naszej
// domenie (/images/...), zdjęcia z R2 są już pełnym adresem https.
export function absoluteImageUrl(url: string | null): string | undefined {
  if (!url) return undefined;
  if (url.startsWith("https://") || url.startsWith("http://")) return url;
  if (url.startsWith("/")) return `${baseUrl()}${url}`;
  return undefined;
}

type Translate = (key: string, values?: Record<string, string | number>) => string;

function positionTitle(t: Translate, position: GroupPositionForMail): string {
  if (position.name) return position.name;
  return t("ownProject", { family: t(`families.${position.family}`) });
}

function positionItem(t: Translate, position: GroupPositionForMail, href?: string): TransactionalEmailItem {
  return {
    title: positionTitle(t, position),
    detail: t("unitsDetail", { count: position.unitCount }),
    imageUrl: absoluteImageUrl(position.imageUrl),
    href,
  };
}

// ---------------------------------------------------------------------------
// AC-19: potwierdzenie dla inwestora, w języku strony, jeden link do panelu.
// ---------------------------------------------------------------------------

export interface GroupReceivedForClient {
  groupId: string;
  email: string;
  name: string;
  locale: string;
  countryCode: string;
  deadlineAt: Date;
  // Spec 0094 AC-5: przy pending_review mail nie podaje terminu ofert (data jest tymczasowa).
  reviewState?: "pending_review" | "open";
  positions: GroupPositionForMail[];
}

export async function notifyClientOfGroupReceived(input: GroupReceivedForClient): Promise<void> {
  try {
    const t = (await getTranslations({ locale: input.locale, namespace: "LargeOrderClientGroupReceivedEmail" })) as unknown as Translate;
    const deadline = new Intl.DateTimeFormat(DATE_LOCALES[input.locale] ?? "pl-PL", { dateStyle: "long" }).format(input.deadlineAt);
    const callbackUrl = `/${input.locale}/panel/quotes`;
    const pending = input.reviewState === "pending_review";
    const subject = t(pending ? "subjectPending" : "subject", { count: input.positions.length });
    const content: TransactionalEmailProps = {
      preview: subject,
      heading: subject,
      body: [
        t("greeting", { name: input.name }),
        t(pending ? "introPending" : "intro", { count: input.positions.length }),
        `${t("countryLabel")}: ${input.countryCode}`,
        pending ? undefined : `${t("deadlineLabel")}: ${deadline}`,
        t("loginHint", { email: input.email }),
      ]
        .filter((line) => line !== undefined)
        .join("\n"),
      items: input.positions.map((position) => positionItem(t, position)),
      ctaLabel: t("cta"),
      ctaHref: `${baseUrl()}/${input.locale}/login?callbackUrl=${encodeURIComponent(callbackUrl)}`,
      reference: shortReference(input.groupId),
    };

    await sendNotificationEmail({
      to: input.email,
      subject,
      html: await render(TransactionalEmail(content)),
      text: renderTransactionalEmailText(content),
      emailType: "large_order_client_group_received",
      entityId: input.groupId,
      distinctId: input.groupId,
    });
  } catch (error) {
    captureError(error, { path: "notifications:notifyClientOfGroupReceived" });
  }
}

// ---------------------------------------------------------------------------
// Spec 0094 AC-9, AC-10: decyzja admina o zapytaniu z bramki, krótki mail do inwestora.
// ---------------------------------------------------------------------------

export interface GroupDecisionForClient {
  groupId: string;
  email: string;
  name: string;
  locale: string;
  positions: GroupPositionForMail[];
}

export async function notifyClientOfGroupApproved(input: GroupDecisionForClient & { deadlineAt: Date }): Promise<void> {
  try {
    const t = (await getTranslations({ locale: input.locale, namespace: "LargeOrderClientGroupApprovedEmail" })) as unknown as Translate;
    const deadline = new Intl.DateTimeFormat(DATE_LOCALES[input.locale] ?? "pl-PL", { dateStyle: "long" }).format(input.deadlineAt);
    const subject = t("subject", { count: input.positions.length });
    const content: TransactionalEmailProps = {
      preview: subject,
      heading: subject,
      body: [t("greeting", { name: input.name }), t("intro", { deadline })].join("\n"),
      items: input.positions.map((position) => positionItem(t, position)),
      ctaLabel: t("cta"),
      ctaHref: `${baseUrl()}/${input.locale}/login?callbackUrl=${encodeURIComponent(`/${input.locale}/panel/quotes`)}`,
      reference: shortReference(input.groupId),
    };
    await sendNotificationEmail({
      to: input.email,
      subject,
      html: await render(TransactionalEmail(content)),
      text: renderTransactionalEmailText(content),
      emailType: "large_order_client_group_approved",
      entityId: input.groupId,
      distinctId: input.groupId,
    });
  } catch (error) {
    captureError(error, { path: "notifications:notifyClientOfGroupApproved" });
  }
}

export async function notifyClientOfGroupRejected(input: GroupDecisionForClient & { note: string }): Promise<void> {
  try {
    const t = (await getTranslations({ locale: input.locale, namespace: "LargeOrderClientGroupRejectedEmail" })) as unknown as Translate;
    const subject = t("subject");
    const content: TransactionalEmailProps = {
      preview: subject,
      heading: subject,
      body: [t("greeting", { name: input.name }), t("intro"), `${t("noteLabel")}: ${input.note}`, t("outro")].join("\n"),
      items: input.positions.map((position) => positionItem(t, position)),
      ctaLabel: t("cta"),
      ctaHref: `${baseUrl()}/${input.locale}/project-request`,
      reference: shortReference(input.groupId),
    };
    await sendNotificationEmail({
      to: input.email,
      subject,
      html: await render(TransactionalEmail(content)),
      text: renderTransactionalEmailText(content),
      emailType: "large_order_client_group_rejected",
      entityId: input.groupId,
      distinctId: input.groupId,
    });
  } catch (error) {
    captureError(error, { path: "notifications:notifyClientOfGroupRejected" });
  }
}

// ---------------------------------------------------------------------------
// AC-20: zespół, po polsku, lista pozycji z liczbą dopasowanych producentów przy każdej.
// ---------------------------------------------------------------------------

export interface NewGroupForTeam {
  groupId: string;
  countryCode: string;
  contactLocale: string;
  deadlineAt: Date;
  // Spec 0094 AC-5: wariant "wymaga zatwierdzenia", bez terminu ofert.
  reviewState?: "pending_review" | "open";
  positions: Array<GroupPositionForMail & { matchedProducerCount?: number }>;
}

function teamRecipient(): string | undefined {
  return process.env.OPERATIONS_NOTIFY_EMAIL ?? process.env.ADVISOR_NOTIFY_EMAIL;
}

export async function notifyTeamOfNewGroup(input: NewGroupForTeam): Promise<void> {
  const to = teamRecipient();
  if (!to) return;
  try {
    const t = (await getTranslations({ locale: "pl", namespace: "LargeOrderTeamNewGroupEmail" })) as unknown as Translate;
    const noMatchCount = input.positions.filter((position) => position.matchedProducerCount === 0).length;
    const pending = input.reviewState === "pending_review";
    const subject = t(pending ? "subjectPending" : noMatchCount > 0 ? "subjectNoMatch" : "subject", {
      count: input.positions.length,
      country: input.countryCode,
    });
    const deadline = new Intl.DateTimeFormat("pl-PL", { dateStyle: "medium" }).format(input.deadlineAt);
    const content: TransactionalEmailProps = {
      preview: subject,
      heading: subject,
      body: [
        noMatchCount > 0 ? t("noMatchWarning", { count: noMatchCount }) : undefined,
        t(pending ? "introPending" : "intro"),
        `${t("countryLabel")}: ${input.countryCode}`,
        pending ? undefined : `${t("deadlineLabel")}: ${deadline}`,
        `${t("languageLabel")}: ${input.contactLocale}`,
      ]
        .filter((line) => line !== undefined)
        .join("\n"),
      items: input.positions.map((position) => ({
        ...positionItem(t, position, `${baseUrl()}/pl/internal/large-orders/${position.requestId}?kind=request`),
        detail: [
          t("unitsDetail", { count: position.unitCount }),
          position.matchedProducerCount === undefined ? undefined : t("matchedDetail", { count: position.matchedProducerCount }),
        ]
          .filter((part) => part !== undefined)
          .join(", "),
      })),
      ctaLabel: t(pending ? "ctaPending" : "cta"),
      ctaHref: `${baseUrl()}/pl/internal/large-orders`,
      reference: shortReference(input.groupId),
    };

    await sendNotificationEmail({
      to,
      subject,
      html: await render(TransactionalEmail(content)),
      text: renderTransactionalEmailText(content),
      emailType: "large_order_team_new_group",
      entityId: input.groupId,
      distinctId: input.groupId,
    });
  } catch (error) {
    captureError(error, { path: "notifications:notifyTeamOfNewGroup" });
  }
}

// ---------------------------------------------------------------------------
// AC-21: każdy dopasowany producent dostaje jeden mail z listą tylko swoich zapytań z grupy.
// ---------------------------------------------------------------------------

export interface ProducerGroupDigest {
  producerId: string;
  recipients: LargeOrderProducerRecipient[];
  positions: GroupPositionForMail[];
}

// Czyste grupowanie: dopasowanie liczone per zapytanie tą samą funkcją co dziś
// (getProducerRecipientsForLargeOrder), wynik zebrany po producencie. Producent dostaje tylko
// pozycje, do których jest dopasowany; adresy w obrębie producenta bez powtórzeń.
export function groupPositionsByProducer(
  matches: Array<{ position: GroupPositionForMail; recipients: LargeOrderProducerRecipient[] }>,
): ProducerGroupDigest[] {
  const byProducer = new Map<string, ProducerGroupDigest>();
  for (const { position, recipients } of matches) {
    for (const recipient of recipients) {
      let digest = byProducer.get(recipient.producerId);
      if (!digest) {
        digest = { producerId: recipient.producerId, recipients: [], positions: [] };
        byProducer.set(recipient.producerId, digest);
      }
      if (!digest.recipients.some((known) => known.email.toLowerCase() === recipient.email.toLowerCase())) {
        digest.recipients.push(recipient);
      }
      if (!digest.positions.some((known) => known.requestId === position.requestId)) {
        digest.positions.push(position);
      }
    }
  }
  for (const digest of byProducer.values()) digest.positions.sort((a, b) => a.positionIndex - b.positionIndex);
  return [...byProducer.values()];
}

export interface NewGroupForProducers {
  groupId: string;
  countryCode: string;
  deadlineAt: Date;
  positions: GroupPositionForMail[];
}

function boardHref(requestId: string, locale: CommunicationLocale): string {
  return `${baseUrl()}/${locale}/producer/panel/board/${requestId}`;
}

export async function notifyProducersOfNewGroup(input: NewGroupForProducers): Promise<void> {
  try {
    const matches = await Promise.all(
      input.positions.map(async (position) => ({
        position,
        recipients: await getProducerRecipientsForLargeOrder("request", position.requestId),
      })),
    );
    const digests = groupPositionsByProducer(matches);
    const failed: string[] = [];

    for (const digest of digests) {
      for (const recipient of digest.recipients) {
        const locale = recipient.locale;
        const t = (await getTranslations({ locale, namespace: "LargeOrderProducerNewGroupEmail" })) as unknown as Translate;
        const count = digest.positions.length;
        const subject = t("subject", { count, country: input.countryCode });
        const deadline = new Intl.DateTimeFormat(intlLocaleFor(locale), { dateStyle: "long" }).format(input.deadlineAt);
        const content: TransactionalEmailProps = {
          preview: subject,
          heading: subject,
          body: [t("intro", { count }), `${t("countryLabel")}: ${input.countryCode}`, `${t("deadlineLabel")}: ${deadline}`].join(
            "\n",
          ),
          items: digest.positions.map((position) => positionItem(t, position, boardHref(position.requestId, locale))),
          ctaLabel: t("cta"),
          ctaHref: count === 1 ? boardHref(digest.positions[0].requestId, locale) : `${baseUrl()}/${locale}/producer/panel/board`,
          reference: shortReference(input.groupId),
        };
        const sent = await sendNotificationEmail({
          to: recipient.email,
          subject,
          html: await render(TransactionalEmail(content)),
          text: renderTransactionalEmailText(content),
          emailType: "large_order_producer_new_group",
          entityId: input.groupId,
          distinctId: recipient.producerId,
          tracking: { producerId: recipient.producerId, recipientUserId: recipient.userId },
        });
        if (!sent) failed.push(recipient.producerId);
      }
    }
    if (failed.length > 0) {
      captureError(
        new Error(`Mail o nowej inwestycji ${input.groupId} nie doszedł do producentów: ${[...new Set(failed)].join(", ")}`),
        { path: "notifications:notifyProducersOfNewGroup" },
      );
    }
  } catch (error) {
    captureError(error, { path: "notifications:notifyProducersOfNewGroup" });
  }
}
