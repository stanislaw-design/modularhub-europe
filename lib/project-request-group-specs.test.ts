import { describe, expect, it } from "vitest";
import {
  groupGeneralSchema,
  groupPositionSchema,
  mergePositionWithGeneral,
  remainingRequestSlots,
  type GroupGeneralInput,
  type GroupPositionInput,
} from "./project-request-group-specs";

// Spec 0092 AC-9, AC-14, AC-17: łączenie informacji ogólnych z nadpisaniami pozycji.
const general = groupGeneralSchema.parse({
  countryCode: "DE",
  projectType: "resort",
  floorAreaM2Min: 50,
  floorAreaM2Max: 80,
  completionStandard: "deweloperski",
  startWindowFrom: "2027-01-01",
  startWindowTo: "2027-02-01",
  deliveryWindowFrom: "2027-04-01",
  deliveryWindowTo: "2027-06-30",
} satisfies GroupGeneralInput);

function position(overrides: Partial<GroupPositionInput> = {}) {
  return groupPositionSchema.parse({ family: "dom", unitCount: 5, ...overrides });
}

describe("mergePositionWithGeneral", () => {
  it("inherits every default when the position overrides nothing", () => {
    expect(mergePositionWithGeneral(general, position())).toEqual({
      floorAreaM2Min: 50,
      floorAreaM2Max: 80,
      completionStandard: "deweloperski",
      startWindowFrom: "2027-01-01",
      startWindowTo: "2027-02-01",
      deliveryWindowFrom: "2027-04-01",
      deliveryWindowTo: "2027-06-30",
    });
  });

  it("replaces a window or an area range as a whole pair, never one end only", () => {
    const merged = mergePositionWithGeneral(general, position({ deliveryWindowFrom: "2027-08-01", floorAreaM2Max: 40 }));

    expect(merged.deliveryWindowFrom).toBe("2027-08-01");
    // Koniec okna z informacji ogólnych (30.06) byłby przed nowym początkiem, więc nie jest brany.
    expect(merged.deliveryWindowTo).toBeNull();
    expect(merged.floorAreaM2Min).toBeNull();
    expect(merged.floorAreaM2Max).toBe(40);
    expect(merged.startWindowFrom).toBe("2027-01-01");
  });

  it("overrides the standard on its own", () => {
    expect(mergePositionWithGeneral(general, position({ completionStandard: "pod-klucz" })).completionStandard).toBe("pod-klucz");
  });

  it("gives nulls when neither the position nor the general data has a value", () => {
    const empty = groupGeneralSchema.parse({ countryCode: "PL", projectType: "other" });
    expect(Object.values(mergePositionWithGeneral(empty, position()))).toEqual([null, null, null, null, null, null, null]);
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
    expect(groupGeneralSchema.safeParse({ countryCode: "PL", projectType: "resort", floorAreaM2Min: 90, floorAreaM2Max: 60 }).success).toBe(false);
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
