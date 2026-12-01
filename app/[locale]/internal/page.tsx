import { BadgeCheck, Eye, Factory, FileText, FolderKanban, LifeBuoy, MessageSquareText, Plus, Users } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { ActivityFeed, AttentionItem, DashboardSection, KpiTile, formatCount } from "@/components/internal/DashboardBlocks";
import { DashboardTrendChart } from "@/components/internal/DashboardTrendChart";
import { Heading } from "@/components/ui";
import {
  getAdminActivityFeed,
  getAdminDashboardAccountCounts,
  getAdminDashboardCoreCounts,
  getAdminDashboardTrend,
  getPendingReviewSummary,
} from "@/lib/db/queries";
import { countNewSupportTickets } from "@/lib/db/support-ticket-queries";
import { captureError } from "@/lib/observability";
import { getPageviewsLast30Days } from "@/lib/observability/posthog-metrics";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

const headerDateFormatter = new Intl.DateTimeFormat("pl-PL", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Warsaw",
});

const capitalizeFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const DAY_MS = 24 * 60 * 60 * 1000;
// Poza komponentem, jak w large-orders/page.tsx (reguła react-hooks/purity).
const getNow = () => Date.now();

function waitingSince(oldestAt: Date | null, now: number): string | undefined {
  if (!oldestAt) return undefined;
  const days = Math.floor((now - oldestAt.getTime()) / DAY_MS);
  if (days < 1) return "najstarsza czeka od dziś";
  return `najstarsza czeka ${days} ${days === 1 ? "dzień" : "dni"}`;
}

// Polska odmiana: 1 sprawa czeka, 2–4 sprawy czekają, 5+ (i 12–14) spraw czeka.
function pendingPhrase(count: number): string {
  if (count === 1) return "sprawa czeka";
  const lastDigit = count % 10;
  const lastTwo = count % 100;
  if (lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 12 || lastTwo > 14)) return "sprawy czekają";
  return "spraw czeka";
}

// Licznik nowych zgłoszeń czytany osobno: błąd chowa tylko tę pozycję
// (ten sam licznik co przy „Zgłoszenia” w menu, spec 0087 AC-22).
async function readNewSupportTickets(): Promise<number | null> {
  try {
    return await countNewSupportTickets();
  } catch (error) {
    captureError(error, { path: "internal-dashboard:support-count", area: "internal", section: "dashboard" });
    return null;
  }
}

