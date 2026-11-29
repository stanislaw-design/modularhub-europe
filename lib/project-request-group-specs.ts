import { z } from "zod";
import { MARKET_COUNTRY_CODES } from "@/lib/countries";
import { intendedUseRefinement, intendedUseShape } from "@/lib/intended-use";
import { COMPLETION_STANDARDS } from "@/lib/producer-capacity-profile-specs";
import {
  CONTAINER_SUBCATEGORIES,
  PRODUCT_FAMILIES,
  SPA_SUBCATEGORIES,
  type ProductFamily,
} from "@/lib/product-technical-specs";
import { POSITION_KINDS } from "@/lib/project-request-position-specs";
import { BULK_REQUEST_EMAIL_LIMIT, PROJECT_TYPES } from "@/lib/project-request-specs";
import { siteScopeSchema } from "@/lib/project-request-site-scope";

// Spec 0092: kreator zapytania z inspiracji. Schemat wysyłki grupy i czyste funkcje łączące
// informacje ogólne z nadpisaniami pozycji. Bez importów serwerowych, więc kreator w
// przeglądarce (kawałek 2) może z tego korzystać tak samo jak akcja serwera.

// Grupa ma od 1 do 10 pozycji (AC-14, AC-26). Ta sama liczba pilnowana jest w bazie
// (wyzwalacz project_request_group_position, drizzle/0079).
export const PROJECT_REQUEST_GROUP_MAX_POSITIONS = 10;
// AC-15: nazwa inspiracji z przeglądarki tylko awaryjnie, do 120 znaków.
export const INSPIRATION_FALLBACK_NAME_MAX_LENGTH = 120;
const NOTE_MAX_LENGTH = 4000;

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Nieprawidłowa data.");
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : undefined));

interface WindowFields {
  startWindowFrom?: string;
  startWindowTo?: string;
  deliveryWindowFrom?: string;
  deliveryWindowTo?: string;
  floorAreaM2Min?: number;
  floorAreaM2Max?: number;
}

const windowShape = {
  startWindowFrom: dateString.optional(),
  startWindowTo: dateString.optional(),
  deliveryWindowFrom: dateString.optional(),
  deliveryWindowTo: dateString.optional(),
};

// Spec 0093 AC-1, AC-2: metraż i standard są tylko na pozycji (nie w informacjach ogólnych).
// Pole przysłane w informacjach ogólnych z.object po cichu pomija.
const sizeShape = {
  floorAreaM2Min: z.number().positive().optional(),
  floorAreaM2Max: z.number().positive().optional(),
  completionStandard: z.enum(COMPLETION_STANDARDS).optional(),
};

// Te same warunki kolejności co w bazie (CHECK *_window_order) plus metraż od do.
function refineWindows<T extends z.ZodType<WindowFields>>(schema: T) {
  return schema
    .refine((data) => !data.startWindowFrom || !data.startWindowTo || data.startWindowTo >= data.startWindowFrom, {
      message: "Data 'do' okna startu musi być równa lub późniejsza niż 'od'.",
      path: ["startWindowTo"],
    })
    .refine(
      (data) => !data.deliveryWindowFrom || !data.deliveryWindowTo || data.deliveryWindowTo >= data.deliveryWindowFrom,
      { message: "Data 'do' okna dostawy musi być równa lub późniejsza niż 'od'.", path: ["deliveryWindowTo"] },
    )
    .refine((data) => !data.floorAreaM2Min || !data.floorAreaM2Max || data.floorAreaM2Max >= data.floorAreaM2Min, {
      message: "Metraż 'do' musi być równy lub większy niż 'od'.",
      path: ["floorAreaM2Max"],
    });
}

// 0092 AC-8, zmienione przez 0093 AC-1: informacje ogólne, wspólne dla wszystkich pozycji, bez
// domyślnego metrażu i standardu.
export const groupGeneralSchema = refineWindows(
  z.object({
    countryCode: z.enum(MARKET_COUNTRY_CODES, "Wybierz kraj z listy."),
    locationDetail: optionalText(300),
    projectType: z.enum(PROJECT_TYPES, "Wybierz rodzaj inwestycji."),
    ...windowShape,
    ...intendedUseShape,
    extrasNote: optionalText(NOTE_MAX_LENGTH),
    // Spec 0093 AC-16: „Zakres i teren”; pusty wiersz daje null (zapis NULL).
    siteScope: siteScopeSchema.optional(),
  }),
).refine(intendedUseRefinement.check, intendedUseRefinement.params);

