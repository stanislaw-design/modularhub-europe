"use client";

import type { CountryCode, Project } from "@/lib/data/types";
import type { FamilyFilterValue } from "@/lib/product-family-groups";
import type { SizeThreshold } from "@/lib/size-thresholds";
import { ScrollReveal, Stack } from "@/components/ui";
import { EmptyResults } from "./EmptyResults";
import { ResultCard } from "./ResultCard";
import { ResultsHeader } from "./ResultsHeader";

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
}: ResultsSelectionProps) {
  // Spec 0090 AC-14, AC-22: bez zaznaczania do zapytania i bez porównania; zapytanie idzie przez
  // /project-request.
  const items = serverItems;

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
                countryCode={countryCode}
              />
            </ScrollReveal>
          ))}
        </div>
      </div>
    </Stack>
  );
}
