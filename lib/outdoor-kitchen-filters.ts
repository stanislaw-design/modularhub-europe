// Filtry strony kategorii /outdoor-kitchen (spec 0086, panel po lewej jak na /sauna, spec 0068). Ten sam wzorzec co
// lib/sauna-filters.ts: każde pole czyszczone osobno, zła wartość odrzucana po cichu, stan wyłącznie w URL.
// Filtrowanie idzie po już wczytanej liście kuchni (kilkanaście produktów), bez osobnego zapytania do bazy.
// Spec 0090 AC-22: bez filtra ceny; stare priceMin/priceMax w adresie są ignorowane.
import type { Project } from "@/lib/data/types";
import { OUTDOOR_KITCHEN_TYPES, type OutdoorKitchenType } from "@/lib/product-technical-specs";

export const OUTDOOR_KITCHEN_SORT_OPTIONS = ["price-asc", "price-desc"] as const;
export type OutdoorKitchenSortOption = (typeof OUTDOOR_KITCHEN_SORT_OPTIONS)[number];

export interface OutdoorKitchenFilter {
  type?: OutdoorKitchenType;
  sort?: OutdoorKitchenSortOption;
}

export function parseOutdoorKitchenSearchParams(
  searchParams: Record<string, string | string[] | undefined>,
): OutdoorKitchenFilter {
  const rawType = searchParams.type;
  const type =
    typeof rawType === "string" && (OUTDOOR_KITCHEN_TYPES as readonly string[]).includes(rawType)
      ? (rawType as OutdoorKitchenType)
      : undefined;
  const rawSort = searchParams.sort;
  const sort =
    typeof rawSort === "string" && (OUTDOOR_KITCHEN_SORT_OPTIONS as readonly string[]).includes(rawSort)
      ? (rawSort as OutdoorKitchenSortOption)
      : undefined;
  return { type, sort };
}

export function hasActiveOutdoorKitchenFilter(filter: OutdoorKitchenFilter): boolean {
  return (
    filter.type !== undefined ||
    filter.sort !== undefined
  );
}

export function buildOutdoorKitchenHref(locale: string, filter: OutdoorKitchenFilter = {}): string {
  const params = new URLSearchParams();
  if (filter.type !== undefined) params.set("type", filter.type);
  if (filter.sort !== undefined) params.set("sort", filter.sort);
  const query = params.toString();
  return query ? `/${locale}/outdoor-kitchen?${query}` : `/${locale}/outdoor-kitchen`;
}

export function filterOutdoorKitchens(projects: Project[], filter: OutdoorKitchenFilter): Project[] {
  return projects.filter((project) => !filter.type || project.outdoorKitchenTechnicalSpecs?.kitchenType === filter.type);
}
