"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import type { ReactNode } from "react";
import type { ProductFamily } from "@/lib/data/types";
import { setPlannedFamilies } from "@/lib/request-cart";
import { useHydrated, useRequestCart } from "./useRequestCart";

export interface PlannedFamilyOption {
  family: ProductFamily;
  label: string;
  href: string;
}

interface PlannedFamilyTabsProps {
  options: PlannedFamilyOption[];
  active: string;
  // Dzisiejszy przełącznik rodziny (komponent serwerowy), gdy inwestor niczego nie wybrał.
  children: ReactNode;
}

// Spec 0092 AC-1: po „Co planujesz?” ściana pokazuje zakładki tylko wybranych rodzin i link
// „Pokaż wszystkie”, który czyści wybór. Ograniczenie żyje w przeglądarce, strona zostaje statyczna.
export function PlannedFamilyTabs({ options, active, children }: PlannedFamilyTabsProps) {
  const t = useTranslations("RequestCart");
  const cart = useRequestCart();
  const hydrated = useHydrated();
  const planned = hydrated ? options.filter((option) => cart.plannedFamilies.includes(option.family)) : [];
  if (planned.length === 0) return <>{children}</>;

  return (
    <div className="flex flex-col gap-brand-2">
      <nav aria-label={t("plannedTabsLabel")} className="flex flex-wrap items-center gap-brand-1">
        {planned.map((option) => {
          const current = option.family === active;
          return (
            <Link
              key={option.family}
              href={option.href}
              aria-current={current ? "page" : undefined}
              className={`focus-ring rounded-v5-pill border px-brand-3 py-brand-1 text-body font-semibold transition-colors ${
                current
                  ? "border-brand-v5-ink bg-brand-v5-ink text-brand-v5-surface"
                  : "border-brand-v5-line text-brand-v5-ink hover:border-brand-v5-ink"
              }`}
            >
              {option.label}
            </Link>
          );
        })}
      </nav>
      <button
        type="button"
        onClick={() => setPlannedFamilies([])}
        className="focus-ring w-fit rounded-data text-data font-semibold text-brand-v5-muted underline underline-offset-2 hover:text-brand-v5-ink"
      >
        {t("showAllFamilies")}
      </button>
    </div>
  );
}
