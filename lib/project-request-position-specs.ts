import { z } from "zod";
import { COMPLETION_STANDARDS } from "@/lib/producer-capacity-profile-specs";
import {
  CONTAINER_SUBCATEGORIES,
  HEAT_SOURCES,
  OUTDOOR_KITCHEN_EQUIPMENT_KEYS,
  OUTDOOR_KITCHEN_TYPES,
  SPA_HEATING_TYPES,
  SPA_SUBCATEGORIES,
  type ContainerSubcategory,
  type ProductFamily,
  type SpaSubcategory,
} from "@/lib/product-technical-specs";

// Spec 0093: pola rodziny pozycji zapytania. Dokument `project_request.position_specs` ma kształt
// { v: 1, kind, investor, model }: `investor` to wartości inwestora (klucz pominięty znaczy „bez
// preferencji”), `model` kopia wartości modelu z bazy w chwili wysyłki. Metraż i standard żyją w
// kolumnach zapytania, a ich wartości modelu w `model` (floorAreaM2, completionStandard).
// Bez importów serwerowych: kreator w przeglądarce używa tych samych schematów i porównań.

export const POSITION_KINDS = [
  "dom",
  "sauna",
  "jacuzzi",
  "kontener-mieszkalny",
  "kontener-gastronomiczny",
  "kontener-uslugowy",
  "kuchnia",
] as const;
export type PositionKind = (typeof POSITION_KINDS)[number];

export type PositionSubcategory = SpaSubcategory | ContainerSubcategory;

// AC-7: kafelki podkategorii przy własnym projekcie (wellness-combo nie ma kafelka).
export const PICKABLE_SUBCATEGORIES: Partial<Record<ProductFamily, readonly PositionSubcategory[]>> = {
  "spa-modulowe": ["sauna", "jacuzzi"],
  "kontenery-modulowe": ["mieszkalne", "gastronomiczne", "uslugowe"],
};

export function familyHasSubcategory(family: ProductFamily): boolean {
  return family === "spa-modulowe" || family === "kontenery-modulowe";
}

export function isSubcategoryOf(family: ProductFamily, subcategory: string | null | undefined): subcategory is PositionSubcategory {
  if (!subcategory) return false;
  if (family === "spa-modulowe") return (SPA_SUBCATEGORIES as readonly string[]).includes(subcategory);
  if (family === "kontenery-modulowe") return (CONTAINER_SUBCATEGORIES as readonly string[]).includes(subcategory);
  return false;
}

// Feature design, tabela „Rodzaj pozycji”: jedno miejsce wyznaczania rodzaju.
export function kindFor(family: ProductFamily, subcategory: string | null | undefined): PositionKind | null {
  switch (family) {
    case "dom":
      return "dom";
    case "outdoor-kitchen":
      return "kuchnia";
    case "spa-modulowe":
      return subcategory === "sauna" ? "sauna" : subcategory === "jacuzzi" ? "jacuzzi" : null;
    case "kontenery-modulowe":
      return subcategory === "mieszkalne"
        ? "kontener-mieszkalny"
        : subcategory === "gastronomiczne"
          ? "kontener-gastronomiczny"
          : subcategory === "uslugowe"
            ? "kontener-uslugowy"
            : null;
    default:
      return null;
  }
}

// --- wartości --------------------------------------------------------------------------------

export const HOUSE_HEAT_SOURCES = HEAT_SOURCES.filter((value) => value !== "inne") as Exclude<(typeof HEAT_SOURCES)[number], "inne">[];
export const HOUSE_VENTILATION = ["grawitacyjna", "rekuperacja"] as const;
export const ENERGY_CLASS_MIN = ["A+", "A", "B", "C", "D"] as const;
export const SAUNA_HEATERS = ["electric", "wood"] as const;
export const YES_NO = ["yes", "no"] as const;
export const JACUZZI_PLACEMENTS = ["freestanding", "inground"] as const;
export const CONTAINER_IN_MODULE = ["bathroom", "wc", "kitchenette"] as const;
export const CONTAINER_KITCHEN_SCOPES = ["full", "light", "none"] as const;
export const CONTAINER_CONNECTIONS = ["water", "sewage", "three-phase-power", "gas"] as const;
export const CONTAINER_PURPOSES = ["office", "reception", "shop", "sanitary", "other"] as const;
export const CONTAINER_CLIMATE = ["air-conditioning", "heating"] as const;

