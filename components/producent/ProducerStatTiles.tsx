import Link from "next/link";
import { Card, Text } from "@/components/ui";

export interface StatTile {
  key: string;
  label: string;
  value: number;
  detail?: string;
  href: string;
}

interface ProducerStatTilesProps {
  tiles: StatTile[];
}

// Liczby pod sekcjami pulpitu (spec 0074 AC-5, 0089 AC-12): jeden cichy pasek zamiast osobnych
// kafelków. Każda komórka jest linkiem (min. 44 px wysokości), liczba nie dominuje nad treścią.
export function ProducerStatTiles({ tiles }: ProducerStatTilesProps) {
  return (
    <Card padding="none" className="overflow-hidden">
      <ul className="grid divide-y divide-brand-steel/60 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {tiles.map((tile) => (
          <li key={tile.key}>
            <Link
              href={tile.href}
              className="focus-ring flex h-full flex-col gap-0.5 px-4 py-3 transition-colors hover:bg-brand-steel/20 sm:px-5"
            >
              <Text tone="muted" className="text-data">
                {tile.label}
              </Text>
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-display text-h3 font-semibold tabular-nums text-brand-foundation-navy">{tile.value}</span>
                {tile.detail && (
                  <Text as="span" tone="muted" className="text-data">
                    {tile.detail}
                  </Text>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