// AC-9, AC-11, AC-15: jedna pozycja. `inspirationProductId` puste przy własnym projekcie.
// `family` zawsze przychodzi z przeglądarki (rodzina modelu z koszyka albo wybrana przy własnym
// projekcie); przy istniejącym produkcie serwer i tak bierze rodzinę z bazy.
export const groupPositionSchema = refineWindows(
  z.object({
    inspirationProductId: z.uuid().optional(),
    family: z.enum(PRODUCT_FAMILIES, "Wybierz rodzinę produktu."),
    fallbackName: optionalText(INSPIRATION_FALLBACK_NAME_MAX_LENGTH),
    unitCount: z.number().int("Podaj liczbę sztuk.").min(1, "Podaj liczbę sztuk, co najmniej 1.").max(100000),
    ...windowShape,
    ...sizeShape,
    note: optionalText(NOTE_MAX_LENGTH),
    // Spec 0093 AC-7, AC-12: podkategoria (serwer używa jej tylko przy własnym projekcie i braku
    // produktu), rodzaj, dla którego przeglądarka zbudowała wartości, i same wartości inwestora.
    // Kształt wartości sprawdza serwer schematem rodzaju z bazy; wartości modelu nie ma w wejściu.
    subcategory: z.enum([...SPA_SUBCATEGORIES, ...CONTAINER_SUBCATEGORIES]).optional(),
    specKind: z.enum(POSITION_KINDS).nullable().optional(),
    specs: z.record(z.string(), z.unknown()).optional(),
  }),
);

export const groupContactSchema = z.object({
  contactName: z.string().trim().min(1, "Podaj imię i nazwisko.").max(200),
  contactEmail: z.email("Podaj prawidłowy adres e mail."),
  contactPhone: optionalText(60),
});

export type GroupGeneralInput = z.input<typeof groupGeneralSchema>;
export type GroupGeneral = z.output<typeof groupGeneralSchema>;
export type GroupPositionInput = z.input<typeof groupPositionSchema>;
export type GroupPosition = z.output<typeof groupPositionSchema>;
export type GroupContactInput = z.input<typeof groupContactSchema>;

// Wartości jednej pozycji po połączeniu z informacjami ogólnymi (0092 AC-9, AC-14). Okno startu i
// okno dostawy to pary: gdy pozycja poda którykolwiek koniec, zastępuje parę w całości (spec 0092
// Rozstrzygnięcia), żeby nie powstało okno z końcem przed początkiem. Metraż i standard są tylko
// pozycji (0093 AC-1) i zależą od rodziny (0093 AC-2).
export interface MergedPositionValues {
  floorAreaM2Min: number | null;
  floorAreaM2Max: number | null;
  completionStandard: (typeof COMPLETION_STANDARDS)[number] | null;
  startWindowFrom: string | null;
  startWindowTo: string | null;
  deliveryWindowFrom: string | null;
  deliveryWindowTo: string | null;
}

// 0093 AC-2: standard wykończenia ma sens tylko dla domu, metraż dla domu i kontenera.
export function familyHasStandard(family: ProductFamily): boolean {
  return family === "dom";
}

export function familyHasArea(family: ProductFamily): boolean {
  return family === "dom" || family === "kontenery-modulowe";
}

function pair<T>(own: [T | undefined, T | undefined], inherited: [T | undefined, T | undefined]): [T | null, T | null] {
  const source = own[0] !== undefined || own[1] !== undefined ? own : inherited;
  return [source[0] ?? null, source[1] ?? null];
}

// `family` to rodzina, którą zapisze serwer (dla inspiracji z bazy, nie z przeglądarki), więc
// standard i metraż przysłane dla innej rodziny zawsze dają NULL (0093 AC-2).
export function mergePositionWithGeneral(
  general: GroupGeneral,
  position: GroupPosition,
  family: ProductFamily,
): MergedPositionValues {
  const hasArea = familyHasArea(family);
  const [startWindowFrom, startWindowTo] = pair(
    [position.startWindowFrom, position.startWindowTo],
    [general.startWindowFrom, general.startWindowTo],
  );
  const [deliveryWindowFrom, deliveryWindowTo] = pair(
    [position.deliveryWindowFrom, position.deliveryWindowTo],
    [general.deliveryWindowFrom, general.deliveryWindowTo],
  );
  return {
    floorAreaM2Min: hasArea ? (position.floorAreaM2Min ?? null) : null,
    floorAreaM2Max: hasArea ? (position.floorAreaM2Max ?? null) : null,
    completionStandard: familyHasStandard(family) ? (position.completionStandard ?? null) : null,
    startWindowFrom,
    startWindowTo,
    deliveryWindowFrom,
    deliveryWindowTo,
  };
}

// AC-17: ile pozycji można jeszcze wysłać przy danej liczbie aktywnych zapytań (nie mniej niż 0).
export function remainingRequestSlots(activeCount: number): number {
  return Math.max(0, BULK_REQUEST_EMAIL_LIMIT - activeCount);
}

export type { ProductFamily };