const int = (min: number, max: number) => z.number().int().min(min).max(max).optional();
// Pusta lista i brak klucza znaczą to samo („bez preferencji”): pusta lista znika, powtórzenia też.
function list<const T extends readonly [string, ...string[]]>(values: T) {
  return z
    .array(z.enum(values))
    .max(values.length * 2)
    .optional()
    .transform((value) => (value && value.length > 0 ? [...new Set(value)] : undefined));
}
const lengthM = z
  .number()
  .min(0.5)
  .max(30)
  .refine((value) => Math.abs(value * 10 - Math.round(value * 10)) < 1e-6, "Długość z krokiem 0,1 m.")
  .optional();

const climate = list(CONTAINER_CLIMATE);

const investorShapes = {
  dom: {
    bedrooms: int(1, 20),
    bathrooms: int(1, 10),
    heatSource: z.enum(HOUSE_HEAT_SOURCES as unknown as [string, ...string[]]).optional(),
    ventilation: z.enum(HOUSE_VENTILATION).optional(),
    energyClassMin: z.enum(ENERGY_CLASS_MIN).optional(),
  },
  sauna: {
    seats: int(1, 30),
    heater: z.enum(SAUNA_HEATERS).optional(),
    infraredPanels: z.literal(true).optional(),
    antechamber: z.enum(YES_NO).optional(),
  },
  jacuzzi: {
    seats: int(1, 20),
    waterHeating: z.enum(SPA_HEATING_TYPES).optional(),
    placement: z.enum(JACUZZI_PLACEMENTS).optional(),
  },
  "kontener-mieszkalny": {
    sleepingPlaces: int(1, 20),
    inModule: list(CONTAINER_IN_MODULE),
    climate,
  },
  "kontener-gastronomiczny": {
    kitchenScope: z.enum(CONTAINER_KITCHEN_SCOPES).optional(),
    connections: list(CONTAINER_CONNECTIONS),
    climate,
  },
  "kontener-uslugowy": {
    purpose: z.enum(CONTAINER_PURPOSES).optional(),
    climate,
  },
  kuchnia: {
    kitchenType: z.enum(OUTDOOR_KITCHEN_TYPES).optional(),
    equipment: list(OUTDOOR_KITCHEN_EQUIPMENT_KEYS),
    lengthM,
  },
} as const;

// Wartości modelu: te same klucze co inwestora plus metraż i standard (kolumny po stronie inwestora).
const areaModel = { floorAreaM2: z.number().positive().optional() };
const modelExtras: Record<PositionKind, z.ZodRawShape> = {
  dom: { ...areaModel, completionStandard: z.enum(COMPLETION_STANDARDS).optional() },
  sauna: {},
  jacuzzi: {},
  "kontener-mieszkalny": areaModel,
  "kontener-gastronomiczny": areaModel,
  "kontener-uslugowy": areaModel,
  kuchnia: {},
};

// Ograniczenia wartości modelu luźniejsze niż inwestora (model może mieć np. 40 miejsc), więc
// liczby w modelu to dowolne dodatnie liczby.
function modelShape(kind: PositionKind): z.ZodRawShape {
  const shape: Record<string, z.ZodType> = {};
  for (const [key, schema] of Object.entries(investorShapes[kind] as Record<string, z.ZodType>)) {
    shape[key] = schema instanceof z.ZodOptional && schema.unwrap() instanceof z.ZodNumber ? z.number().positive().optional() : schema;
  }
  return { ...shape, ...modelExtras[kind] };
}

