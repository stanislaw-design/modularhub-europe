import { describe, expect, it, vi } from "vitest";

// Zdjęcia dokumentów ciągną next-auth; okładka nie jest tu sprawdzana.
vi.mock("@/lib/data/projects", () => ({ resolveProductDocumentPhotos: vi.fn().mockResolvedValue(new Map()) }));
import { and, eq, inArray, isNull } from "drizzle-orm";
import { buildModelValues, readModelSpecs } from "./project-request-model-specs";

const base = { floorAreaM2: null, completionStandard: null, bedrooms: null, bathrooms: null, technicalSpecs: null };

describe("buildModelValues (spec 0093 AC-10, AC-11)", () => {
  it("house: area, common variant standard, bedrooms and bathrooms", () => {
    expect(
      buildModelValues("dom", { ...base, floorAreaM2: 60, bedrooms: 2, bathrooms: 1 }, ["deweloperski"], null),
    ).toEqual({ floorAreaM2: 60, completionStandard: "deweloperski", bedrooms: 2, bathrooms: 1 });
  });

  it("sauna: seats, heater from the default oven, antechamber", () => {
    expect(
      buildModelValues("sauna", { ...base, technicalSpecs: { seatingCapacity: 6, hasChangingArea: true } }, [], "Piec opalany drewnem Diabaz"),
    ).toEqual({ seats: 6, heater: "wood", antechamber: "yes" });
  });

  it("kitchen: type, included equipment and length in metres", () => {
    expect(
      buildModelValues(
        "kuchnia",
        {
          ...base,
          technicalSpecs: {
            kitchenType: "box",
            externalDimensionsCm: { length: 245 },
            equipment: { grill: "included", sink: "extra", fridge: "included", cabinets: "none", lighting: "none" },
          },
        },
        [],
        null,
      ),
    ).toEqual({ kitchenType: "box", equipment: ["grill", "fridge"], lengthM: 2.5 });
  });

  it("skips values it cannot read instead of guessing", () => {
    expect(buildModelValues("jacuzzi", { ...base, technicalSpecs: { seatingCapacity: "six", heatingType: "solar" } }, [], null)).toEqual({});
    expect(buildModelValues("kontener-uslugowy", { ...base, floorAreaM2: -3 }, [], null)).toEqual({});
  });
});

// AC-10 i AC-11 na prawdziwych produktach z bazy dev (tylko odczyt).
describe.skipIf(!process.env.DATABASE_URL)("readModelSpecs: real dev products (spec 0093 AC-10, AC-11)", () => {
  async function bySlug(slugs: string[]) {
    const { db } = await import("./db/client");
    const { product } = await import("./db/schema");
    const rows = await db
      .select({ id: product.id, slug: product.slug })
      .from(product)
      .where(and(inArray(product.slug, slugs), isNull(product.deletedAt)));
    const specs = await readModelSpecs(rows.map((row) => row.id));
    return Object.fromEntries(rows.map((row) => [row.slug, specs.get(row.id)]));
  }

  it("house with one variant starts from its standard, house with mixed standards has none", async () => {
    const found = await bySlug(["aldea", "anka-dr-st"]);
    if (!found.aldea || !found["anka-dr-st"]) return; // dane dev zmienione, nie ma czego sprawdzać
    expect(found.aldea.kind).toBe("dom");
    expect(found.aldea.model?.completionStandard).toBe("pod-klucz");
    expect(found.aldea.model?.floorAreaM2).toBe(35);
    expect(found["anka-dr-st"].model?.completionStandard).toBeUndefined();
  });

  it("sauna heaters of the reference producers", async () => {
    const found = await bySlug(["life-polska-discovery", "relax-550", "cocospa-bergen-300", "harmony"]);
    if (found["life-polska-discovery"]) {
      expect(found["life-polska-discovery"].kind).toBe("sauna");
      expect(found["life-polska-discovery"].model?.heater).toBe("wood");
    }
    if (found["relax-550"]) expect(found["relax-550"].model?.heater).toBe("electric");
    if (found["cocospa-bergen-300"]) expect(found["cocospa-bergen-300"].model?.heater).toBeUndefined();
    if (found.harmony) expect(found.harmony.subcategory).toBe("sauna");
  });

  it("returns nothing for an unknown or deleted product", async () => {
    const specs = await readModelSpecs([crypto.randomUUID()]);
    expect(specs.size).toBe(0);
  });
});

void eq;
