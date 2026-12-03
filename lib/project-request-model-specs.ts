import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { product, productOption, productOptionGroup, productOptionGroupAssignment, productVariant } from "@/lib/db/schema";
import { resolveProductDocumentPhotos } from "@/lib/data/projects";
import {
  OUTDOOR_KITCHEN_EQUIPMENT_KEYS,
  OUTDOOR_KITCHEN_TYPES,
  SPA_HEATING_TYPES,
  type ProductFamily,
} from "@/lib/product-technical-specs";
import {
  heaterFromOvenLabel,
  isOvenGroupName,
  kindFor,
  modelCompletionStandard,
  modelSpecsSchemas,
  type PositionKind,
  type PositionSubcategory,
  type SpecValues,
} from "@/lib/project-request-position-specs";

// Spec 0093 API surface, readModelSpecs: jeden odczyt produktu dla getInspirationModels i obu akcji
// wysyłki (zastępuje dawne loadInspirations), zawsze z warunkiem deleted_at IS NULL. Wartość
// modelu, której nie da się odczytać, jest pomijana, nigdy zgadywana.

export interface ModelSpecs {
  id: string;
  name: string | null;
  imageUrl: string | null;
  family: ProductFamily;
  subcategory: PositionSubcategory | null;
  kind: PositionKind | null;
  // null, gdy rodzaj nie ma wierszy (outdoor-tv, wellness-combo, kontener bez podkategorii).
  model: SpecValues | null;
}

type ProductRow = {
  id: string;
  name: string | null;
  family: ProductFamily;
  spaSubcategory: string | null;
  containerSubcategory: string | null;
  floorAreaM2: number | null;
  completionStandard: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  technicalSpecs: unknown;
  coverImageUrl: string | null;
};

const positive = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
const positiveInt = (value: unknown): number | undefined => {
  const number = positive(value);
  return number !== undefined && Number.isInteger(number) ? number : undefined;
};
const oneOf = <T extends string>(values: readonly T[], value: unknown): T | undefined =>
  typeof value === "string" && (values as readonly string[]).includes(value) ? (value as T) : undefined;

