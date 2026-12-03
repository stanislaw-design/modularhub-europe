import { render } from "@react-email/render";
import { getTranslations } from "next-intl/server";
import { captureError } from "@/lib/observability";
import { sendNotificationEmail } from "./send";
import { shortReference } from "./templates/reference";
import { renderTransactionalEmailText } from "./templates/text";
import { TransactionalEmail } from "./templates/TransactionalEmail";
import type { TransactionalEmailProps } from "./templates/types";

export interface NewLargeOrderForTeam {
  kind: "request" | "product";
  id: string;
  countryCode: string;
  unitCount: number;
  deadlineAt: Date;
  contactLocale: string;
  // Liczba producentów dopasowanych do zapytania wolnego (spec 0070 AC-10).
  // Brak wartości: zapytanie o produkt (idzie do producenta produktu) albo nie
  // udało się policzyć. Zero zmienia mail w alert.
  matchedProducerCount?: number;
}

function baseUrl(): string {
  return (process.env.AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

// Adres zespołu dla alertów dużych zamówień (spec 0070 Configuration required).
// Spec nazywa zmienną OPERATIONS_NOTIFY_EMAIL; ADVISOR_NOTIFY_EMAIL (spec 0048)
// jest zapasowym adresem, żeby alert nie przepadł, dopóki nowa zmienna nie
// jest ustawiona.
function teamRecipient(): string | undefined {
  return process.env.OPERATIONS_NOTIFY_EMAIL ?? process.env.ADVISOR_NOTIFY_EMAIL;
}

// Czy alerty do zespołu mają adresata. Zadanie cykliczne pyta o to przed zapisem do
// dziennika, żeby bez adresu nie "zużyć" jednorazowego alertu o terminie.
export function hasTeamRecipient(): boolean {
  return teamRecipient() !== undefined;
}

// Spec 0070 AC-24 (część): nowe zapytanie, mail do zespołu po polsku, od razu po
// złożeniu. Bez danych kontaktowych klienta w treści (link do panelu admina).
// Best effort: błąd wysyłki trafia do Sentry i nigdy nie cofa zapisu zapytania.
export async function notifyTeamOfNewLargeOrder(order: NewLargeOrderForTeam): Promise<void> {
  const to = teamRecipient();
  if (!to) return;
  try {
    const t = await getTranslations({ locale: "pl", namespace: "LargeOrderTeamNewRequestEmail" });
    const noMatch = order.matchedProducerCount === 0;
    const subject = t(noMatch ? "subjectNoMatch" : "subject", { units: order.unitCount, country: order.countryCode });
    const deadline = new Intl.DateTimeFormat("pl-PL", { dateStyle: "medium" }).format(order.deadlineAt);
    const content: TransactionalEmailProps = {
      preview: subject,
      heading: subject,
      body: [
        noMatch ? t("noMatchWarning") : undefined,
        t("intro"),
        `${t("countryLabel")}: ${order.countryCode}`,
        `${t("unitsLabel")}: ${order.unitCount}`,
        `${t("deadlineLabel")}: ${deadline}`,
        `${t("languageLabel")}: ${order.contactLocale}`,
        order.matchedProducerCount === undefined ? undefined : `${t("matchedLabel")}: ${order.matchedProducerCount}`,
      ]
        .filter((line) => line !== undefined)
        .join("\n"),
      ctaLabel: t("cta"),
      ctaHref: `${baseUrl()}/pl/internal/large-orders/${order.id}?kind=${order.kind}`,
      reference: shortReference(order.id),
    };

    await sendNotificationEmail({
      to,
      subject,
      html: await render(TransactionalEmail(content)),
      text: renderTransactionalEmailText(content),
      emailType: "large_order_team_new_request",
      entityId: order.id,
      distinctId: order.id,
    });
  } catch (error) {
    captureError(error, { path: "notifications:notifyTeamOfNewLargeOrder" });
  }
}

export interface ClientCancelledRequestForTeam {
  kind: "request" | "product";
  id: string;
  countryCode: string;
  unitCount: number;
  // Powód maila: podsumowanie było już opublikowane, albo wybór klienta czekał na B2B.
  wasPublished: boolean;
  hadPendingSelection: boolean;
}

// Spec 0070 AC-37: klient zamknął własne zapytanie. Zespół dostaje mail po polsku tylko
// wtedy, gdy ktoś już włożył pracę (opublikowane podsumowanie) albo czekał na
// zatwierdzenie B2B dla wyboru, który już nie ma sensu. Best effort, jak inne maile zespołu.
export async function notifyTeamOfClientCancelledRequest(order: ClientCancelledRequestForTeam): Promise<void> {
  if (!order.wasPublished && !order.hadPendingSelection) return;
  const to = teamRecipient();
  if (!to) return;
  try {
    const t = await getTranslations({ locale: "pl", namespace: "LargeOrderTeamClientCancelledEmail" });
    const subject = t("subject", { units: order.unitCount, country: order.countryCode });
    const content: TransactionalEmailProps = {
      preview: subject,
      heading: subject,
      body: [
        t("intro"),
        order.wasPublished ? t("publishedNote") : undefined,
        order.hadPendingSelection ? t("pendingSelectionNote") : undefined,
      ]
        .filter((line) => line !== undefined)
        .join("\n"),
      ctaLabel: t("cta"),
      ctaHref: `${baseUrl()}/pl/internal/large-orders/${order.id}?kind=${order.kind}`,
      reference: shortReference(order.id),
    };

    await sendNotificationEmail({
      to,
      subject,
      html: await render(TransactionalEmail(content)),
      text: renderTransactionalEmailText(content),
      emailType: "large_order_team_client_cancelled",
      entityId: order.id,
      distinctId: order.id,
    });
  } catch (error) {
    captureError(error, { path: "notifications:notifyTeamOfClientCancelledRequest" });
  }
}

export interface NewQuoteForTeam {
  kind: "request" | "product";
  id: string;
  countryCode: string;
  unitCount: number;
  producerName: string;
  // Spec 0095 AC-25: null to oferta pdf_only, cena jest tylko w pliku.
  totalPriceCents: number | null;
  // Spec 0077: nazwa wariantu oferty w projekcie własnym.
  variantLabel?: string | null;
}

// Spec 0070 AC-24: nowa oferta, mail do zespołu po polsku. Klient jej jeszcze nie widzi
// (bramka publikacji, AC-13), więc to jedyny sygnał, że jest co przejrzeć i opublikować.
// Best effort, jak inne maile zespołu.
export async function notifyTeamOfNewQuote(order: NewQuoteForTeam): Promise<void> {
  const to = teamRecipient();
  if (!to) return;
  try {
    const t = await getTranslations({ locale: "pl", namespace: "LargeOrderTeamNewQuoteEmail" });
    const subject = t("subject", { units: order.unitCount, country: order.countryCode });
    const total =
      order.totalPriceCents === null
        ? t("pdfOnly")
        : new Intl.NumberFormat("pl-PL", { style: "currency", currency: "EUR" }).format(order.totalPriceCents / 100);
    const content: TransactionalEmailProps = {
      preview: subject,
      heading: subject,
      body: [
        t("intro"),
        `${t("producerLabel")}: ${order.producerName}`,
        order.variantLabel ? `Wariant: ${order.variantLabel}` : undefined,
        `${t("totalLabel")}: ${total}`,
      ]
        .filter((line) => line !== undefined)
        .join("\n"),
      ctaLabel: t("cta"),
      ctaHref: `${baseUrl()}/pl/internal/large-orders/${order.id}?kind=${order.kind}`,
      reference: shortReference(order.id),
    };

    await sendNotificationEmail({
      to,
      subject,
      html: await render(TransactionalEmail(content)),
      text: renderTransactionalEmailText(content),
      emailType: "large_order_team_new_quote",
      entityId: order.id,
      distinctId: order.id,
    });
  } catch (error) {
    captureError(error, { path: "notifications:notifyTeamOfNewQuote" });
  }
}

export interface DeadlinePassedForTeam {
  kind: "request" | "product";
  id: string;
  countryCode: string;
  unitCount: number;
  activeQuoteCount: number;
}

// Spec 0070 AC-25: w dniu terminu zespół dostaje alert z liczbą ofert, także gdy ofert nie
// ma (wtedy zamyka zapytanie z powodem `expired` albo przedłuża termin). Zwraca, czy mail
// wyszedł; brak adresu zespołu to cichy brak wysyłki (false).
export async function notifyTeamOfDeadlinePassed(order: DeadlinePassedForTeam): Promise<boolean> {
  const to = teamRecipient();
  if (!to) return false;
  try {
    const t = await getTranslations({ locale: "pl", namespace: "LargeOrderTeamDeadlineEmail" });
    const subject = t("subject", { units: order.unitCount, country: order.countryCode });
    const content: TransactionalEmailProps = {
      preview: subject,
      heading: subject,
      body: [
        t("intro"),
        `${t("offersLabel")}: ${order.activeQuoteCount}`,
        order.activeQuoteCount === 0 ? t("noOffersNote") : undefined,
      ]
        .filter((line) => line !== undefined)
        .join("\n"),
      ctaLabel: t("cta"),
      ctaHref: `${baseUrl()}/pl/internal/large-orders/${order.id}?kind=${order.kind}`,
      reference: shortReference(order.id),
    };

    return await sendNotificationEmail({
      to,
      subject,
      html: await render(TransactionalEmail(content)),
      text: renderTransactionalEmailText(content),
      emailType: "large_order_team_deadline",
      entityId: order.id,
      distinctId: order.id,
    });
  } catch (error) {
    captureError(error, { path: "notifications:notifyTeamOfDeadlinePassed" });
    return false;
  }
}

export interface ClientCancelledGroupPosition {
  id: string;
  positionIndex: number;
  // Nazwa inspiracji; null przy własnym projekcie.
  name: string | null;
  unitCount: number;
  wasPublished: boolean;
  hadPendingSelection: boolean;
}

export interface ClientCancelledGroupForTeam {
  groupId: string;
  countryCode: string;
  closed: ClientCancelledGroupPosition[];
}

// Spec 0092 AC-25: klient anulował całą inwestycję. Jeden zbiorczy mail zamiast jednego na każde
// zamknięte zapytanie, z tym samym warunkiem co mail pojedynczy (0070): wysyłamy, gdy choć jedna
// zamknięta pozycja miała opublikowane podsumowanie albo wybór czekający na połączenie.
export async function notifyTeamOfClientCancelledGroup(group: ClientCancelledGroupForTeam): Promise<void> {
  if (!group.closed.some((position) => position.wasPublished || position.hadPendingSelection)) return;
  const to = teamRecipient();
  if (!to) return;
  try {
    const t = await getTranslations({ locale: "pl", namespace: "LargeOrderTeamClientCancelledGroupEmail" });
    const subject = t("subject", { count: group.closed.length, country: group.countryCode });
    const content: TransactionalEmailProps = {
      preview: subject,
      heading: subject,
      body: t("intro"),
      items: group.closed.map((position) => ({
        title: `${position.positionIndex}. ${position.name ?? t("ownProject")}`,
        detail: [
          t("unitsDetail", { count: position.unitCount }),
          position.wasPublished ? t("publishedNote") : undefined,
          position.hadPendingSelection ? t("pendingSelectionNote") : undefined,
        ]
          .filter((line) => line !== undefined)
          .join(" · "),
        href: `${baseUrl()}/pl/internal/large-orders/${position.id}?kind=request`,
      })),
      ctaLabel: t("cta"),
      ctaHref: `${baseUrl()}/pl/internal/large-orders`,
      reference: shortReference(group.groupId),
    };

    await sendNotificationEmail({
      to,
      subject,
      html: await render(TransactionalEmail(content)),
      text: renderTransactionalEmailText(content),
      emailType: "large_order_team_client_cancelled_group",
      entityId: group.groupId,
      distinctId: group.groupId,
    });
  } catch (error) {
    captureError(error, { path: "notifications:notifyTeamOfClientCancelledGroup" });
  }
}
