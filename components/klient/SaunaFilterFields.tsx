"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SAUNA_SEATING_THRESHOLDS, buildSaunaHref, type SaunaFilter } from "@/lib/sauna-filters";
import { SearchSegment, type SegmentOption } from "./SearchSegment";

interface SaunaFilterFieldsProps {
  locale: string;
  filter: SaunaFilter;
  seatingOptions: SegmentOption[];
  seatingLabel: string;
}

// Pole filtra /sauna z tym samym przyciskiem "Szukaj" co ResultsFilterBar:
// wybór w liście zmienia tylko lokalny stan, a adres (jedyne źródło stanu
// filtra, spec 0068) zmienia się dopiero po kliknięciu "Szukaj". Wartość ""
// to opcja "wszystkie".
export function SaunaFilterFields({ locale, filter, seatingOptions, seatingLabel }: SaunaFilterFieldsProps) {
  const t = useTranslations("ResultsFilterBar");
  const router = useRouter();
  const [seating, setSeating] = useState(filter.seatingMin === undefined ? "" : String(filter.seatingMin));

  function handleSearch() {
    const seatingMin = SAUNA_SEATING_THRESHOLDS.find((threshold) => String(threshold) === seating);
    router.push(buildSaunaHref(locale, { seatingMin }), { scroll: false });
  }

  return (
    <div className="flex w-full flex-col divide-y divide-brand-v5-line rounded-v5-card border border-brand-v5-line bg-brand-v5-surface shadow-sm sm:flex-row sm:divide-x sm:divide-y-0 lg:flex-col lg:divide-x-0 lg:divide-y">
      <SearchSegment
        label={seatingLabel}
        value={seating}
        options={seatingOptions}
        onChange={setSeating}
        placeholder={seatingOptions[0]?.label ?? seatingLabel}
        ariaLabel={seatingLabel}
        surface="v5"
      />
      <div className="flex items-center justify-center p-brand-2 lg:p-brand-3">
        <button
          type="button"
          onClick={handleSearch}
          aria-label={t("searchAriaLabel")}
          className="focus-ring flex size-12 shrink-0 items-center justify-center gap-2 rounded-full bg-brand-v5-amber text-brand-v5-amber-foreground transition-colors hover:bg-brand-v5-amber-strong lg:h-12 lg:w-full lg:rounded-v5-pill lg:text-body lg:font-semibold"
        >
          <Search className="size-5" aria-hidden="true" />
          <span className="hidden lg:inline" aria-hidden="true">
            {t("searchAriaLabel")}
          </span>
        </button>
      </div>
    </div>
  );
}
