import type { RequestInspiration } from "@/lib/db/queries";
import type { ProductFamily } from "@/lib/product-technical-specs";
import {
  KIND_ROWS,
  ROW_KEYS,
  areaMatchesModel,
  kindFor,
  readPositionSpecs,
  specValueEquals,
  type PositionKind,
  type PositionRowId,
  type PositionSpecsDocument,
  type SpecValue,
} from "@/lib/project-request-position-specs";
import { parseStoredSiteScope, type SiteOfferInclude, type SiteScope } from "@/lib/project-request-site-scope";

// Spec 0093 kawałek 4: dane widoku zapytania („RequestBrief”) wspólne dla producenta i admina.
// Czyste funkcje bez importów serwerowych (typ zapytania jest tylko typem): odczyt jsonb przez
// safeParse, wiersze tabeli „W modelu / Inwestor” ze znacznikami i lista „Na co odpowiedzieć”.

export interface RequestBriefSource {
  isPlatformOwned: boolean;
  title: string | null;
  unitCount: number;
  families: readonly string[];
  spaSubcategory: string | null;
  containerSubcategory: string | null;
  projectType: string;
  countryName: string;
  locationDetail: string | null;
  deadlineAt: Date;
  startWindowFrom: string | null;
  startWindowTo: string | null;
  deliveryWindowFrom: string | null;
  deliveryWindowTo: string | null;
  intendedUse: string | null;
  intendedUseMonths: number | null;
  floorAreaM2Min: number | null;
  floorAreaM2Max: number | null;
  completionStandard: string | null;
  positionSpecs: unknown;
  siteScope: unknown;
  positionNote: string | null;
  extrasNote: string | null;
  inspiration: RequestInspiration | null;
}

export interface RequestBriefData extends Omit<RequestBriefSource, "positionSpecs" | "siteScope"> {
  // Rodzaj pozycji z rodziny i podkategorii zapytania; null przy kilku rodzinach (stare zapytania
  // 0070), wellness-combo, kontenerze bez podkategorii i outdoor-tv.
  kind: PositionKind | null;
  specs: PositionSpecsDocument | null;
  site: SiteScope | null;
}

export type BrokenBriefField = "position_specs" | "site_scope";

// AC-26: dokument, który nie przechodzi schematu (albo ma rodzaj inny niż rodzina i podkategoria
// zapytania), jest pomijany; wołający zgłasza `broken` do Sentry.
export function parseRequestBrief(source: RequestBriefSource): { brief: RequestBriefData; broken: BrokenBriefField[] } {
  const { positionSpecs, siteScope, ...rest } = source;
  const broken: BrokenBriefField[] = [];
  const family = source.families.length === 1 ? (source.families[0] as ProductFamily) : null;
  const kind = family ? kindFor(family, source.spaSubcategory ?? source.containerSubcategory) : null;

  let specs: PositionSpecsDocument | null = null;
  if (positionSpecs !== null && positionSpecs !== undefined) {
    specs = readPositionSpecs(positionSpecs);
    if (!specs || specs.kind !== kind) {
      specs = null;
      broken.push("position_specs");
    }
  }
  const site = parseStoredSiteScope(siteScope);
  if (!site.ok) broken.push("site_scope");

  return { brief: { ...rest, kind, specs, site: site.ok ? site.value : null }, broken };
}

// --- tabela „Co wycenić” (AC-19) -------------------------------------------------------------

export type BriefMark = "change" | "requirement" | null;

export type BriefRow =
  | { id: "area"; investor: { min: number | null; max: number | null }; model: number | undefined; mark: BriefMark }
  | { id: "standard"; investor: string; model: string | undefined; mark: BriefMark }
  | { id: "spec"; row: PositionRowId; key: string; investor: SpecValue; model: SpecValue | undefined; mark: BriefMark };

function markFor(hasModel: boolean, equal: boolean): BriefMark {
  if (!hasModel) return "requirement";
  return equal ? null : "change";
}

