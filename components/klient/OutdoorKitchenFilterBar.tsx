import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import {
  buildOutdoorKitchenHref,
  hasActiveOutdoorKitchenFilter,
  type OutdoorKitchenFilter,
} from "@/lib/outdoor-kitchen-filters";
import { OUTDOOR_KITCHEN_TYPES } from "@/lib/product-technical-specs";
import { OutdoorKitchenFilterFields } from "./OutdoorKitchenFilterFields";
import type { SegmentOption } from "./SearchSegment";

interface OutdoorKitchenFilterBarProps {
  locale: string;
  filter: OutdoorKitchenFilter;
  familyTabs?: ReactNode;
}

// Lewy panel /outdoor-kitchen (ten sam układ co SaunaFilterBar): przełącznik rodziny, typ kuchni i sortowanie (spec 0090: bez ceny).
// Etykiety typu kluczowane po wartości enum (Key invariants spec 0086).
export async function OutdoorKitchenFilterBar({ locale, filter, familyTabs }: OutdoorKitchenFilterBarProps) {
  const t = await getTranslations({ locale, namespace: "OutdoorKitchenCategoryPage" });

  const allOption = (label = t("allOption")): SegmentOption => ({ value: "", label });
  const typeOptions: SegmentOption[] = [
    allOption(),
    ...OUTDOOR_KITCHEN_TYPES.map((type) => ({ value: type, label: t(`typeOption.${type}`) })),
  ];
  const sortOptions: SegmentOption[] = [
    allOption(t("sortDefault")),
    { value: "price-asc", label: t("sortPriceAsc") },
    { value: "price-desc", label: t("sortPriceDesc") },
  ];

  return (
    <nav
      aria-label={t("filtersAriaLabel")}
      className="flex flex-col gap-brand-3 lg:sticky lg:top-24 lg:col-start-1 lg:row-start-1"
    >
      {familyTabs}
      <OutdoorKitchenFilterFields
        locale={locale}
        filter={filter}
        typeOptions={typeOptions}
        sortOptions={sortOptions}
        labels={{ type: t("typeLabel"), sort: t("sortLabel") }}
      />
      {hasActiveOutdoorKitchenFilter(filter) && (
        <Link
          href={buildOutdoorKitchenHref(locale)}
          className="focus-ring w-fit rounded-data text-body font-medium text-brand-v5-muted underline underline-offset-2"
        >
          {t("clearFilters")}
        </Link>
      )}
    </nav>
  );
}
