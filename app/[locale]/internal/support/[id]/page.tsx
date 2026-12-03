import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { auth } from "@/auth";
import { SupportAttachmentButton } from "@/components/internal/SupportAttachmentButton";
import { SupportStatusPill } from "@/components/internal/SupportStatusPill";
import { SupportTicketAdminControls } from "@/components/internal/SupportTicketAdminControls";
import { Card, Heading, Stack, Text } from "@/components/ui";
import { getSupportTicketForAdmin } from "@/lib/db/support-ticket-queries";
import { sentryEventSearchUrl } from "@/lib/observability/sentry-issues";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

const ROLE_LABEL = { producer: "Producent", client: "Inwestor", guest: "Gość (bez logowania)" } as const;
const ACCOUNT_ROLE_LABEL: Record<string, string> = { producer: "producent", client: "klient", admin: "administrator" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Szczegóły zgłoszenia (spec 0087 AC-22): cały kontekst, zrzuty przez podpisane linki,
// identyfikator błędu z linkiem do Sentry, status, notatka i „Odpowiedz” (mailto).
export default async function InternalSupportDetailPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const session = await auth();
  const selfHref = `/${locale}/internal/support/${id}`;

  if (!session) {
    redirect(`/${locale}/login?callbackUrl=${encodeURIComponent(selfHref)}`);
  }
  if (session.user.role !== "admin") {
    redirect(`/${locale}`);
  }
  if (!UUID.test(id)) notFound();

  const [ticket, categories] = await Promise.all([
    getSupportTicketForAdmin(id),
    getTranslations({ locale: "pl", namespace: "SupportCategories" }),
  ]);
  if (!ticket) notFound();

  const dateFormat = new Intl.DateTimeFormat("pl-PL", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Warsaw" });
  const sentryUrl = ticket.errorId ? sentryEventSearchUrl(ticket.errorId) : undefined;
  const replySubject = encodeURIComponent(`Re: zgłoszenie ${ticket.reference}`);
  const account = ticket.author ?? ticket.matchingAccount;

  return (
    <Stack gap={5}>
      <Link
        href={`/${locale}/internal/support`}
        className="focus-ring flex w-fit items-center gap-1 rounded-data text-data font-medium text-brand-technical-graphite hover:text-brand-foundation-navy"
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        Wszystkie zgłoszenia
      </Link>
      <div className="flex flex-wrap items-center gap-brand-2">
        <Heading level="h1">Zgłoszenie {ticket.reference}</Heading>
        <SupportStatusPill status={ticket.status} />
      </div>

      <div className="grid gap-brand-4 lg:grid-cols-[2fr_1fr]">
        <Stack gap={4}>
          <Card padding="lg">
            <Stack gap={2}>
              <Heading level="h2">Opis</Heading>
              <p className="whitespace-pre-wrap break-words text-body text-brand-foundation-navy">{ticket.description}</p>
            </Stack>
          </Card>

          <Card padding="lg">
            <Stack gap={2}>
              <Heading level="h2">Zrzuty ekranu</Heading>
              {ticket.attachments.length === 0 ? (
                <Text tone="muted">Brak zrzutów.</Text>
              ) : (
                <ul className="flex flex-col gap-brand-1">
                  {ticket.attachments.map((a) => (
                    <li key={a.id}>
                      {a.purged ? (
                        <Text tone="muted">{a.fileName} (usunięty po okresie retencji)</Text>
                      ) : (
                        <SupportAttachmentButton attachmentId={a.id} fileName={a.fileName} />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Stack>
          </Card>

          <Card padding="lg">
            <Stack gap={2}>
              <Heading level="h2">Obsługa</Heading>
              <a
                href={`mailto:${ticket.contactEmail}?subject=${replySubject}`}
                className="focus-ring w-fit rounded-data bg-brand-passage-blue px-brand-3 py-brand-1 text-body font-semibold text-brand-warm-white hover:opacity-90"
              >
                Odpowiedz
              </a>
              <SupportTicketAdminControls ticketId={ticket.id} status={ticket.status} adminNote={ticket.adminNote} />
            </Stack>
          </Card>
        </Stack>

        <Card padding="lg">
          <dl className="flex flex-col gap-brand-2 text-body">
            <Detail label="Kto">{ROLE_LABEL[ticket.actorKind]}</Detail>
            <Detail label="E-mail">
              <a href={`mailto:${ticket.contactEmail}`} className="focus-ring break-all rounded-data hover:underline">
                {ticket.contactEmail}
              </a>
            </Detail>
            {account && (
              <Detail label={ticket.author ? "Konto" : "Konto o tym e-mailu"}>
                {account.name ?? "bez nazwy"} ({ACCOUNT_ROLE_LABEL[account.role] ?? account.role})
                {account.blocked ? ", zablokowane" : ""}
              </Detail>
            )}
            <Detail label="Kategoria">{categories(ticket.category)}</Detail>
            <Detail label="Strona">{ticket.pagePath ?? "brak"}</Detail>
            <Detail label="Identyfikator błędu">
              {ticket.errorId ? (
                sentryUrl ? (
                  <a href={sentryUrl} target="_blank" rel="noopener noreferrer" className="focus-ring break-all rounded-data underline">
                    {ticket.errorId}
                  </a>
                ) : (
                  <code className="break-all">{ticket.errorId}</code>
                )
              ) : (
                "brak"
              )}
            </Detail>
            <Detail label="Język">{ticket.locale}</Detail>
            <Detail label="Przeglądarka">
              <span className="break-words text-data">{ticket.userAgent ?? "brak"}</span>
            </Detail>
            <Detail label="Utworzone">{dateFormat.format(ticket.createdAt)}</Detail>
            <Detail label="Ostatnia zmiana">{dateFormat.format(ticket.updatedAt)}</Detail>
            {ticket.resolvedAt && <Detail label="Rozwiązane">{dateFormat.format(ticket.resolvedAt)}</Detail>}
          </dl>
        </Card>
      </div>
    </Stack>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col">
      <dt className="text-label uppercase tracking-[0.08em] text-brand-technical-graphite">{label}</dt>
      <dd className="text-brand-foundation-navy">{children}</dd>
    </div>
  );
}