// Dashboard /internal (spec 0055 Build plan zadania 3, 4, 5, 6, 7): ten sam
// wzorzec auth co /internal/products (patrz internal/products/AGENTS.md).
// Układ od pilnego do ogólnego: „Do zrobienia” (co czeka na admina, z linkiem
// do listy), potem miary platformy, potem trend i ostatnia aktywność obok.
// Kafelek ruchu (AC-6) jest jedynym, który może zawieść niezależnie od
// reszty (PostHog nie odpowiada/limit czasu) — value: null renderuje
// "Niedostępne" zamiast liczby, bez psucia pozostałych kafelków (AC-9).
export default async function InternalDashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await auth();
  const selfHref = `/${locale}/internal`;

  if (!session) {
    redirect(`/${locale}/login?callbackUrl=${encodeURIComponent(selfHref)}`);
  }
  if (session.user.role !== "admin") {
    redirect(`/${locale}`);
  }

  const [
    { activeClientCount, activeProducerCount },
    { projectCount, inquiryCount, offerCount },
    trend,
    activity,
    pageviewsResult,
    pendingReview,
    newSupportTickets,
  ] = await Promise.all([
    getAdminDashboardAccountCounts(),
    getAdminDashboardCoreCounts(),
    getAdminDashboardTrend(),
    getAdminActivityFeed(),
    getPageviewsLast30Days(),
    getPendingReviewSummary(),
    readNewSupportTickets(),
  ]);

  const now = getNow();
  const base = `/${locale}/internal`;
  const inquiries30d = trend.reduce((sum, point) => sum + point.inquiries, 0);
  const registrations30d = trend.reduce((sum, point) => sum + point.registrations, 0);
  const pendingTotal = pendingReview.groupCount + (newSupportTickets ?? 0);
  const firstName = session.user.name?.split(" ")[0];

  return (
    <div className="flex flex-col gap-brand-5">
      <header className="flex flex-wrap items-end justify-between gap-brand-3 border-b border-brand-steel pb-brand-3">
        <div className="flex flex-col gap-1">
          <p className="text-data text-brand-technical-graphite">{capitalizeFirst(headerDateFormatter.format(now))}</p>
          <Heading level="h1">Dashboard</Heading>
          <p className="text-body text-brand-technical-graphite">
            {firstName ? `Dzień dobry, ${firstName}. ` : ""}
            {pendingTotal > 0
              ? `${formatCount(pendingTotal)} ${pendingPhrase(pendingTotal)} na Twoją decyzję.`
              : "Nic nie czeka na Twoją decyzję."}
          </p>
        </div>
        <Link
          href={`${base}/large-orders/new-own`}
          className="focus-ring inline-flex h-11 items-center gap-brand-1 rounded-marketing bg-brand-passage-blue px-brand-3 font-medium text-brand-action-foreground transition-colors hover:bg-brand-electric-plane"
        >
          <Plus className="size-4" aria-hidden="true" />
          Zapytanie ModularProjects
        </Link>
      </header>

      <DashboardSection title="Do zrobienia" description="Sprawy, które czekają na decyzję administratora.">
        <div className="grid grid-cols-1 gap-brand-2 lg:grid-cols-2">
          <AttentionItem
            icon={BadgeCheck}
            label="Inwestycje do zatwierdzenia"
            count={pendingReview.groupCount}
            detail={waitingSince(pendingReview.oldestAt, now)}
            emptyText="wszystko zatwierdzone"
            href={`${base}/large-orders?status=pending_review`}
            cta="Przejrzyj"
          />
          {newSupportTickets !== null && (
            <AttentionItem
              icon={LifeBuoy}
              label="Nowe zgłoszenia"
              count={newSupportTickets}
              detail="bez odpowiedzi"
              emptyText="brak nowych zgłoszeń"
              href={`${base}/support?status=new`}
              cta="Odpowiedz"
            />
          )}
        </div>
      </DashboardSection>

      <DashboardSection title="Platforma" description="Łączne liczby na dziś. Kafelek ze strzałką prowadzi do listy.">
        <div className="grid grid-cols-1 gap-brand-2 sm:grid-cols-2 lg:grid-cols-3">
          <KpiTile icon={Users} label="Aktywne konta klientów" value={activeClientCount} hint="bez zablokowanych i usuniętych" />
          <KpiTile
            icon={Factory}
            label="Aktywne konta producentów"
            value={activeProducerCount}
            hint="bez zablokowanych i usuniętych"
            href={`${base}/producers`}
          />
          <KpiTile
            icon={FolderKanban}
            label="Projekty"
            value={projectCount}
            hint="zapytania inwestycyjne"
            href={`${base}/large-orders`}
          />
          <KpiTile
            icon={MessageSquareText}
            label="Zapytania"
            value={inquiryCount}
            hint={`+${formatCount(inquiries30d)} w ostatnich 30 dniach`}
            href={`${base}/cases-and-inquiries`}
          />
          <KpiTile icon={FileText} label="Oferty" value={offerCount} hint="złożone przez producentów" />
          <KpiTile
            icon={Eye}
            label="Wyświetlenia stron"
            value={pageviewsResult.ok ? pageviewsResult.count : null}
            hint="ostatnie 30 dni, szczegóły w Analityce"
            href={`${base}/analytics`}
          />
        </div>
      </DashboardSection>

      <div className="grid grid-cols-1 gap-brand-3 xl:grid-cols-3">
        <section aria-label="Trend z ostatnich 30 dni" className="flex flex-col gap-brand-3 rounded-card border border-brand-steel bg-brand-warm-white p-brand-3 xl:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-brand-2">
            <div>
              <h2 className="font-display text-body-l font-semibold text-brand-foundation-navy">Trend</h2>
              <p className="text-data text-brand-technical-graphite">Ostatnie 30 dni, dziennie</p>
            </div>
            <dl className="flex gap-brand-4">
              <div className="flex flex-col">
                <dt className="inline-flex items-center gap-1.5 text-data text-brand-technical-graphite">
                  <span className="h-0.5 w-4 rounded-full bg-brand-passage-blue" aria-hidden="true" />
                  Nowe zapytania
                </dt>
                <dd className="font-display text-h3 font-semibold tabular-nums text-brand-foundation-navy">{formatCount(inquiries30d)}</dd>
              </div>
              <div className="flex flex-col">
                <dt className="inline-flex items-center gap-1.5 text-data text-brand-technical-graphite">
                  <span className="h-0.5 w-4 rounded-full bg-brand-technical-graphite" aria-hidden="true" />
                  Nowe rejestracje
                </dt>
                <dd className="font-display text-h3 font-semibold tabular-nums text-brand-foundation-navy">{formatCount(registrations30d)}</dd>
              </div>
            </dl>
          </div>
          <DashboardTrendChart data={trend} />
        </section>

        <section aria-label="Ostatnia aktywność" className="flex flex-col gap-brand-3 rounded-card border border-brand-steel bg-brand-warm-white p-brand-3">
          <div>
            <h2 className="font-display text-body-l font-semibold text-brand-foundation-navy">Ostatnia aktywność</h2>
            <p className="text-data text-brand-technical-graphite">Konta, zapytania i oferty</p>
          </div>
          <div className="max-h-[420px] overflow-y-auto pr-1">
            <ActivityFeed items={activity} now={now} />
          </div>
        </section>
      </div>
    </div>
  );
}
