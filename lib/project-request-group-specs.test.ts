import { describe, expect, it } from "vitest";
import {
  groupGeneralSchema,
  groupPositionSchema,
  mergePositionWithGeneral,
  remainingRequestSlots,
  type GroupGeneralInput,
  type GroupPositionInput,
} from "./project-request-group-specs";

// Spec 0092 AC-9, AC-14, AC-17 i spec 0093 AC-1, AC-2: łączenie informacji ogólnych z pozycją.
const general = groupGeneralSchema.parse({
  countryCode: "DE",
  projectType: "resort",
  startWindowFrom: "2027-01-01",
  startWindowTo: "2027-02-01",
  deliveryWindowFrom: "2027-04-01",
  deliveryWindowTo: "2027-06-30",
} satisfies GroupGeneralInput);

function position(overrides: Partial<GroupPositionInput> = {}) {
  return groupPositionSchema.parse({ family: "dom", unitCount: 5, ...overrides });
}

describe("mergePositionWithGeneral", () => {
  it("inherits only the windows, never an area or a standard (0093 AC-1)", () => {
    expect(mergePositionWithGeneral(general, position(), "dom")).toEqual({
      floorAreaM2Min: null,
      floorAreaM2Max: null,
      completionStandard: null,
      startWindowFrom: "2027-01-01",
      startWindowTo: "2027-02-01",
      deliveryWindowFrom: "2027-04-01",
      deliveryWindowTo: "2027-06-30",
    });
  });

  it("replaces a window as a whole pair, never one end only", () => {
    const merged = mergePositionWithGeneral(general, position({ deliveryWindowFrom: "2027-08-01" }), "dom");

    expect(merged.deliveryWindowFrom).toBe("2027-08-01");
    // Koniec okna z informacji ogólnych (30.06) byłby przed nowym początkiem, więc nie jest brany.
    expect(merged.deliveryWindowTo).toBeNull();
    expect(merged.startWindowFrom).toBe("2027-01-01");
  });

  it("keeps the area and standard of a house position", () => {
    const merged = mergePositionWithGeneral(general, position({ floorAreaM2Min: 50, floorAreaM2Max: 80, completionStandard: "pod-klucz" }), "dom");
    expect(merged).toMatchObject({ floorAreaM2Min: 50, floorAreaM2Max: 80, completionStandard: "pod-klucz" });
  });

  it("keeps the area but drops the standard of a container (0093 AC-2)", () => {
    const merged = mergePositionWithGeneral(
      general,
      position({ family: "kontenery-modulowe", floorAreaM2Min: 15, floorAreaM2Max: 30, completionStandard: "pod-klucz" }),
      "kontenery-modulowe",
    );
    expect(merged).toMatchObject({ floorAreaM2Min: 15, floorAreaM2Max: 30, completionStandard: null });
  });

  it.each(["spa-modulowe", "outdoor-kitchen", "outdoor-tv"] as const)("drops both for %s even when the browser sends them", (family) => {
    const merged = mergePositionWithGeneral(
      general,
      position({ family, floorAreaM2Min: 6, floorAreaM2Max: 6, completionStandard: "pod-klucz" }),
      family,
    );
    expect(merged).toMatchObject({ floorAreaM2Min: null, floorAreaM2Max: null, completionStandard: null });
  });

  it("follows the family given by the server, not the one in the position", () => {
    // Przeglądarka twierdzi „dom”, a produkt w bazie jest sauną.
    const merged = mergePositionWithGeneral(general, position({ completionStandard: "pod-klucz" }), "spa-modulowe");
    expect(merged.completionStandard).toBeNull();
  });

  it("gives nulls when neither the position nor the general data has a value", () => {
    const empty = groupGeneralSchema.parse({ countryCode: "PL", projectType: "other" });
    expect(Object.values(mergePositionWithGeneral(empty, position(), "dom"))).toEqual([null, null, null, null, null, null, null]);
  });
});

describe("group schemas", () => {
  it("require a quantity of at least one and a known family", () => {
    expect(groupPositionSchema.safeParse({ family: "dom", unitCount: 0 }).success).toBe(false);
    expect(groupPositionSchema.safeParse({ family: "garaz", unitCount: 1 }).success).toBe(false);
    expect(groupPositionSchema.safeParse({ family: "dom" }).success).toBe(false);
  });

  it("cap the fallback name at 120 characters and drop empty notes", () => {
    expect(groupPositionSchema.safeParse({ family: "dom", unitCount: 1, fallbackName: "x".repeat(121) }).success).toBe(false);
    expect(position({ note: "   " }).note).toBeUndefined();
  });

  it("reject inverted windows and area ranges", () => {
    expect(groupPositionSchema.safeParse({ family: "dom", unitCount: 1, deliveryWindowFrom: "2027-05-01", deliveryWindowTo: "2027-04-01" }).success).toBe(false);
    expect(groupPositionSchema.safeParse({ family: "dom", unitCount: 1, floorAreaM2Min: 90, floorAreaM2Max: 60 }).success).toBe(false);
  });

  it("drop an area or a standard sent in the general data (0093 AC-1)", () => {
    const parsed = groupGeneralSchema.parse({ countryCode: "PL", projectType: "resort", floorAreaM2Min: 50, completionStandard: "pod-klucz" });
    expect(parsed).not.toHaveProperty("floorAreaM2Min");
    expect(parsed).not.toHaveProperty("completionStandard");
  });

  it("require months for seasonal use, like the single request form", () => {
    expect(groupGeneralSchema.safeParse({ countryCode: "PL", projectType: "resort", intendedUse: "seasonal" }).success).toBe(false);
    expect(groupGeneralSchema.safeParse({ countryCode: "PL", projectType: "resort", intendedUse: "seasonal", intendedUseMonths: 6 }).success).toBe(true);
  });

  it("accept only the six market countries", () => {
    expect(groupGeneralSchema.safeParse({ countryCode: "US", projectType: "resort" }).success).toBe(false);
  });
});

describe("remainingRequestSlots", () => {
  it("is fifteen minus the active requests, never below zero", () => {
    expect(remainingRequestSlots(12)).toBe(3);
    expect(remainingRequestSlots(0)).toBe(15);
    expect(remainingRequestSlots(20)).toBe(0);
  });
});
