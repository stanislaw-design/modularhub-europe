import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  SAUNA_SEATING_THRESHOLDS,
  buildSaunaHref,
  hasActiveSaunaFilter,
  type SaunaFilter,
} from "@/lib/sauna-filters";
import { SaunaFilterFields } from "./SaunaFilterFields";
import type { SegmentOption } from "./SearchSegment";

interface SaunaFilterBarProps {
  locale: string;
  filter: SaunaFilter;
  /** Przełącznik Domy / Więcej niż dom (FamilyTabs, składa go strona), nad polami filtra. */
  familyTabs?: ReactNode;
}

// Filtry strony /sauna: lewy, przyklejony panel jak w ResultsFilterBar (od `lg`,
// niżej blok nad wynikami), stan tylko w URL. Spec 0090 AC-12: jedynym filtrem
// jest wielkość (liczba miejsc), bez ceny, producenta i sortowania.
export async function SaunaFilterBar({ locale, filter, familyTabs }: SaunaFilterBarProps) {
  const t = await getTranslations({ locale, namespace: "SaunaCategoryPage" });

  const seatingOptions: SegmentOption[] = [
    { value: "", label: t("allOption") },
    ...SAUNA_SEATING_THRESHOLDS.map((threshold) => ({
      value: String(threshold),
      label: t("seatingOption", { count: threshold }),
    })),
  ];

  return (
    <nav
      aria-label={t("filtersAriaLabel")}
      className="flex flex-col gap-brand-3 lg:sticky lg:top-24 lg:col-start-1 lg:row-start-1"
    >
      {familyTabs}
      <SaunaFilterFields
        locale={locale}
        filter={filter}
        seatingOptions={seatingOptions}
        seatingLabel={t("seatingLabel")}
      />
      {hasActiveSaunaFilter(filter) && (
        <Link
          href={buildSaunaHref(locale)}
          className="focus-ring w-fit rounded-data text-body font-medium text-brand-v5-muted underline underline-offset-2"
        >
          {t("clearFilters")}
        </Link>
      )}
    </nav>
  );
}
