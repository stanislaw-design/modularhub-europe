"use client";

import { useState } from "react";
import type { CountryCode, Project } from "@/lib/data/types";
import type { CompareKind } from "@/lib/compare-rows";
import type { FamilyFilterValue } from "@/lib/product-family-groups";
import type { SizeThreshold } from "@/lib/size-thresholds";
import { ScrollReveal, Stack } from "@/components/ui";
import { CompareSelectionBar } from "./CompareSelectionBar";
import { EmptyResults } from "./EmptyResults";
import { ResultCard } from "./ResultCard";
import { ResultsHeader } from "./ResultsHeader";

const MAX_COMPARE = 3;

export interface ResultItem {
  project: Project;
  countryName: string;
}

interface ResultsSelectionProps {
  serverItems: ResultItem[];
  locale: string;
  countryCode?: CountryCode;
  /** Nieużywane od spec 0090 (pasek shortlisty do starego zapytania zniknął); zostaje do kroku porządkowego. */
  sizeMin?: SizeThreshold;
  sizeMax?: SizeThreshold;
  family: FamilyFilterValue;
  /** Strona kategorii (spec 0068) renderuje własny <h1>, więc pomija ResultsHeader,
   * którego <h1> by go dublował. */
  hideHeader?: boolean;
  /** Adres przycisku czyszczenia filtrów w pustym stanie (spec 0068 AC-2). */
  emptyClearHref?: string;
  /** Rodzaj porównania (spec 0068 AC-12). Bez niego porównanie jest dostępne
   * tylko dla family "dom", jak dotąd (spec 0044). */
  compareKind?: CompareKind;
}

// Nagłówek i pusty stan (dawniej po stronie serwera w page.tsx) żyją teraz tutaj
// (spec 0016 AC-14); serverItems są już przefiltrowane i posortowane przez
// page.tsx (getProjects + sortResults), więc ten komponent tylko je renderuje.
export function ResultsSelection({
  serverItems,
  locale,
  countryCode,
  family,
  hideHeader = false,
  emptyClearHref,
  compareKind,
}: ResultsSelectionProps) {
  // Spec 0090 AC-14: zaznaczenie "do zapytania" i pasek shortlisty prowadzący do starego zapytania
  // zniknęły; zapytanie idzie przez /project-request. Zostaje tylko porównanie (spec 0044 AC-4),
  // które znika w kawałku 2.
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const items = serverItems;
  const effectiveCompareKind = compareKind ?? (family === "dom" ? "dom" : undefined);
  const showCompare = effectiveCompareKind !== undefined;

  function toggleCompare(id: string) {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((existing) => existing !== id);
      if (prev.length >= MAX_COMPARE) return prev;
      return [...prev, id];
    });
  }

  const compareLimitReached = compareIds.length >= MAX_COMPARE;

  if (items.length === 0) {
    return (
      <div className="pb-24">
        <EmptyResults locale={locale} family={family} clearHref={emptyClearHref} />
      </div>
    );
  }

  return (
    <Stack gap={5}>
      {!hideHeader && <ResultsHeader locale={locale} count={items.length} family={family} />}
      {showCompare && compareIds.length > 0 && (
        <CompareSelectionBar
          locale={locale}
          selectedIds={compareIds}
          maxSelected={MAX_COMPARE}
          countryCode={countryCode}
          kind={effectiveCompareKind}
          onClear={() => setCompareIds([])}
        />
      )}
      {/* Clearance for ResultsFilterBar, permanently pinned to the bottom
          (spec less polish, see components/klient/AGENTS.md). */}
      <div className="pb-24">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] gap-brand-4">
          {items.map(({ project, countryName }, index) => (
            <ScrollReveal
              key={project.id}
              className="h-full"
              style={{ transitionDelay: `${Math.min(index * 60, 480)}ms` }}
            >
              <ResultCard
                project={project}
                countryName={countryName}
                locale={locale}
                compareSelected={showCompare ? compareIds.includes(project.id) : undefined}
                compareSelectionDisabled={compareLimitReached && !compareIds.includes(project.id)}
                onToggleCompare={showCompare ? () => toggleCompare(project.id) : undefined}
                countryCode={countryCode}
                favorite={{}}
              />
            </ScrollReveal>
          ))}
        </div>
      </div>
    </Stack>
  );
}
