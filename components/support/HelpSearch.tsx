"use client";

import { Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { createContext, type ReactNode, useContext, useEffect, useId, useMemo, useState } from "react";
import { Accordion, type AccordionItem, Input } from "@/components/ui";
import { matchesQuery, normalizeSearchText } from "@/lib/help/normalize";

// Spec 0091 AC-3 do AC-5: wyszukiwarka Pomocy działa w przeglądarce na indeksie zbudowanym
// na serwerze. Zaczyna z pustą frazą, więc render serwerowy (i przeglądarka bez JavaScriptu)
// pokazuje wszystko; ukrywanie zaczyna się dopiero po wpisaniu tekstu.

export interface HelpSearchEntry {
  kind: "tutorial" | "faq";
  id: string;
  // Już znormalizowany (normalizeSearchText) tekst do porównania.
  text: string;
}

interface HelpSearchState {
  query: string;
  setQuery: (value: string) => void;
  active: boolean;
  matchedIds: ReadonlySet<string>;
  totalMatches: number;
  resultsId: string;
}

const HelpSearchContext = createContext<HelpSearchState | null>(null);

function useHelpSearch(): HelpSearchState {
  const state = useContext(HelpSearchContext);
  if (!state) throw new Error("Komponenty wyszukiwarki Pomocy wymagają HelpSearchProvider.");
  return state;
}

const entryKey = (kind: HelpSearchEntry["kind"], id: string) => `${kind}:${id}`;

export function HelpSearchProvider({ index, children }: { index: HelpSearchEntry[]; children: ReactNode }) {
  const [query, setQuery] = useState("");
  const resultsId = useId();
  const active = normalizeSearchText(query) !== "";
  const matchedIds = useMemo(() => {
    const matched = new Set<string>();
    if (!active) return matched;
    for (const entry of index) {
      if (matchesQuery(entry.text, query)) matched.add(entryKey(entry.kind, entry.id));
    }
    return matched;
  }, [index, query, active]);

  const value = useMemo(
    () => ({ query, setQuery, active, matchedIds, totalMatches: matchedIds.size, resultsId }),
    [query, active, matchedIds, resultsId],
  );
  return <HelpSearchContext.Provider value={value}>{children}</HelpSearchContext.Provider>;
}

// Pole, przycisk „Wyczyść” i licznik wyników ogłaszany czytnikom ekranu (AC-4).
export function HelpSearchBox({ surface = "v3" }: { surface?: "v3" | "v5" }) {
  const t = useTranslations("HelpTutorials");
  const { query, setQuery, active, totalMatches, resultsId } = useHelpSearch();
  const inputId = `${resultsId}-input`;

  // Pole jest niekontrolowane (bez `value`), więc tekst wpisany zanim strona „ożyła” zostaje w polu.
  // Po hydracji wczytujemy go do stanu, żeby filtr zgadzał się z tym, co widać w polu.
  useEffect(() => {
    const element = document.getElementById(inputId);
    if (element instanceof HTMLInputElement && element.value !== "") setQuery(element.value);
  }, [inputId, setQuery]);

  function clear() {
    const element = document.getElementById(inputId);
    if (element instanceof HTMLInputElement) element.value = "";
    setQuery("");
  }

  return (
    <div role="search" className="flex flex-col gap-brand-1">
      <label htmlFor={inputId} className="sr-only">
        {t("searchLabel")}
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-brand-2 top-1/2 size-4 -translate-y-1/2 text-brand-technical-graphite" aria-hidden="true" />
        <Input
          id={inputId}
          type="search"
          surface={surface}
          aria-describedby={resultsId}
          placeholder={t("searchPlaceholder")}
          autoComplete="off"
          // Własny przycisk „Wyczyść” zastępuje krzyżyk przeglądarki.
          className="pl-10 pr-24 [&::-webkit-search-cancel-button]:hidden"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape" && query !== "") {
              event.preventDefault();
              clear();
            }
          }}
        />
        {query !== "" && (
          <button
            type="button"
            onClick={clear}
            className="focus-ring absolute right-brand-1 top-1/2 flex -translate-y-1/2 items-center gap-1 rounded-data px-brand-1 py-1 text-body text-brand-technical-graphite hover:text-brand-foundation-navy"
          >
            <X className="size-4" aria-hidden="true" />
            {t("searchClear")}
          </button>
        )}
      </div>
      <p id={resultsId} aria-live="polite" className="min-h-6 text-label text-brand-technical-graphite">
        {active ? t("searchResults", { count: totalMatches }) : ""}
      </p>
    </div>
  );
}

// Karta poradnika: znika, gdy fraza nie pasuje do jej tekstu.
export function HelpSearchTutorial({ id, children }: { id: string; children: ReactNode }) {
  const { active, matchedIds } = useHelpSearch();
  const hidden = active && !matchedIds.has(entryKey("tutorial", id));
  return <div hidden={hidden}>{children}</div>;
}

// Sekcja (nagłówek i zawartość) znika, gdy żaden z jej wpisów nie pasuje (AC-4).
export function HelpSearchSection({ kind, ids, children }: { kind: HelpSearchEntry["kind"]; ids: string[]; children: ReactNode }) {
  const { active, matchedIds } = useHelpSearch();
  const hidden = active && !ids.some((id) => matchedIds.has(entryKey(kind, id)));
  return (
    <section hidden={hidden} className="flex flex-col gap-brand-3">
      {children}
    </section>
  );
}

// FAQ: pasujące pytania zostają i są rozwinięte, reszta znika (AC-4).
export function HelpFaqList({ items, variant, surface }: { items: AccordionItem[]; variant: "card" | "ruled"; surface: "v3" | "v5" }) {
  const { active, matchedIds } = useHelpSearch();
  if (!active) return <Accordion items={items} variant={variant} surface={surface} />;
  const visible = items.filter((item) => matchedIds.has(entryKey("faq", item.id)));
  return <Accordion items={visible} variant={variant} surface={surface} openIds={visible.map((item) => item.id)} />;
}

// „Nic nie znaleźliśmy” z linkiem do formularza zgłoszenia (AC-4).
export function HelpSearchEmpty({ surface = "v3" }: { surface?: "v3" | "v5" }) {
  const t = useTranslations("HelpTutorials");
  const { active, totalMatches } = useHelpSearch();
  if (!active || totalMatches > 0) return null;
  return (
    <div
      className={`flex flex-col gap-brand-1 rounded-card border p-brand-3 ${
        surface === "v5" ? "border-brand-v5-line bg-brand-v5-surface" : "border-brand-steel bg-brand-warm-white"
      }`}
    >
      <p className="text-body-l font-semibold">{t("noResultsTitle")}</p>
      <p className="text-body text-brand-technical-graphite">{t("noResultsHelp")}</p>
      <a href="#report" className="focus-ring w-fit rounded-data text-body font-medium underline underline-offset-4">
        {t("noResultsReport")}
      </a>
    </div>
  );
}
