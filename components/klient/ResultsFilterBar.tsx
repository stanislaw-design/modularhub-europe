"use client";

import { Dialog, DialogBackdrop, DialogPanel } from "@headlessui/react";
import { Filter, Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { buildResultsHref, type ResultsFilter } from "@/lib/results-filters";
import { SIZE_THRESHOLDS, type SizeThreshold } from "@/lib/size-thresholds";
import { usedPositions } from "@/lib/request-cart";
import { useBottomBarLeading } from "./BottomBarSlot";
import { SearchSegment, type SegmentOption } from "./SearchSegment";
import { useHydrated, useRequestCart } from "./useRequestCart";

interface ResultsFilterBarProps {
  locale: string;
  filter: ResultsFilter;
  /** FamilyTabs/CategoryFilterBar/SubcategoryFilterBar (server components,
   * page.tsx composes them in) — rendered only inside the mobile bottom
   * sheet below, so results start right at the top of the phone screen. */
  mobileFilters: ReactNode;
  /** Same nodes again, shown only from `lg` up above the search fields in the
   * left sidebar (below `lg` page.tsx keeps them in the content column). */
  sidebarFilters?: ReactNode;
  /** Spec 0090 AC-11: metraż tylko dla rodzin, które go mają (bez saun, kuchni, ekranów). */
  showSizeFields?: boolean;
}

const sizeOptions: SegmentOption[] = SIZE_THRESHOLDS.map((threshold) => ({
  value: String(threshold),
  label: `${threshold} m²`,
}));

// Ściana inspiracji (spec 0090 AC-11): jedyne pola to metraż od/do. Lokalny stan,
// nawigacja dopiero po kliknięciu "Szukaj"; rodzina przychodzi przez `filter`
// (FamilyTabs ją ustawia osobno). Bez sortowania i wyszukiwania po słowie.
export function ResultsFilterBar({ locale, filter, mobileFilters, sidebarFilters, showSizeFields = true }: ResultsFilterBarProps) {
  const t = useTranslations("ResultsFilterBar");
  const router = useRouter();
  const [min, setMin] = useState<number | null>(filter.sizeMin ?? null);
  const [max, setMax] = useState<number | null>(filter.sizeMax ?? null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const inlineBarRef = useRef<HTMLDivElement>(null);
  // Starts false (Filtruj shown) so it's already there for the SSR-rendered
  // first paint, before this effect can even run — the one case that
  // matters most, since below `sm` the inline row is `display:none` and
  // never intersects, so this only ever flips true on `sm` and up, where
  // Filtruj then fades out for as long as the inline row is still on
  // screen and back in once it scrolls out of view.
  const [inlineBarVisible, setInlineBarVisible] = useState(false);

  useEffect(() => {
    const el = inlineBarRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setInlineBarVisible(entry.isIntersecting));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Spec 0092 AC-5: przy niepustym koszyku przycisk filtrów idzie do jednego paska z koszykiem
  // (RequestCartBar), zamiast rysować drugi pasek nad nim.
  const cart = useRequestCart();
  const hydrated = useHydrated();
  const cartActive = hydrated && usedPositions(cart) > 0;
  const pillVisibleOnWide = showSizeFields && !inlineBarVisible;

  const sizeMaxOptions = sizeOptions.filter((option) => min === null || Number(option.value) >= min);
  const activeFilterCount = [min, max].filter((value) => value !== null).length;

  function handleMinChange(value: string) {
    const next = Number(value);
    setMin(next);
    setMax((prev) => (prev !== null && prev < next ? null : prev));
  }

  function handleSearch() {
    const merged: ResultsFilter = {
      family: filter.family,
      sizeMin: min === null ? undefined : (min as SizeThreshold),
      sizeMax: max === null ? undefined : (max as SizeThreshold),
    };
    router.push(buildResultsHref(locale, merged));
  }


  const sizeMinField = (
    <SearchSegment
      label={t("sizeMinLabel")}
      value={min === null ? null : String(min)}
      onChange={handleMinChange}
      options={sizeOptions}
      placeholder={t("anyPlaceholder")}
      ariaLabel={t("sizeMinLabel")}
      surface="v5"
    />
  );
  const sizeMaxField = (
    <SearchSegment
      label={t("sizeMaxLabel")}
      value={max === null ? null : String(max)}
      onChange={(value) => setMax(Number(value))}
      options={sizeMaxOptions}
      placeholder={t("anyPlaceholder")}
      ariaLabel={t("sizeMaxLabel")}
      surface="v5"
    />
  );

  useBottomBarLeading(
    <button
      type="button"
      onClick={() => setMobileOpen(true)}
      className={`focus-ring inline-flex h-12 items-center gap-2 rounded-v5-pill border border-brand-v5-line bg-brand-v5-surface px-brand-3 text-body font-semibold text-brand-v5-ink hover:bg-brand-v5-line/40 ${
        pillVisibleOnWide ? "" : "sm:hidden"
      }`}
    >
      <Filter className="size-4" aria-hidden="true" />
      {t("filterTrigger")}
      {activeFilterCount > 0 && (
        <span className="flex size-5 items-center justify-center rounded-full bg-brand-v5-ink/10 text-label font-semibold">
          {activeFilterCount}
        </span>
      )}
    </button>,
    cartActive,
    [pillVisibleOnWide, activeFilterCount, t],
  );

  return (
    <>
      {/* Od `sm`: pola metrażu w rzędzie nad siatką (od `lg` w lewym,
          przyklejonym panelu razem z rodziną). Poniżej `sm` żyją tylko w
          arkuszu na dole ekranu (Dialog niżej), dzielą z nim stan `min`/`max`. */}
      <div className="hidden sm:block lg:sticky lg:top-24 lg:col-start-1 lg:row-start-1 lg:flex lg:flex-col lg:gap-brand-4">
        {sidebarFilters && <div className="hidden flex-col gap-brand-3 lg:flex">{sidebarFilters}</div>}
        {showSizeFields && (
          <div
            ref={inlineBarRef}
            className="hidden w-full flex-col divide-y divide-brand-v5-line rounded-[2.5rem] border border-brand-v5-line bg-brand-v5-surface shadow-sm sm:flex sm:flex-row sm:items-stretch sm:divide-x sm:divide-y-0 lg:flex-col lg:divide-x-0 lg:divide-y lg:rounded-v5-card"
          >
            {sizeMinField}
            {sizeMaxField}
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
        )}
      </div>

      {/* Pigułka "Filtruj" przypięta do dołu ekranu otwiera arkusz z rodziną i
          metrażem. Poniżej `sm` jest zawsze (jedyna droga do filtrów); od `sm`
          pojawia się dopiero, gdy rząd pól wyżej zniknie z ekranu. Bez pól
          metrażu (rodzina bez metrażu) wyżej jest tylko rodzina, więc pigułka
          zostaje wyłącznie na telefonie. */}
      {!cartActive && (
      <div
        aria-hidden={inlineBarVisible}
        className={`results-filter-bar fixed inset-x-0 bottom-0 z-30 flex justify-center border-t border-brand-v5-line bg-brand-v5-surface/95 p-brand-2 backdrop-blur transition-all duration-300 ease-out ${
          showSizeFields ? "" : "sm:hidden"
        } ${inlineBarVisible ? "pointer-events-none translate-y-full opacity-0" : "translate-y-0 opacity-100"}`}
      >
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="focus-ring flex items-center gap-2 rounded-v5-pill bg-brand-v5-amber px-brand-4 py-brand-2 text-body font-semibold text-brand-v5-amber-foreground hover:bg-brand-v5-amber-strong"
        >
          <Filter className="size-4" aria-hidden="true" />
          {t("filterTrigger")}
          {activeFilterCount > 0 && (
            <span className="flex size-5 items-center justify-center rounded-full bg-brand-v5-amber-foreground/15 text-label font-semibold">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>
      )}

      <Dialog open={mobileOpen} onClose={setMobileOpen} className="relative z-50">
        <DialogBackdrop
          transition
          className="fixed inset-0 bg-brand-v5-night/40 transition duration-200 ease-out data-[closed]:opacity-0"
        />
        <div className="fixed inset-x-0 bottom-0 flex max-h-[85vh] flex-col">
          <DialogPanel
            transition
            className="flex max-h-[85vh] flex-col gap-brand-4 overflow-y-auto rounded-t-[2rem] bg-brand-v5-surface p-brand-4 shadow-xl transition duration-200 ease-out data-[closed]:translate-y-full"
          >
            <div className="flex items-center justify-between">
              <span className="text-body font-semibold text-brand-v5-ink">{t("filterTrigger")}</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label={t("closeFilters")}
                className="focus-ring flex items-center justify-center rounded-data p-1 text-brand-v5-ink hover:opacity-70"
              >
                <X className="size-6" aria-hidden="true" />
              </button>
            </div>
            <div className="flex flex-col gap-brand-3">{mobileFilters}</div>
            {showSizeFields && (
              <>
                <div className="flex flex-col divide-y divide-brand-v5-line rounded-v5-card border border-brand-v5-line">
                  {sizeMinField}
                  {sizeMaxField}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleSearch();
                    setMobileOpen(false);
                  }}
                  className="focus-ring flex items-center justify-center gap-2 rounded-v5-pill bg-brand-v5-amber px-brand-4 py-brand-3 text-body font-semibold text-brand-v5-amber-foreground hover:bg-brand-v5-amber-strong"
                >
                  <Search className="size-4" aria-hidden="true" />
                  {t("applyFilters")}
                </button>
              </>
            )}
          </DialogPanel>
        </div>
      </Dialog>
    </>
  );
}
