import type { ProductFamily } from "@/lib/data/types";
import { MARKET_COUNTRY_CODES, type CountryCode } from "@/lib/countries";
import { COMPLETION_STANDARDS } from "@/lib/producer-capacity-profile-specs";
import { PROJECT_TYPES } from "@/lib/project-request-specs";
import type { GroupGeneralInput, GroupPositionInput } from "@/lib/project-request-group-specs";
import {
  areaMatchesModel,
  familyHasSubcategory,
  KIND_ROWS,
  kindFor,
  parseInvestorSpecs,
  PICKABLE_SUBCATEGORIES,
  pickKindSpecs,
  ROW_KEYS,
  rowOrigin,
  specValueEquals,
  type PositionKind,
  type PositionRowId,
  type RowOrigin,
  type SpecValues,
} from "@/lib/project-request-position-specs";
import type { InspirationModel } from "@/lib/request-cart-actions";
import type { CartItem, GeneralDraft, PositionDraft } from "@/lib/request-cart";

// Spec 0092 kawałek 2: czyste funkcje kreatora (kwartały, sprawdzanie pól, dane do wysyłki), bez
// Reacta, żeby dały się przetestować osobno.


// --- kwartały ----------------------------------------------------------------

// Najbliższe `count` kwartałów od bieżącego, w postaci "2027-Q2".
export function upcomingQuarters(now: Date = new Date(), count = 12): string[] {
  const year = now.getFullYear();
  const quarter = Math.floor(now.getMonth() / 3) + 1;
  return Array.from({ length: count }, (_, index) => {
    const offset = quarter - 1 + index;
    return `${year + Math.floor(offset / 4)}-Q${(offset % 4) + 1}`;
  });
}

function parseQuarter(id: string): { year: number; quarter: number } | null {
  const match = /^(\d{4})-Q([1-4])$/.exec(id);
  return match ? { year: Number(match[1]), quarter: Number(match[2]) } : null;
}

export function quarterStartDate(id: string): string | undefined {
  const q = parseQuarter(id);
  if (!q) return undefined;
  return `${q.year}-${String((q.quarter - 1) * 3 + 1).padStart(2, "0")}-01`;
}

export function quarterEndDate(id: string): string | undefined {
  const q = parseQuarter(id);
  if (!q) return undefined;
  const month = q.quarter * 3;
  const lastDay = new Date(Date.UTC(q.year, month, 0)).getUTCDate();
  return `${q.year}-${String(month).padStart(2, "0")}-${lastDay}`;
}

// Kwartał „od” bez „do” daje okno jednego kwartału; samo „do” daje okno od początku tego kwartału.
export function quarterWindow(from: string | null, to: string | null): { from?: string; to?: string } {
  if (!from && !to) return {};
  return { from: quarterStartDate(from ?? to!), to: quarterEndDate(to ?? from!) };
}

// --- liczby ------------------------------------------------------------------

export function toPositiveNumber(raw: string): number | undefined {
  const value = Number(raw.replace(",", ".").trim());
  return raw.trim() && Number.isFinite(value) && value > 0 ? value : undefined;
}

// --- sprawdzanie pól (kod błędu = klucz tłumaczenia) -------------------------

export type GeneralErrorKey = "country" | "projectType" | "start" | "delivery" | "months";

export function generalErrors(general: GeneralDraft): Partial<Record<GeneralErrorKey, string>> {
  const errors: Partial<Record<GeneralErrorKey, string>> = {};
  if (!general.countryCode || !(MARKET_COUNTRY_CODES as readonly string[]).includes(general.countryCode)) errors.country = "errorCountry";
  if (!general.projectType || !(PROJECT_TYPES as readonly string[]).includes(general.projectType)) errors.projectType = "errorProjectType";
  if (general.startFrom && general.startTo && general.startTo < general.startFrom) errors.start = "errorWindowOrder";
  if (general.deliveryFrom && general.deliveryTo && general.deliveryTo < general.deliveryFrom) errors.delivery = "errorWindowOrder";
  if (general.intendedUse === "seasonal") {
    const months = Number(general.intendedUseMonths);
    if (!Number.isInteger(months) || months < 1 || months > 11) errors.months = "errorMonths";
  }
  return errors;
}

// --- kontekst pozycji (spec 0093) ----------------------------------------------

// Rodzina, podkategoria, rodzaj i wartości modelu jednej pozycji. Pozycja z inspiracji bierze je z
// serwera (getInspirationModels), własny projekt i model bez produktu w katalogu z kafelków.
export interface PositionContext {
  family: ProductFamily | null;
  subcategory: string | null;
  kind: PositionKind | null;
  model: SpecValues | null;
  // AC-7: pokazać kafelki podkategorii (własny projekt albo brak produktu w bazie).
  needsSubcategory: boolean;
  // Wiersze rodziny w kolejności karty (Feature design, „Wiersze pozycji”).
  rows: readonly PositionRowId[];
}

