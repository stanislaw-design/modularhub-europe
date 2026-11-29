import type { ProductFamily } from "@/lib/data/types";
import { MARKET_COUNTRY_CODES, type CountryCode } from "@/lib/countries";
import { COMPLETION_STANDARDS } from "@/lib/producer-capacity-profile-specs";
import { PROJECT_TYPES } from "@/lib/project-request-specs";
import { familyHasArea, familyHasStandard, type GroupGeneralInput, type GroupPositionInput } from "@/lib/project-request-group-specs";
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

export type PositionErrorKey = "units" | "family" | "area" | "start" | "delivery";

// Rodzina pozycji: z modelu w koszyku albo wybrana przy własnym projekcie.
export function positionFamily(position: PositionDraft, item: CartItem | undefined): ProductFamily | null {
  return item?.family ?? position.ownFamily;
}

// `family` decyduje, czy metraż w ogóle jest polem tej pozycji (spec 0093 AC-2).
export function positionErrors(position: PositionDraft, family: ProductFamily | null): Partial<Record<PositionErrorKey, string>> {
  const errors: Partial<Record<PositionErrorKey, string>> = {};
  if (!position.unitCount || position.unitCount < 1) errors.units = "errorUnits";
  if (position.itemKey === null && !position.ownFamily) errors.family = "errorOwnFamily";
  if (family && familyHasArea(family)) {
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
  };
}

// Pozycja z modelu bez produktu w katalogu (strona ekranów komercyjnych) idzie jak własny projekt
// tej rodziny, z nazwą i adresem strony w uwagach pozycji.
export function buildPositionInput(
  position: PositionDraft,
  item: CartItem | undefined,
  inspirationNote: (name: string, url: string) => string,
  origin: string,
): GroupPositionInput {
  const family: ProductFamily = item?.family ?? position.ownFamily ?? "dom";
  const start = position.overrideWindows ? quarterWindow(position.startFrom, position.startTo) : {};
  const delivery = position.overrideWindows ? quarterWindow(position.deliveryFrom, position.deliveryTo) : {};
  // Spec 0093 AC-2: standard tylko dla domu, metraż dla domu i kontenera (serwer i tak zeruje resztę).
  const hasArea = familyHasArea(family);
  const standard =
    familyHasStandard(family) && (COMPLETION_STANDARDS as readonly string[]).includes(position.completionStandard ?? "")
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
  };
}

// „Jak poprzednia” (AC-9): kopiuje liczbę sztuk i nadpisania z poprzedniej pozycji, bez uwag i plików.
export function copyOverrides(target: PositionDraft, source: PositionDraft): PositionDraft {
  return {
    ...target,
    unitCount: source.unitCount,
    customUnits: source.customUnits,
    areaMin: source.areaMin,
    areaMax: source.areaMax,
    completionStandard: source.completionStandard,
    overrideWindows: source.overrideWindows,
    startFrom: source.startFrom,
    startTo: source.startTo,
    deliveryFrom: source.deliveryFrom,
    deliveryTo: source.deliveryTo,
  };
}