export const investorSpecsSchemas = Object.fromEntries(
  POSITION_KINDS.map((kind) => [kind, z.object(investorShapes[kind]).strict()]),
) as { [K in PositionKind]: z.ZodObject<(typeof investorShapes)[K]> };

export const modelSpecsSchemas = Object.fromEntries(
  POSITION_KINDS.map((kind) => [kind, z.object(modelShape(kind)).strict()]),
) as Record<PositionKind, z.ZodObject<z.ZodRawShape>>;

// Wartości pól jednej pozycji w luźnym kształcie (klucz na wartość), wspólnym dla kreatora,
// porównania i widoku producenta. Konkretny kształt pilnują schematy wyżej.
export type SpecValue = number | string | boolean | string[];
export type SpecValues = Record<string, SpecValue | undefined>;

export interface PositionSpecsDocument {
  v: 1;
  kind: PositionKind;
  investor: SpecValues;
  model: SpecValues | null;
}

export const positionSpecsDocumentSchema = z.discriminatedUnion(
  "kind",
  POSITION_KINDS.map((kind) =>
    z.object({
      v: z.literal(1),
      kind: z.literal(kind),
      investor: investorSpecsSchemas[kind],
      model: modelSpecsSchemas[kind].nullable(),
    }),
  ) as unknown as [z.ZodObject<z.ZodRawShape>, ...z.ZodObject<z.ZodRawShape>[]],
);

export interface InvestorSpecsResult {
  ok: boolean;
  values?: SpecValues;
  // Pierwszy klucz z błędem (AC-12: kreator wskazuje wiersz).
  field?: string;
}

export function parseInvestorSpecs(kind: PositionKind, raw: unknown): InvestorSpecsResult {
  const parsed = investorSpecsSchemas[kind].safeParse(raw ?? {});
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { ok: false, field: typeof field === "string" ? field : undefined };
  }
  return { ok: true, values: stripUndefined(parsed.data as SpecValues) };
}

// Odczyt dokumentu z bazy zawsze przez safeParse (Key invariants): błędny dokument daje null.
export function readPositionSpecs(raw: unknown): PositionSpecsDocument | null {
  if (raw === null || raw === undefined) return null;
  const parsed = positionSpecsDocumentSchema.safeParse(raw);
  return parsed.success ? (parsed.data as unknown as PositionSpecsDocument) : null;
}

function stripUndefined(values: SpecValues): SpecValues {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined));
}

// --- wiersze pozycji (Feature design, tabela „Wiersze pozycji”) --------------------------------

// `area` i `standard` to wiersze kolumn zapytania (metraż, standard), reszta to klucze `investor`.
export type PositionRowId =
  | "area"
  | "standard"
  | "rooms"
  | "houseTech"
  | "seats"
  | "saunaHeating"
  | "antechamber"
  | "waterHeating"
  | "placement"
  | "sleepingPlaces"
  | "inModule"
  | "kitchenScope"
  | "connections"
  | "purpose"
  | "climate"
  | "kitchenType"
  | "equipment"
  | "lengthM";

export const ROW_KEYS: Record<Exclude<PositionRowId, "area" | "standard">, readonly string[]> = {
  rooms: ["bedrooms", "bathrooms"],
  houseTech: ["heatSource", "ventilation", "energyClassMin"],
  seats: ["seats"],
  saunaHeating: ["heater", "infraredPanels"],
  antechamber: ["antechamber"],
  waterHeating: ["waterHeating"],
  placement: ["placement"],
  sleepingPlaces: ["sleepingPlaces"],
  inModule: ["inModule"],
  kitchenScope: ["kitchenScope"],
  connections: ["connections"],
  purpose: ["purpose"],
  climate: ["climate"],
  kitchenType: ["kitchenType"],
  equipment: ["equipment"],
  lengthM: ["lengthM"],
};

