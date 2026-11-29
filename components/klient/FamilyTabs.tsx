import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { OUTDOOR_TV_PATH, resolveFamilyGroup, type FamilyFilterValue, type ProductFamilyGroup } from "@/lib/product-family-groups";
import type { SizeThreshold } from "@/lib/size-thresholds";
import { FamilyRefineSelect } from "./FamilyRefineSelect";
import { PlannedFamilyTabs } from "./PlannedFamilyTabs";

interface FamilyTabsProps {
  locale: string;
  family: FamilyFilterValue;
  sizeMin?: SizeThreshold;
  sizeMax?: SizeThreshold;
}

// Przełącznik rodziny produktu na /wyniki (spec 0035): dwa poziomy zamiast
// dawnych trzech płaskich zakładek. Górny poziom to grupa (Domy / Więcej niż
// dom, ten sam podział co CategoryShowcase na stronie głównej); w obrębie
// grupy "Więcej niż dom" drugi poziom pozwala doprecyzować do jednej
// konkretnej podkategorii (Spa modułowe/Kontenery modułowe, spec 0039) albo
// wrócić do widoku łączonego ("Wszystko", AC-3). Zachowuje metraż przy
// przełączeniu (kraj od spec 0090 AC-11 nie jest filtrem /results).
export async function FamilyTabs({ locale, family, sizeMin, sizeMax }: FamilyTabsProps) {
  const t = await getTranslations("FamilyTabs");
  const activeGroup = resolveFamilyGroup(family);

  const groupTabs: { value: ProductFamilyGroup; label: string }[] = [
    { value: "dom", label: t("home") },
    { value: "wiecej-niz-dom", label: t("more") },
  ];
  const refineTabs: { value: FamilyFilterValue; label: string }[] = [
    { value: "wiecej-niz-dom", label: t("all") },
    { value: "spa-modulowe", label: t("spa") },
    { value: "kontenery-modulowe", label: t("containers") },
    { value: "outdoor-tv", label: t("outdoorTv") },
    { value: "outdoor-kitchen", label: t("outdoorKitchen") },
  ];

  function hrefFor(value: FamilyFilterValue): string {
    // Sauny mają własną stronę kategorii (spec 0068) z własnymi filtrami, więc
    // wybór "Sauny" prowadzi tam, a nie na /results?family=spa-modulowe.
    if (value === "spa-modulowe") return `/${locale}/sauna`;
    // Tymczasowo: Outdoor TV to tylko strona ekranów komercyjnych (OUTDOOR_TV_PATH).
    if (value === "outdoor-tv") return `/${locale}${OUTDOOR_TV_PATH}`;
    // Kuchnie ogrodowe mają własną stronę kategorii (spec 0086 AC-15).
    if (value === "outdoor-kitchen") return `/${locale}/outdoor-kitchen`;
    const params = new URLSearchParams();
    if (value !== "dom") params.set("family", value);
    if (sizeMin !== undefined) params.set("sizeMin", String(sizeMin));
    if (sizeMax !== undefined) params.set("sizeMax", String(sizeMax));
    const query = params.toString();
    return `/${locale}/results${query ? `?${query}` : ""}`;
  }

  // Spec 0092 AC-1: rodziny z „Co planujesz?” (te same co kafelki kreatora).
  const plannedOptions = [
    { family: "dom" as const, label: t("home") },
    { family: "spa-modulowe" as const, label: t("spa") },
    { family: "kontenery-modulowe" as const, label: t("containers") },
    { family: "outdoor-kitchen" as const, label: t("outdoorKitchen") },
  ].map((option) => ({ ...option, href: hrefFor(option.family) }));

  return (
    <PlannedFamilyTabs options={plannedOptions} active={family}>
    <div className="flex flex-col gap-brand-1">
      <nav aria-label={t("navAriaLabel")} className="flex gap-brand-2 border-b border-brand-v5-line">
        {groupTabs.map((tab) => {
          const isCurrent = tab.value === activeGroup;
          return (
            <Link
              key={tab.value}
              href={hrefFor(tab.value)}
              aria-current={isCurrent ? "page" : undefined}
              className={`focus-ring -mb-px border-b-2 px-brand-1 py-brand-2 text-body font-medium transition-colors ${
                isCurrent
                  ? "border-brand-v5-amber-strong text-brand-v5-ink"
                  : "border-transparent text-brand-v5-muted hover:text-brand-v5-ink"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
      {activeGroup === "wiecej-niz-dom" && (
        <FamilyRefineSelect
          label={t("refineLabel")}
          ariaLabel={t("subNavAriaLabel")}
          value={family}
          options={refineTabs.map((tab) => ({ ...tab, href: hrefFor(tab.value) }))}
        />
      )}
    </div>
    </PlannedFamilyTabs>
  );
}