// Wiersze, gdzie inwestor nie ma preferencji, są pominięte. Kolejność z tabeli „Wiersze pozycji”;
// bez rodzaju (stare zapytanie, kontener bez podkategorii) tylko metraż i standard.
export function briefRows(brief: RequestBriefData): BriefRow[] {
  const model = brief.specs?.model ?? null;
  const investor = brief.specs?.investor ?? {};
  const order: readonly PositionRowId[] = brief.kind ? KIND_ROWS[brief.kind] : ["area", "standard"];
  const rows: BriefRow[] = [];
  for (const row of order) {
    if (row === "area") {
      if (brief.floorAreaM2Min === null && brief.floorAreaM2Max === null) continue;
      const value = typeof model?.floorAreaM2 === "number" ? model.floorAreaM2 : undefined;
      rows.push({
        id: "area",
        investor: { min: brief.floorAreaM2Min, max: brief.floorAreaM2Max },
        model: value,
        mark: markFor(value !== undefined, areaMatchesModel(brief.floorAreaM2Min, brief.floorAreaM2Max, value)),
      });
    } else if (row === "standard") {
      if (!brief.completionStandard) continue;
      const value = typeof model?.completionStandard === "string" ? model.completionStandard : undefined;
      rows.push({
        id: "standard",
        investor: brief.completionStandard,
        model: value,
        mark: markFor(value !== undefined, value === brief.completionStandard),
      });
    } else {
      for (const key of ROW_KEYS[row]) {
        const value = investor[key];
        if (value === undefined) continue;
        const modelValue = model?.[key];
        rows.push({ id: "spec", row, key, investor: value, model: modelValue, mark: markFor(modelValue !== undefined, specValueEquals(value, modelValue)) });
      }
    }
  }
  return rows;
}

// --- lista „Na co odpowiedzieć w ofercie” (AC-23) --------------------------------------------

export type ChecklistItem =
  | { type: "change" | "requirement"; row: BriefRow }
  | { type: "offer"; item: SiteOfferInclude }
  | { type: "access"; access: "difficult" | "unknown" }
  | { type: "utilitiesUnknown" };

// Stała reguła bez wiedzy branżowej: zdanie na każdy wiersz ze znacznikiem, na każde zaznaczenie
// w „Co ma być w ofercie”, przy dojeździe utrudnionym albo nieznanym i przy mediach „nie wiem”.
// Teksty zdań składa komponent (`AnswerChecklist`) w języku strony.
export function buildAnswerChecklist(rows: readonly BriefRow[], site: SiteScope | null): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  for (const row of rows) {
    if (row.mark) items.push({ type: row.mark, row });
  }
  for (const item of site?.offerIncludes ?? []) items.push({ type: "offer", item });
  if (site?.access === "difficult" || site?.access === "unknown") items.push({ type: "access", access: site.access });
  if (site?.utilities === "unknown") items.push({ type: "utilitiesUnknown" });
  return items;
}

// --- nagłówek (AC-18) ------------------------------------------------------------------------

// Klucz rzeczownika tytułu w `RequestBrief.noun`: rodzaj pozycji, a bez niego rodzina
// (wellness-combo, kontener bez podkategorii, outdoor-tv) albo „obiekt” przy kilku rodzinach.
export function titleNounKey(brief: RequestBriefData): string {
  if (brief.kind) return brief.kind;
  if (brief.families.length !== 1) return "mixed";
  if (brief.families[0] === "spa-modulowe" && brief.spaSubcategory === "wellness-combo") return "wellness-combo";
  return brief.families[0];
}

const DAY_MS = 24 * 60 * 60 * 1000;

// Dni do terminu ofert, w górę; ujemne znaczą „termin minął”.
export function daysUntilDeadline(deadlineAt: Date, now: number): number {
  const diff = deadlineAt.getTime() - now;
  return diff < 0 ? -1 : Math.ceil(diff / DAY_MS);
}