export const KIND_ROWS: Record<PositionKind, readonly PositionRowId[]> = {
  dom: ["area", "standard", "rooms", "houseTech"],
  sauna: ["seats", "saunaHeating", "antechamber"],
  jacuzzi: ["seats", "waterHeating", "placement"],
  "kontener-mieszkalny": ["area", "sleepingPlaces", "inModule", "climate"],
  "kontener-gastronomiczny": ["area", "kitchenScope", "connections", "climate"],
  "kontener-uslugowy": ["area", "purpose", "climate"],
  kuchnia: ["kitchenType", "equipment", "lengthM"],
};

// Klucze `investor` rodzaju (bez metrażu i standardu, które są kolumnami).
export function kindSpecKeys(kind: PositionKind): string[] {
  return Object.keys(investorShapes[kind]);
}

// Wartości ze szkicu przycięte do kluczy rodzaju (po zmianie rodziny zostają stare klucze).
export function pickKindSpecs(kind: PositionKind, values: SpecValues): SpecValues {
  return Object.fromEntries(kindSpecKeys(kind).filter((key) => values[key] !== undefined).map((key) => [key, values[key]]));
}

// --- porównanie z modelem (AC-10, AC-19) --------------------------------------------------------

// Listy są równe, gdy mają te same elementy bez względu na kolejność; reszta wprost.
export function specValueEquals(a: SpecValue | undefined, b: SpecValue | undefined): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    const left = new Set(a);
    const right = new Set(b);
    return left.size === right.size && [...left].every((value) => right.has(value));
  }
  return a === b;
}

// Metraż inwestora (zakres od do) jest równy modelowi, gdy metraż modelu mieści się w zakresie.
// Jeden koniec zakresu znaczy jedną wartość (jak w kreatorze).
export function areaMatchesModel(min: number | null | undefined, max: number | null | undefined, model: number | undefined): boolean {
  if (model === undefined) return false;
  const low = min ?? max;
  const high = max ?? min;
  if (low === null || low === undefined || high === null || high === undefined) return false;
  return model >= low && model <= high;
}

export type RowOrigin = "model" | "changed";

// Dopisek wiersza w kreatorze: tylko gdy model ma choć jedną wartość w tym wierszu. „z modelu”, gdy
// każda wartość modelu w wierszu jest równa wartości inwestora; inaczej „zmienione przez Ciebie”.
export function rowOrigin(keys: readonly string[], investor: SpecValues, model: SpecValues | null): RowOrigin | null {
  if (!model) return null;
  const modelled = keys.filter((key) => model[key] !== undefined);
  if (modelled.length === 0) return null;
  return modelled.every((key) => specValueEquals(investor[key], model[key])) ? "model" : "changed";
}

// Wartości startowe pozycji z inspiracji: kopia wartości modelu (bez metrażu i standardu, które
// kreator trzyma w polach metrażu i standardu).
export function investorStartFromModel(kind: PositionKind, model: SpecValues | null): SpecValues {
  if (!model) return {};
  const shape = investorShapes[kind] as Record<string, z.ZodType>;
  const start: SpecValues = {};
  for (const [key, schema] of Object.entries(shape)) {
    if (model[key] === undefined) continue;
    // Wartość modelu spoza zakresu inwestora (np. 40 miejsc) nie jest wartością startową.
    const parsed = schema.safeParse(model[key]);
    if (parsed.success && parsed.data !== undefined) start[key] = parsed.data as SpecValue;
  }
  return start;
}

// --- zapis pozycji (AC-7, AC-12) -----------------------------------------------------------

export interface PositionSpecsInput {
  family: ProductFamily;
  subcategory?: string;
  specKind?: PositionKind | null;
  specs?: Record<string, unknown>;
}