// `models` null: wartości modelu jeszcze się wczytują.
export function positionContext(
  position: PositionDraft,
  item: CartItem | undefined,
  models: ReadonlyMap<string, InspirationModel> | null,
): PositionContext {
  const source = item?.productId && models ? models.get(item.productId) : undefined;
  let family: ProductFamily | null = item?.family ?? position.ownFamily;
  let subcategory: string | null = null;
  let kind: PositionKind | null = null;
  let model: SpecValues | null = null;
  let needsSubcategory = false;
  if (source) {
    family = source.family;
    subcategory = source.subcategory;
    kind = source.kind;
    model = source.model;
  } else if (item?.productId && models === null) {
    // Czekamy na model: rodzina bez podkategorii ma już swój rodzaj, reszta jeszcze nie.
    kind = family && !familyHasSubcategory(family) ? kindFor(family, null) : null;
  } else if (family) {
    needsSubcategory = familyHasSubcategory(family);
    const pickable = PICKABLE_SUBCATEGORIES[family] ?? [];
    subcategory =
      needsSubcategory && position.subcategory && (pickable as readonly string[]).includes(position.subcategory) ? position.subcategory : null;
    kind = kindFor(family, subcategory);
  }
  const rows: readonly PositionRowId[] = kind ? KIND_ROWS[kind] : family === "kontenery-modulowe" && !needsSubcategory ? ["area"] : [];
  return { family, subcategory, kind, model, needsSubcategory, rows };
}

export type PositionErrorKey = "units" | "family" | "subcategory" | "specs" | "area" | "start" | "delivery";

// Wiersz z błędną wartością (AC-12): pierwszy klucz, którego nie przyjmuje schemat rodzaju.
export function specsErrorField(position: PositionDraft, context: PositionContext): string | undefined {
  if (!context.kind) return undefined;
  const result = parseInvestorSpecs(context.kind, pickKindSpecs(context.kind, position.specs));
  return result.ok ? undefined : (result.field ?? "");
}

export function rowForField(field: string | undefined): PositionRowId | undefined {
  if (!field) return undefined;
  if (field === "floorAreaM2Min" || field === "floorAreaM2Max") return "area";
  if (field === "completionStandard") return "standard";
  return (Object.keys(ROW_KEYS) as (keyof typeof ROW_KEYS)[]).find((row) => ROW_KEYS[row].includes(field));
}