function specsObject(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

// Czysta funkcja (testowana osobno): wartości modelu z wiersza produktu i odczytów pomocniczych.
export function buildModelValues(
  kind: PositionKind,
  row: Omit<ProductRow, "id" | "name" | "family" | "spaSubcategory" | "containerSubcategory" | "coverImageUrl">,
  variantStandards: readonly string[],
  ovenDefaultLabel: string | null,
): SpecValues {
  const specs = specsObject(row.technicalSpecs);
  const values: SpecValues = {};
  const area = positive(row.floorAreaM2);
  switch (kind) {
    case "dom":
      values.floorAreaM2 = area;
      values.completionStandard = modelCompletionStandard(variantStandards, row.completionStandard);
      values.bedrooms = positiveInt(row.bedrooms);
      values.bathrooms = positiveInt(row.bathrooms);
      break;
    case "sauna":
      values.seats = positiveInt(specs.seatingCapacity);
      values.heater = heaterFromOvenLabel(ovenDefaultLabel);
      if (typeof specs.hasChangingArea === "boolean") values.antechamber = specs.hasChangingArea ? "yes" : "no";
      break;
    case "jacuzzi":
      values.seats = positiveInt(specs.seatingCapacity);
      values.waterHeating = oneOf(SPA_HEATING_TYPES, specs.heatingType);
      break;
    case "kontener-mieszkalny":
    case "kontener-gastronomiczny":
    case "kontener-uslugowy":
      values.floorAreaM2 = area;
      break;
    case "kuchnia": {
      values.kitchenType = oneOf(OUTDOOR_KITCHEN_TYPES, specs.kitchenType);
      const equipment = specsObject(specs.equipment);
      const included = OUTDOOR_KITCHEN_EQUIPMENT_KEYS.filter((key) => equipment[key] === "included");
      if (included.length > 0) values.equipment = included;
      const length = positive(specsObject(specs.externalDimensionsCm).length);
      if (length !== undefined) values.lengthM = Math.round(length / 10) / 10;
      break;
    }
  }
  const clean = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as SpecValues;
  // Ostatnia zapora: kopia modelu zawsze przechodzi schemat swojego rodzaju.
  const parsed = modelSpecsSchemas[kind].safeParse(clean);
  return parsed.success ? (parsed.data as SpecValues) : {};
}

export async function readModelSpecs(productIds: readonly string[]): Promise<Map<string, ModelSpecs>> {
  const ids = [...new Set(productIds)];
  if (ids.length === 0) return new Map();
  const [rows, photos, variants, ovens] = await Promise.all([
    db
      .select({
        id: product.id,
        name: product.name,
        family: product.family,
        spaSubcategory: product.spaSubcategory,
        containerSubcategory: product.containerSubcategory,
        floorAreaM2: product.floorAreaM2,
        completionStandard: product.completionStandard,
        bedrooms: product.bedrooms,
        bathrooms: product.bathrooms,
        technicalSpecs: product.technicalSpecs,
        coverImageUrl: product.coverImageUrl,
      })
      .from(product)
      .where(and(inArray(product.id, ids), isNull(product.deletedAt))),
    resolveProductDocumentPhotos(ids),
    db
      .select({ productId: productVariant.productId, completionStandard: productVariant.completionStandard })
      .from(productVariant)
      .where(and(inArray(productVariant.productId, ids), isNull(productVariant.deletedAt))),
    db
      .select({
        productId: productOptionGroupAssignment.productId,
        groupId: productOptionGroup.id,
        groupName: productOptionGroup.name,
        label: productOption.label,
        isDefault: productOption.isDefault,
        optionDeletedAt: productOption.deletedAt,
      })
      .from(productOptionGroupAssignment)
      .innerJoin(
        productOptionGroup,
        and(eq(productOptionGroupAssignment.groupId, productOptionGroup.id), isNull(productOptionGroup.deletedAt)),
      )
      .leftJoin(productOption, eq(productOption.groupId, productOptionGroup.id))
      .where(inArray(productOptionGroupAssignment.productId, ids)),
  ]);

  const standardsByProduct = new Map<string, string[]>();
  for (const variant of variants) {
    standardsByProduct.set(variant.productId, [...(standardsByProduct.get(variant.productId) ?? []), variant.completionStandard]);
  }

  // AC-11: dokładnie jedna grupa „Piec…” przypisana do produktu i jej opcja domyślna.
  const ovenGroups = new Map<string, Map<string, string | null>>();
  for (const oven of ovens) {
    if (!isOvenGroupName(oven.groupName)) continue;
    const groups = ovenGroups.get(oven.productId) ?? new Map<string, string | null>();
    if (!groups.has(oven.groupId)) groups.set(oven.groupId, null);
    if (oven.isDefault && oven.optionDeletedAt === null && oven.label) groups.set(oven.groupId, oven.label);
    ovenGroups.set(oven.productId, groups);
  }
  const ovenLabel = (productId: string): string | null => {
    const groups = ovenGroups.get(productId);
    return groups && groups.size === 1 ? [...groups.values()][0] : null;
  };

  return new Map(
    rows.map((row) => {
      const subcategory = (row.spaSubcategory ?? row.containerSubcategory ?? null) as PositionSubcategory | null;
      const kind = kindFor(row.family, subcategory);
      return [
        row.id,
        {
          id: row.id,
          name: row.name?.trim() ? row.name.trim() : null,
          imageUrl: photos.get(row.id)?.coverUrl ?? (row.coverImageUrl?.trim() ? row.coverImageUrl.trim() : null),
          family: row.family,
          subcategory,
          kind,
          model: kind ? buildModelValues(kind, row, standardsByProduct.get(row.id) ?? [], ovenLabel(row.id)) : null,
        },
      ];
    }),
  );
}
