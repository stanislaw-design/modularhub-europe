import { describe, expect, it } from "vitest";
import { mergePositionWithGeneral, groupGeneralSchema, groupPositionSchema } from "@/lib/project-request-group-specs";
import { EMPTY_GENERAL, emptyPosition, type CartItem } from "@/lib/request-cart";
import {
  buildGeneralInput,
  buildPositionInput,
  copyOverrides,
  generalErrors,
  positionErrors,
  quarterEndDate,
  quarterStartDate,
  quarterWindow,
  upcomingQuarters,
} from "./wizard-model";

const house: CartItem = { key: "11111111-1111-4111-8111-111111111111", productId: "11111111-1111-4111-8111-111111111111", family: "dom", name: "Pomerania 57" };
const note = (name: string, url: string) => `Inspiracja: ${name} (${url})`;

describe("quarters", () => {
  it("lists upcoming quarters from the current one", () => {
    expect(upcomingQuarters(new Date("2026-11-26"), 3)).toEqual(["2026-Q4", "2027-Q1", "2027-Q2"]);
  });
  it("maps quarters to dates", () => {
    expect(quarterStartDate("2027-Q2")).toBe("2027-04-01");
    expect(quarterEndDate("2027-Q2")).toBe("2027-06-30");
    expect(quarterEndDate("2028-Q1")).toBe("2028-03-31");
    expect(quarterWindow("2027-Q2", null)).toEqual({ from: "2027-04-01", to: "2027-06-30" });
    expect(quarterWindow(null, null)).toEqual({});
  });
});

describe("validation", () => {
  it("requires country and project type (AC-8)", () => {
    expect(Object.keys(generalErrors(EMPTY_GENERAL)).sort()).toEqual(["country", "projectType"]);
    expect(generalErrors({ ...EMPTY_GENERAL, countryCode: "DE", projectType: "holiday-park" })).toEqual({});
  });
  it("checks window order", () => {
    const base = { ...EMPTY_GENERAL, countryCode: "DE", projectType: "resort" };
    expect(generalErrors({ ...base, startFrom: "2027-Q3", startTo: "2027-Q1" }).start).toBe("errorWindowOrder");
    expect(generalErrors({ ...base, intendedUse: "seasonal", intendedUseMonths: "" }).months).toBe("errorMonths");
  });
  it("requires units on every position and a family on own projects (AC-9, AC-11)", () => {
    expect(positionErrors(emptyPosition(house.key), "dom").units).toBe("errorUnits");
    expect(positionErrors({ ...emptyPosition(null), unitCount: 3 }, null).family).toBe("errorOwnFamily");
    expect(positionErrors({ ...emptyPosition(house.key), unitCount: 10 }, "dom")).toEqual({});
  });
  it("checks the area only where the family has one (0093 AC-2)", () => {
    const inverted = { ...emptyPosition(house.key), unitCount: 1, areaMin: "80", areaMax: "50" };
    expect(positionErrors(inverted, "dom").area).toBe("errorAreaOrder");
    expect(positionErrors(inverted, "kontenery-modulowe").area).toBe("errorAreaOrder");
    expect(positionErrors(inverted, "spa-modulowe").area).toBeUndefined();
  });
});

describe("payload", () => {
  const general = {
    ...EMPTY_GENERAL,
    countryCode: "DE",
    projectType: "holiday-park",
    startFrom: "2027-Q2",
    deliveryFrom: "2027-Q4",
    deliveryTo: "2028-Q1",
  };

  it("passes the server schema and merges like the server (AC-9, AC-14, 0093 AC-1)", () => {
    const generalInput = groupGeneralSchema.parse(buildGeneralInput(general));
    const inherited = groupPositionSchema.parse(buildPositionInput({ ...emptyPosition(house.key), unitCount: 10 }, house, note, "https://x"));
    const overridden = groupPositionSchema.parse(
      buildPositionInput(
        { ...emptyPosition(house.key), unitCount: 20, areaMin: "50", areaMax: "80", completionStandard: "pod-klucz", overrideWindows: true, deliveryFrom: "2028-Q2" },
        house,
        note,
        "https://x",
      ),
    );
    expect(buildGeneralInput(general)).not.toHaveProperty("completionStandard");
    expect(mergePositionWithGeneral(generalInput, inherited, "dom")).toMatchObject({
      floorAreaM2Min: null,
      floorAreaM2Max: null,
      completionStandard: null,
      deliveryWindowFrom: "2027-10-01",
      deliveryWindowTo: "2028-03-31",
    });
    expect(mergePositionWithGeneral(generalInput, overridden, "dom")).toMatchObject({
      floorAreaM2Min: 50,
      floorAreaM2Max: 80,
      completionStandard: "pod-klucz",
      deliveryWindowFrom: "2028-04-01",
      deliveryWindowTo: "2028-06-30",
      startWindowFrom: "2027-04-01",
    });
    expect(inherited.inspirationProductId).toBe(house.productId);
  });

  it("sends a page without a product as own project of its family with a note", () => {
    const displays: CartItem = { key: "/pl/commercial-displays", path: "/pl/commercial-displays", family: "outdoor-tv", name: "Ekrany komercyjne" };
    const input = buildPositionInput({ ...emptyPosition(displays.key), unitCount: 4 }, displays, note, "https://modularhub.eu");
    expect(input.inspirationProductId).toBeUndefined();
    expect(input.family).toBe("outdoor-tv");
    expect(input.note).toBe("Inspiracja: Ekrany komercyjne (https://modularhub.eu/pl/commercial-displays)");
  });

  it("sends a standard only for a house and an area only for a house or a container (0093 AC-2)", () => {
    const sized = { ...emptyPosition("x"), unitCount: 2, areaMin: "20", areaMax: "20", completionStandard: "pod-klucz" };
    const sauna: CartItem = { key: "x", productId: house.productId, family: "spa-modulowe", name: "Sauna" };
    const container: CartItem = { ...sauna, family: "kontenery-modulowe", name: "Kontener" };
    expect(buildPositionInput(sized, sauna, note, "")).toMatchObject({ floorAreaM2Min: undefined, completionStandard: undefined });
    expect(buildPositionInput(sized, container, note, "")).toMatchObject({ floorAreaM2Min: 20, completionStandard: undefined });
    expect(buildPositionInput(sized, { ...sauna, family: "dom" }, note, "")).toMatchObject({ floorAreaM2Min: 20, completionStandard: "pod-klucz" });
  });

  it("copies settings from the previous position, not notes", () => {
    const previous = { ...emptyPosition(house.key), unitCount: 5, completionStandard: "pod-klucz", note: "x" };
    const copied = copyOverrides(emptyPosition("other"), previous);
    expect(copied).toMatchObject({ unitCount: 5, completionStandard: "pod-klucz", note: "", itemKey: "other" });
  });
});
