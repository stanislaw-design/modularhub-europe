import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { FilterGroup, FilterLink } from "@/components/internal/FilterChips";
import { SupportStatusPill } from "@/components/internal/SupportStatusPill";
import { Heading, Stack, Text } from "@/components/ui";
import { getSupportTicketsForAdmin } from "@/lib/db/support-ticket-queries";
import type { SupportStatus } from "@/lib/support-ticket-specs";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

const FILTERS: { value: string; label: string; statuses: SupportStatus[] }[] = [
  { value: "open", label: "Otwarte", statuses: ["new", "in_progress"] },
  { value: "new", label: "Nowe", statuses: ["new"] },
  { value: "in_progress", label: "W toku", statuses: ["in_progress"] },
  { value: "resolved", label: "Rozwiązane", statuses: ["resolved"] },
  { value: "all", label: "Wszystkie", statuses: [] },
];

const ROLE_LABEL = { producer: "Producent", client: "Inwestor", guest: "Gość" } as const;

// Lista zgłoszeń z Pomocy (spec 0087 AC-22): najnowsze na górze, domyślnie nowe i w toku.
export default async function InternalSupportPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const { locale } = await params;
  const { status: statusParam } = await searchParams;
  const session = await auth();
  const selfHref = `/${locale}/internal/support`;

  if (!session) {
    redirect(`/${locale}/login?callbackUrl=${encodeURIComponent(selfHref)}`);
  }
  if (session.user.role !== "admin") {
    redirect(`/${locale}`);
  }

  const filter = FILTERS.find((f) => f.value === statusParam) ?? FILTERS[0];
  const [tickets, categories] = await Promise.all([
    getSupportTicketsForAdmin(filter.statuses),
    getTranslations({ locale: "pl", namespace: "SupportCategories" }),
  ]);
  const dateFormat = new Intl.DateTimeFormat("pl-PL", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Warsaw" });

  return (
    <Stack gap={5}>
      <div className="flex flex-wrap items-center justify-between gap-x-brand-5 gap-y-brand-3">
        <Heading level="h1">Zgłoszenia</Heading>
        <FilterGroup label="Status">
          {FILTERS.map((f) => (
            <FilterLink key={f.value} href={`${selfHref}?status=${f.value}`} active={f.value === filter.value} label={f.label} />
          ))}
        </FilterGroup>
      </div>
      {tickets.length === 0 ? (
        <Text tone="muted">Brak zgłoszeń w tym widoku.</Text>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[52rem] border-collapse text-body">
            <thead>
              <tr className="border-b border-brand-steel text-left text-label uppercase tracking-[0.08em] text-brand-technical-graphite">
                <th scope="col" className="p-brand-2 font-medium">Numer</th>
                <th scope="col" className="p-brand-2 font-medium">Status</th>
                <th scope="col" className="p-brand-2 font-medium">Kategoria</th>
                <th scope="col" className="p-brand-2 font-medium">Kto</th>
                <th scope="col" className="p-brand-2 font-medium">Strona</th>
                <th scope="col" className="p-brand-2 font-medium">Zrzuty</th>
                <th scope="col" className="p-brand-2 font-medium">Utworzone</th>
              </tr>
            </thead>
            <tbody>
              {tickets.map((ticket) => (
                <tr key={ticket.id} className="relative border-b border-brand-steel/50 align-middle hover:bg-brand-steel/20">
                  <td className="whitespace-nowrap p-brand-2 font-medium">
                    <Link href={`${selfHref}/${ticket.id}`} className="focus-ring rounded-data after:absolute after:inset-0 hover:underline">
                      {ticket.reference}
                    </Link>
                  </td>
                  <td className="p-brand-2">
                    <SupportStatusPill status={ticket.status} />
                  </td>
                  <td className="p-brand-2">{categories(ticket.category)}</td>
                  <td className="p-brand-2">
                    <span className="block">{ROLE_LABEL[ticket.actorKind]}</span>
                    <span className="block break-all text-data text-brand-technical-graphite">{ticket.contactEmail}</span>
                  </td>
                  <td className="max-w-[14rem] truncate p-brand-2 text-data">{ticket.pagePath ?? "brak"}</td>
                  <td className="p-brand-2">{ticket.attachmentCount}</td>
                  <td className="whitespace-nowrap p-brand-2">{dateFormat.format(ticket.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Stack>
  );
}
