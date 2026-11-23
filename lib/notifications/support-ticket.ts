import { render } from "@react-email/render";
import { getTranslations } from "next-intl/server";
import { captureError } from "@/lib/observability";
import type { SupportActorKind, SupportCategory } from "@/lib/support-ticket-specs";
import { sendNotificationEmail } from "./send";
import { SUPPORT_PHONE } from "./templates/contact";
import { renderTransactionalEmailText } from "./templates/text";
import { TransactionalEmail } from "./templates/TransactionalEmail";
import type { TransactionalEmailProps } from "./templates/types";

// Spec 0087 AC-19: dwa maile po zapisaniu zgłoszenia. Oba best effort: błąd trafia do Sentry
// (w `sendNotificationEmail` albo tutaj) i nigdy nie cofa zapisanego zgłoszenia.

export interface SupportTicketForEmail {
  id: string;
  reference: string;
  actorKind: SupportActorKind;
  contactEmail: string;
  category: SupportCategory;
  description: string;
  pagePath: string | null;
  errorId: string | null;
  userAgent: string | null;
  locale: string;
  userId: string | null;
}

function baseUrl(): string {
  return (process.env.AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

function teamRecipient(): string | undefined {
  return process.env.OPERATIONS_NOTIFY_EMAIL ?? process.env.ADVISOR_NOTIFY_EMAIL;
}

// Potwierdzenie do autora w jego języku. Kopia opisu tylko dla zalogowanego: adres gościa nie
// jest potwierdzony, a powtarzanie cudzego tekstu na dowolny adres pozwalałoby wysyłać przez nas spam.
export async function sendSupportTicketConfirmation(ticket: SupportTicketForEmail): Promise<void> {
  try {
    const t = await getTranslations({ locale: ticket.locale, namespace: "SupportTicketConfirmationEmail" });
    const subject = t("subject", { reference: ticket.reference });
    const helpPath = ticket.actorKind === "producer" ? "producer/panel/help" : ticket.actorKind === "client" ? "panel/help" : "help";
    const content: TransactionalEmailProps = {
      preview: subject,
      heading: t("heading"),
      body: [
        t("intro", { reference: ticket.reference }),
        ticket.actorKind === "guest" ? undefined : `${t("descriptionLabel")}:\n${ticket.description}`,
        t("promise", { phone: SUPPORT_PHONE }),
      ]
        .filter((line) => line !== undefined)
        .join("\n\n"),
      ctaLabel: t("cta"),
      ctaHref: `${baseUrl()}/${ticket.locale}/${helpPath}`,
      reference: ticket.reference,
    };
    await sendNotificationEmail({
      to: ticket.contactEmail,
      subject,
      html: await render(TransactionalEmail(content)),
      text: renderTransactionalEmailText(content),
      emailType: "support_ticket_confirmation",
      entityId: ticket.id,
      distinctId: ticket.userId ?? ticket.id,
    });
  } catch (error) {
    captureError(error, { path: "notifications:sendSupportTicketConfirmation" });
  }
}

const ROLE_LABEL: Record<SupportActorKind, string> = {
  producer: "producent",
  client: "inwestor",
  guest: "gość (bez logowania)",
};

// Powiadomienie zespołu po polsku, z pełnym kontekstem i linkiem do ekranu admina.
export async function notifySupportTeamOfTicket(ticket: SupportTicketForEmail): Promise<void> {
  const to = teamRecipient();
  if (!to) return;
  try {
    const t = await getTranslations({ locale: "pl", namespace: "SupportTicketTeamEmail" });
    const categories = await getTranslations({ locale: "pl", namespace: "SupportCategories" });
    const subject = t("subject", { reference: ticket.reference, category: categories(ticket.category) });
    const content: TransactionalEmailProps = {
      preview: subject,
      heading: subject,
      body: [
        `${t("roleLabel")}: ${ROLE_LABEL[ticket.actorKind]}`,
        `${t("emailLabel")}: ${ticket.contactEmail}`,
        `${t("categoryLabel")}: ${categories(ticket.category)}`,
        `${t("pageLabel")}: ${ticket.pagePath ?? "—"}`,
        `${t("errorLabel")}: ${ticket.errorId ?? "—"}`,
        `${t("localeLabel")}: ${ticket.locale}`,
        `${t("browserLabel")}: ${ticket.userAgent ?? "—"}`,
        "",
        `${t("descriptionLabel")}:`,
        ticket.description,
      ].join("\n"),
      ctaLabel: t("cta"),
      ctaHref: `${baseUrl()}/pl/internal/support/${ticket.id}`,
      reference: ticket.reference,
    };
    await sendNotificationEmail({
      to,
      subject,
      html: await render(TransactionalEmail(content)),
      text: renderTransactionalEmailText(content),
      emailType: "support_ticket_team",
      entityId: ticket.id,
      distinctId: ticket.userId ?? ticket.id,
      replyTo: ticket.contactEmail,
    });
  } catch (error) {
    captureError(error, { path: "notifications:notifySupportTeamOfTicket" });
  }
}
