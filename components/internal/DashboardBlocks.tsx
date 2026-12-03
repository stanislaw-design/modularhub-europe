import { ArrowRight, ArrowUpRight, CheckCircle2, FileText, MessageSquarePlus, UserPlus, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { AdminActivityFeedItem } from "@/lib/db/queries";

// Klocki dashboardu /internal: sekcja z nagłówkiem, pozycja „do zrobienia”,
// kafelek miary i feed aktywności. Tylko serwerowe, bez stanu.

const numberFormatter = new Intl.NumberFormat("pl-PL");
export const formatCount = (value: number) => numberFormatter.format(value);

export function DashboardSection({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-brand-2">
      <div className="flex flex-wrap items-end justify-between gap-brand-1">
        <div>
          <h2 className="font-display text-body-l font-semibold text-brand-foundation-navy">{title}</h2>
          {description && <p className="text-data text-brand-technical-graphite">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

// Pozycja „do zrobienia”: gdy coś czeka, akcent w kolorze marki i wyraźne
// wezwanie; gdy nic, spokojny stan z ikoną (stan nigdy tylko kolorem).
export function AttentionItem({
  icon: Icon,
  label,
  count,
  detail,
  emptyText,
  href,
  cta,
}: {
  icon: LucideIcon;
  label: string;
  count: number;
  detail?: string;
  emptyText: string;
  href: string;
  cta: string;
}) {
  const pending = count > 0;
  return (
    <Link
      href={href}
      className={`focus-ring group relative flex items-center gap-brand-2 overflow-hidden rounded-card border p-brand-3 transition-colors ${
        pending
          ? "border-brand-passage-blue/60 bg-brand-passage-blue/[0.07] hover:border-brand-passage-blue"
          : "border-brand-steel bg-brand-warm-white hover:border-brand-technical-graphite"
      }`}
    >
      {pending && <span className="absolute inset-y-0 left-0 w-1 bg-brand-passage-blue" aria-hidden="true" />}
      <span
        className={`flex size-11 shrink-0 items-center justify-center rounded-card ${
          pending ? "bg-brand-passage-blue text-brand-action-foreground" : "bg-brand-steel/50 text-brand-technical-graphite"
        }`}
        aria-hidden="true"
      >
        {pending ? <Icon className="size-5" /> : <CheckCircle2 className="size-5" />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-data text-brand-technical-graphite">{label}</span>
        <span className="flex items-baseline gap-brand-1">
          <span className="font-display text-h3 font-semibold tabular-nums text-brand-foundation-navy">{formatCount(count)}</span>
          <span className="truncate text-data text-brand-technical-graphite">{pending ? detail : emptyText}</span>
        </span>
      </span>
      <span
        className={`hidden shrink-0 items-center gap-1 text-data font-semibold sm:inline-flex ${
          pending ? "text-brand-foundation-navy" : "text-brand-technical-graphite"
        }`}
      >
        {cta}
        <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
      </span>
    </Link>
  );
}

// Kafelek miary. Z `href` cały kafelek jest linkiem do listy; `value: null`
// to źródło, które nie odpowiedziało (AC-9): „Niedostępne” zamiast liczby.
export function KpiTile({
  icon: Icon,
  label,
  value,
  hint,
  href,
}: {
  icon: LucideIcon;
  label: string;
  value: number | null;
  hint: string;
  href?: string;
}) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-brand-1">
        <span className="inline-flex min-w-0 items-center gap-brand-1 text-data text-brand-technical-graphite">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-card bg-brand-steel/50 text-brand-foundation-navy" aria-hidden="true">
            <Icon className="size-4" />
          </span>
          <span className="truncate">{label}</span>
        </span>
        {href && (
          <ArrowUpRight
            className="size-4 shrink-0 text-brand-technical-graphite transition-colors group-hover:text-brand-passage-blue"
            aria-hidden="true"
          />
        )}
      </span>
      {value === null ? (
        <span className="mt-brand-2 font-display text-body-l font-semibold text-brand-technical-graphite">Niedostępne</span>
      ) : (
        <span className="mt-brand-2 font-display text-h2 font-semibold leading-tight tabular-nums text-brand-foundation-navy">
          {formatCount(value)}
        </span>
      )}
      <span className="mt-1 text-data text-brand-technical-graphite">{value === null ? "Źródło danych nie odpowiada" : hint}</span>
    </>
  );

  const className = "flex h-full flex-col rounded-card border border-brand-steel bg-brand-warm-white p-brand-3";
  if (!href) return <div className={className}>{body}</div>;
  return (
    <Link href={href} className={`focus-ring group transition-colors hover:border-brand-technical-graphite ${className}`}>
      {body}
    </Link>
  );
}

const ACTIVITY_ICON: Record<AdminActivityFeedItem["kind"], LucideIcon> = {
  account: UserPlus,
  inquiry: MessageSquarePlus,
  offer: FileText,
};

const relativeFormatter = new Intl.RelativeTimeFormat("pl-PL", { numeric: "auto" });
const absoluteFormatter = new Intl.DateTimeFormat("pl-PL", { dateStyle: "medium", timeStyle: "short" });

function formatRelative(at: Date, now: number): string {
  const minutes = Math.round((at.getTime() - now) / 60_000);
  if (Math.abs(minutes) < 1) return "przed chwilą";
  if (Math.abs(minutes) < 60) return relativeFormatter.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relativeFormatter.format(hours, "hour");
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 7) return relativeFormatter.format(days, "day");
  return absoluteFormatter.format(at);
}

export function ActivityFeed({ items, now }: { items: AdminActivityFeedItem[]; now: number }) {
  if (items.length === 0) {
    return <p className="py-brand-3 text-center text-data text-brand-technical-graphite">Brak aktywności.</p>;
  }
  return (
    <ol className="flex flex-col">
      {items.map((item, index) => {
        const Icon = ACTIVITY_ICON[item.kind];
        const isLast = index === items.length - 1;
        return (
          <li key={item.id} className="relative flex gap-brand-2 pb-brand-2">
            {!isLast && <span className="absolute left-4 top-9 bottom-0 w-px bg-brand-steel" aria-hidden="true" />}
            <span
              className={`relative flex size-8 shrink-0 items-center justify-center rounded-full border ${
                item.kind === "offer"
                  ? "border-brand-passage-blue/60 bg-brand-passage-blue/10 text-brand-passage-blue"
                  : "border-brand-steel bg-brand-warm-white text-brand-technical-graphite"
              }`}
              aria-hidden="true"
            >
              <Icon className="size-4" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col pt-0.5">
              <span className="flex items-baseline justify-between gap-brand-1">
                <span className="text-data font-semibold text-brand-foundation-navy">{item.label}</span>
                <time
                  dateTime={item.at.toISOString()}
                  title={absoluteFormatter.format(item.at)}
                  className="shrink-0 text-label text-brand-technical-graphite"
                >
                  {formatRelative(item.at, now)}
                </time>
              </span>
              <span className="truncate text-data text-brand-technical-graphite" title={item.detail}>
                {item.detail}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
