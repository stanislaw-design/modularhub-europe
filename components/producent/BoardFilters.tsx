"use client";

import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button, Checkbox, Select, type SelectOption } from "@/components/ui";
import { BOARD_SORTS, DEFAULT_BOARD_SORT, parseBoardSort } from "@/lib/board-sort";

const ALL = "all";

interface BoardFiltersProps {
  countries: { code: string; name: string }[];
  projectTypes: string[];
  families: string[];
  labels: {
    projectType: Record<string, string>;
    family: Record<string, string>;
  };
}

// Filtry i sortowanie tablicy ogłoszeń (URL search params, nie stan komponentu): zmiana
// filtra albo sortowania zeruje stronę, a widok można wkleić jako link. Bez filtra statusu:
// producent nie widzi statusu zapytania (spec 0070 AC-22).
export function BoardFilters({ countries, projectTypes, families, labels }: BoardFiltersProps) {
  const t = useTranslations("ProducerPanelBoardPage");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(searchParams.toString());
    if (value === ALL) next.delete(key);
    else next.set(key, value);
    next.delete("page");
    const query = next.toString();
    router.push(query ? `${pathname}?${query}` : pathname);
  }

  function build(label: string, key: string, options: SelectOption<string>[]) {
    return (
      <div className="flex min-w-48 flex-1 flex-col gap-brand-1">
        <span id={`board-filter-${key}`} className="text-label text-brand-technical-graphite">
          {label}
        </span>
        <Select
          aria-labelledby={`board-filter-${key}`}
          value={searchParams.get(key) ?? ALL}
          onChange={(value) => setParam(key, value)}
          options={[{ value: ALL, label: t("filterAll") }, ...options]}
        />
      </div>
    );
  }

  const hasFilters = ["country", "type", "family", "mine"].some((key) => searchParams.has(key));
  // „Wyczyść filtry” zdejmuje filtry, ale zostawia wybrane sortowanie.
  const sortParam = searchParams.get("sort");
  const clearHref = sortParam ? `${pathname}?sort=${encodeURIComponent(sortParam)}` : pathname;
  const sortLabels: Record<(typeof BOARD_SORTS)[number], string> = {
    newest: t("sortNewest"),
    oldest: t("sortOldest"),
    "deadline-soon": t("sortDeadlineSoon"),
    "deadline-late": t("sortDeadlineLate"),
  };

  return (
    <div role="group" aria-label={t("filtersAriaLabel")} className="flex flex-wrap items-end gap-brand-3">
      {build(t("columnCountry"), "country", countries.map((c) => ({ value: c.code, label: c.name })))}
      {build(t("columnProjectType"), "type", projectTypes.map((v) => ({ value: v, label: labels.projectType[v] ?? v })))}
      {build(t("columnFamilies"), "family", families.map((v) => ({ value: v, label: labels.family[v] ?? v })))}
      <div className="flex min-w-48 flex-1 flex-col gap-brand-1">
        <span id="board-filter-sort" className="text-label text-brand-technical-graphite">
          {t("sortLabel")}
        </span>
        <Select
          aria-labelledby="board-filter-sort"
          value={parseBoardSort(sortParam)}
          // Domyślne sortowanie nie trafia do adresu, żeby zwykły link do tablicy był krótki.
          onChange={(value) => setParam("sort", value === DEFAULT_BOARD_SORT ? ALL : value)}
          options={BOARD_SORTS.map((value) => ({ value, label: sortLabels[value] }))}
        />
      </div>
      <label className="flex min-h-11 items-center gap-brand-2 text-body text-brand-foundation-navy">
        <Checkbox
          checked={searchParams.get("mine") === "1"}
          onChange={(event) => setParam("mine", event.target.checked ? "1" : ALL)}
        />
        {t("onlyMyCountries")}
      </label>
      {hasFilters && (
        <Button type="button" surface="v5" size="md" onClick={() => router.push(clearHref)}>
          {t("filterClear")}
        </Button>
      )}
    </div>
  );
}
