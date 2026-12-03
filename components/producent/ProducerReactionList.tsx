import { AlertTriangle, ChevronDown, ChevronRight, Clock, Trophy, XCircle, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Button, Card, Heading, Stack, Text } from "@/components/ui";

// decision: klient wybrał ofertę (wyróżniony pasek), action: termin mija, info: oferta przegrała,
// warning: moce produkcyjne do uzupełnienia.
export type ReactionTone = "action" | "decision" | "warning" | "info";

export interface ReactionRow {
  key: string;
  tone: ReactionTone;
  title: string;
  detail?: string;
  href: string;
  // Konkretna akcja wiersza („Wyceń”, „Zobacz wynik”), nie ogólne „Otwórz”.
  cta: string;
}

interface ProducerReactionListProps {
  heading: string;
  emptyMessage: string;
  rows: ReactionRow[];
  // Etykieta rozwijania z liczbą ukrytych wierszy, np. „Pokaż więcej (2)” (spec 0089 AC-8).
  showMoreLabel: string;
  visibleCount?: number;
}

const TONE_ICON: Record<Exclude<ReactionTone, "decision">, { icon: LucideIcon; className: string }> = {
  action: { icon: Clock, className: "text-status-conditional" },
  info: { icon: XCircle, className: "text-brand-technical-graphite" },
  warning: { icon: AlertTriangle, className: "text-status-conditional" },
};

// Wygrana to najlepsza wiadomość na pulpicie: osobny pasek z jednym głównym przyciskiem.
function WinBanner({ row }: { row: ReactionRow }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-brand-2 rounded-card border border-status-approved/40 bg-status-approved/10 px-4 py-4 sm:px-5">
      <Trophy className="size-5 shrink-0 text-status-approved" aria-hidden="true" />
      <div className="min-w-0 flex-1 basis-48">
        <Text className="font-semibold">{row.title}</Text>
        {row.detail && (
          <Text tone="muted" className="text-data">
            {row.detail}
          </Text>
        )}
      </div>
      <Button as="a" href={row.href} size="md" className="shrink-0">
        {row.cta}
      </Button>
    </div>
  );
}

// Zwykły wiersz: cały jest jednym linkiem, ikona według rodzaju, po prawej słowo akcji.
function ReactionItem({ row }: { row: ReactionRow }) {
  const { icon: Icon, className } = TONE_ICON[row.tone === "decision" ? "action" : row.tone];
  return (
    <li>
      <Link
        href={row.href}
        className="focus-ring group flex min-h-16 items-center gap-3 px-4 py-3 transition-colors hover:bg-brand-steel/20 sm:px-5"
      >
        <Icon className={`size-5 shrink-0 ${className}`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <Text className="font-medium">{row.title}</Text>
          {row.detail && (
            <Text tone="muted" className="truncate text-data">
              {row.detail}
            </Text>
          )}
        </div>
        <span className="hidden shrink-0 text-data font-medium text-brand-foundation-navy group-hover:underline sm:inline">
          {row.cta}
        </span>
        <ChevronRight className="size-4 shrink-0 text-brand-technical-graphite" aria-hidden="true" />
      </Link>
    </li>
  );
}

function RowList({ rows }: { rows: ReactionRow[] }) {
  if (rows.length === 0) return null;
  return (
    <Card padding="none" className="overflow-hidden">
      <ul className="flex flex-col divide-y divide-brand-steel/60">
        {rows.map((row) => (
          <ReactionItem key={row.key} row={row} />
        ))}
      </ul>
    </Card>
  );
}

// Lista „Najważniejsze akcje” na pulpicie producenta (spec 0089 AC-6 do AC-8). Znaczenie niesie
// tekst, ikona jest dodatkiem. Pierwsze `visibleCount` wierszy widać od razu, reszta jest pod
// natywnym <details>/<summary> (działa bez JavaScriptu i z klawiatury, czytnik ekranu dostaje
// stan rozwinięcia). Wybrane oferty (grupa 1) stoją pierwsze, więc pasek wygranej zawsze jest u góry.
export function ProducerReactionList({
  heading,
  emptyMessage,
  rows,
  showMoreLabel,
  visibleCount = 3,
}: ProducerReactionListProps) {
  const visible = rows.slice(0, visibleCount);
  const hidden = rows.slice(visibleCount);
  const wins = visible.filter((row) => row.tone === "decision");
  const others = visible.filter((row) => row.tone !== "decision");

  return (
    <section>
      <Stack gap={1}>
        <Heading level="h2" className="text-body-l">
          {heading}
        </Heading>
        {rows.length === 0 ? (
          <Card padding="md">
            <Text tone="muted">{emptyMessage}</Text>
          </Card>
        ) : (
          <Stack gap={1}>
            {wins.map((row) => (
              <WinBanner key={row.key} row={row} />
            ))}
            <RowList rows={others} />
            {hidden.length > 0 && (
              <details className="group">
                <summary className="focus-ring inline-flex min-h-11 cursor-pointer list-none items-center gap-brand-1 rounded-data text-data font-medium text-brand-foundation-navy hover:underline [&::-webkit-details-marker]:hidden">
                  {showMoreLabel}
                  <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="mt-brand-1">
                  <RowList rows={hidden} />
                </div>
              </details>
            )}
          </Stack>
        )}
      </Stack>
    </section>
  );
}