export function positionErrors(position: PositionDraft, context: PositionContext): Partial<Record<PositionErrorKey, string>> {
  const errors: Partial<Record<PositionErrorKey, string>> = {};
  if (!position.unitCount || position.unitCount < 1) errors.units = "errorUnits";
  if (position.itemKey === null && !position.ownFamily) errors.family = "errorOwnFamily";
  if (context.needsSubcategory && !context.subcategory) errors.subcategory = "errorSubcategory";
  if (specsErrorField(position, context) !== undefined) errors.specs = "errorSpecValue";
  if (context.rows.includes("area")) {
    const min = toPositiveNumber(position.areaMin);
    const max = toPositiveNumber(position.areaMax);
    if ((position.areaMin.trim() && min === undefined) || (position.areaMax.trim() && max === undefined)) errors.area = "errorAreaNumber";
    else if (min !== undefined && max !== undefined && max < min) errors.area = "errorAreaOrder";
  }
  if (position.overrideWindows) {
    if (position.startFrom && position.startTo && position.startTo < position.startFrom) errors.start = "errorWindowOrder";
    if (position.deliveryFrom && position.deliveryTo && position.deliveryTo < position.deliveryFrom) errors.delivery = "errorWindowOrder";
  }
  return errors;
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// --- dane do wysyłki ---------------------------------------------------------

const optional = (raw: string): string | undefined => (raw.trim() ? raw.trim() : undefined);

export function buildGeneralInput(general: GeneralDraft): GroupGeneralInput {
  const start = quarterWindow(general.startFrom, general.startTo);
  const delivery = quarterWindow(general.deliveryFrom, general.deliveryTo);
  return {
    countryCode: general.countryCode as CountryCode,
    locationDetail: optional(general.locationDetail),
    projectType: general.projectType as GroupGeneralInput["projectType"],
    startWindowFrom: start.from,
    startWindowTo: start.to,
    deliveryWindowFrom: delivery.from,
    deliveryWindowTo: delivery.to,
    intendedUse: general.intendedUse ?? undefined,
    intendedUseMonths: general.intendedUse === "seasonal" ? Number(general.intendedUseMonths) : undefined,
    extrasNote: optional(general.note),
    siteScope: general.siteScope,
  };
}

// Pozycja z modelu bez produktu w katalogu (strona ekranów komercyjnych) idzie jak własny projekt
// tej rodziny, z nazwą i adresem strony w uwagach pozycji.
export function buildPositionInput(
  position: PositionDraft,
  item: CartItem | undefined,
  context: PositionContext,
  inspirationNote: (name: string, url: string) => string,
  origin: string,
): GroupPositionInput {
  const family: ProductFamily = context.family ?? "dom";
  const start = position.overrideWindows ? quarterWindow(position.startFrom, position.startTo) : {};
  const delivery = position.overrideWindows ? quarterWindow(position.deliveryFrom, position.deliveryTo) : {};
  // Spec 0093 AC-2: standard tylko dla domu, metraż dla domu i kontenera (serwer i tak zeruje resztę).
  const hasArea = context.rows.includes("area");
  const standard =
    context.rows.includes("standard") && (COMPLETION_STANDARDS as readonly string[]).includes(position.completionStandard ?? "")
      ? (position.completionStandard as GroupPositionInput["completionStandard"])
      : undefined;
  const noteParts = [
    item && !item.productId && item.path ? inspirationNote(item.name, `${origin}${item.path}`) : undefined,
    optional(position.note),
  ].filter((part): part is string => Boolean(part));
  return {
    inspirationProductId: item?.productId,
    family,
    fallbackName: item?.productId ? item.name.slice(0, 120) || undefined : undefined,
    unitCount: position.unitCount ?? 0,
    floorAreaM2Min: hasArea ? toPositiveNumber(position.areaMin) : undefined,
    floorAreaM2Max: hasArea ? toPositiveNumber(position.areaMax) : undefined,
    completionStandard: standard,
    startWindowFrom: start.from,
    startWindowTo: start.to,
    deliveryWindowFrom: delivery.from,
    deliveryWindowTo: delivery.to,
    note: noteParts.length ? noteParts.join("\n\n") : undefined,
    // Spec 0093 AC-7, AC-12: podkategoria tylko z kafelków; rodzaj, dla którego są wartości.
    subcategory: context.needsSubcategory && context.subcategory ? (context.subcategory as GroupPositionInput["subcategory"]) : undefined,
    specKind: context.kind,
    specs: context.kind ? pickKindSpecs(context.kind, position.specs) : undefined,
  };
}

// --- wartości startowe i dopiski (spec 0093 AC-10) -----------------------------

// Pozycja z inspiracji, której kreator nie wpisał jeszcze wartości modelu, dostaje je raz.
// Metraż i standard tylko do pustych pól. Zwraca null, gdy nie ma czego wpisać.
export function seedFromModel(position: PositionDraft, context: PositionContext, start: SpecValues): Partial<PositionDraft> | null {
  if (position.specKind !== undefined || !context.kind || !context.model) return null;
  const patch: Partial<PositionDraft> = { specKind: context.kind, specs: { ...start, ...position.specs } };
  const area = context.model.floorAreaM2;
  if (context.rows.includes("area") && typeof area === "number" && !position.areaMin.trim() && !position.areaMax.trim()) {
    patch.areaMin = String(area);
    patch.areaMax = String(area);
  }
  const standard = context.model.completionStandard;
  if (context.rows.includes("standard") && typeof standard === "string" && !position.completionStandard) patch.completionStandard = standard;
  return patch;
}

// Dopisek wiersza „z modelu” albo „zmienione przez Ciebie”, liczony przy wyświetlaniu.
export function rowOriginFor(row: PositionRowId, position: PositionDraft, model: SpecValues | null): RowOrigin | null {
  if (!model) return null;
  if (row === "area") {
    const value = model.floorAreaM2;
    if (typeof value !== "number") return null;
    return areaMatchesModel(toPositiveNumber(position.areaMin), toPositiveNumber(position.areaMax), value) ? "model" : "changed";
  }
  if (row === "standard") {
    const value = model.completionStandard;
    if (value === undefined) return null;
    return specValueEquals(position.completionStandard ?? undefined, value) ? "model" : "changed";
  }
  return rowOrigin(ROW_KEYS[row], position.specs, model);
}

// --- kopiowanie (spec 0093 AC-13, AC-14) ----------------------------------------

export type CopyableRow = PositionRowId | "windows";

// Jeden wiersz z pozycji źródłowej do docelowej. Nigdy liczba sztuk, uwagi ani pliki.
export function copyRow(target: PositionDraft, source: PositionDraft, row: CopyableRow): PositionDraft {
  switch (row) {
    case "windows":
      return {
        ...target,
        overrideWindows: source.overrideWindows,
        startFrom: source.startFrom,
        startTo: source.startTo,
        deliveryFrom: source.deliveryFrom,
        deliveryTo: source.deliveryTo,
      };
    case "area":
      return { ...target, areaMin: source.areaMin, areaMax: source.areaMax };
    case "standard":
      return { ...target, completionStandard: source.completionStandard };
    default: {
      const specs = { ...target.specs };
      for (const key of ROW_KEYS[row]) {
        const value = source.specs[key];
        if (value === undefined) delete specs[key];
        else specs[key] = Array.isArray(value) ? [...value] : value;
      }
      return { ...target, specs };
    }
  }
}

// „Kopiuj całą pozycję do…”: do pozycji tego samego rodzaju wszystkie wiersze rodziny i terminy,
// do innego rodzaju tylko terminy (`rows` puste).
export function copyPosition(target: PositionDraft, source: PositionDraft, rows: readonly PositionRowId[]): PositionDraft {
  return rows.reduce((next, row) => copyRow(next, source, row), copyRow(target, source, "windows"));
}

// Czy wiersz rodziny da się skopiować do pozycji: ten sam rodzaj (i rodzina, gdy rodzaju brak).
export function sameKind(a: PositionContext, b: PositionContext): boolean {
  return a.kind === b.kind && a.family === b.family;
}