// Model z bazy (readModelSpecs); brak = własny projekt albo produkt, którego już nie ma.
export interface PositionModelSource {
  family: ProductFamily;
  subcategory: PositionSubcategory | null;
  kind: PositionKind | null;
  model: SpecValues | null;
}

export type PositionSpecsOutcome =
  | {
      ok: true;
      family: ProductFamily;
      subcategory: PositionSubcategory | null;
      kind: PositionKind | null;
      positionSpecs: PositionSpecsDocument | null;
    }
  | { ok: false; errorCode: "subcategory_required" | "position_model_changed" | "validation"; field?: string };

// Rodzina, podkategoria i rodzaj pozycji z inspiracji wyznacza baza; z przeglądarki bierzemy je
// tylko przy własnym projekcie i braku produktu (wtedy podkategoria z kafelków jest wymagana).
export function resolvePositionSpecs(input: PositionSpecsInput, source: PositionModelSource | undefined): PositionSpecsOutcome {
  const family = source?.family ?? input.family;
  let subcategory: PositionSubcategory | null;
  if (source) {
    subcategory = source.subcategory;
  } else if (familyHasSubcategory(family)) {
    const pickable = PICKABLE_SUBCATEGORIES[family] ?? [];
    if (!input.subcategory || !(pickable as readonly string[]).includes(input.subcategory)) {
      return { ok: false, errorCode: "subcategory_required", field: "subcategory" };
    }
    subcategory = input.subcategory as PositionSubcategory;
  } else {
    subcategory = null;
  }
  const kind = kindFor(family, subcategory);
  // Przeglądarka zbudowała wartości dla innego rodzaju (produkt zmienił podkategorię albo zniknął).
  if (input.specKind !== undefined && input.specKind !== kind) {
    return { ok: false, errorCode: "position_model_changed" };
  }
  if (!kind) return { ok: true, family, subcategory, kind, positionSpecs: null };
  const investor = parseInvestorSpecs(kind, input.specs ?? {});
  if (!investor.ok) return { ok: false, errorCode: "validation", field: investor.field };
  const model = source?.kind === kind ? source.model : null;
  const document = positionSpecsDocumentSchema.safeParse({ v: 1, kind, investor: investor.values, model });
  if (!document.success) return { ok: false, errorCode: "validation" };
  return { ok: true, family, subcategory, kind, positionSpecs: document.data as unknown as PositionSpecsDocument };
}

// --- reguły odczytu modelu -------------------------------------------------------------------

// AC-11: etykieta domyślnej opcji pieca na rodzaj ogrzewania sauny.
export function heaterFromOvenLabel(label: string | null | undefined): (typeof SAUNA_HEATERS)[number] | undefined {
  if (!label) return undefined;
  const text = label.toLowerCase();
  if (["drewn", "wood", "holz", "pelet", "pellet"].some((word) => text.includes(word))) return "wood";
  if (text.includes("bez pieca")) return undefined;
  if (text.includes("elektr")) return "electric";
  if (/kw/.test(text) && !text.includes("gaz")) return "electric";
  return undefined;
}

export function isOvenGroupName(name: string): boolean {
  return name.trim().toLowerCase().startsWith("piec");
}

// AC-10: standard modelu domu. Warianty z jednym wspólnym standardem dają ten standard, różne
// standardy dają brak; bez wariantów standard produktu. „katalogowy” nie jest standardem do wyboru.
export function modelCompletionStandard(
  variantStandards: readonly string[],
  productStandard: string | null | undefined,
): (typeof COMPLETION_STANDARDS)[number] | undefined {
  const pick = (value: string | null | undefined) =>
    value && (COMPLETION_STANDARDS as readonly string[]).includes(value) ? (value as (typeof COMPLETION_STANDARDS)[number]) : undefined;
  if (variantStandards.length === 0) return pick(productStandard);
  const unique = new Set(variantStandards);
  return unique.size === 1 ? pick(variantStandards[0]) : undefined;
}
