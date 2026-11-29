import { describe, expect, it } from "vitest";
import {
  areaMatchesModel,
  heaterFromOvenLabel,
  investorStartFromModel,
  isOvenGroupName,
  kindFor,
  modelCompletionStandard,
  parseInvestorSpecs,
  readPositionSpecs,
  rowOrigin,
  specValueEquals,
} from "./project-request-position-specs";

describe("kindFor (spec 0093 Feature design)", () => {
  it("maps family and subcategory to a kind", () => {
    expect(kindFor("dom", null)).toBe("dom");
    expect(kindFor("spa-modulowe", "sauna")).toBe("sauna");
    expect(kindFor("spa-modulowe", "jacuzzi")).toBe("jacuzzi");
    expect(kindFor("kontenery-modulowe", "mieszkalne")).toBe("kontener-mieszkalny");
    expect(kindFor("kontenery-modulowe", "gastronomiczne")).toBe("kontener-gastronomiczny");
    expect(kindFor("kontenery-modulowe", "uslugowe")).toBe("kontener-uslugowy");
    expect(kindFor("outdoor-kitchen", null)).toBe("kuchnia");
  });

  it("gives no kind for wellness-combo, a container without subcategory and outdoor-tv", () => {
    expect(kindFor("spa-modulowe", "wellness-combo")).toBeNull();
    expect(kindFor("spa-modulowe", null)).toBeNull();
    expect(kindFor("kontenery-modulowe", null)).toBeNull();
    expect(kindFor("outdoor-tv", null)).toBeNull();
  });
});

describe("heaterFromOvenLabel (AC-11, default oven labels from the dev DB)", () => {
  it.each([
    ["Bez pieca", undefined], // Cocomodule
    ["Piec 6 kW ze sterowaniem na piecu, kamienie 10 kg (w cenie)", "electric"], // Modu-Home
    ["Piec opalany drewnem Diabaz", "wood"], // Life Polska
    ["Tulikivi Tuisku Rigata 9kW (SPA Control wifi + kamienie)", "electric"], // Kora
    ["Piec na pelet", "wood"],
    ["Wood burning stove Harvia", "wood"],
    ["Holzofen", "wood"],
    ["Piec elektryczny Harvia", "electric"],
    ["Piec gazowy 12 kW", undefined],
    ["Kamienie do pieca", undefined],
    [null, undefined],
  ])("%s → %s", (label, expected) => {
    expect(heaterFromOvenLabel(label)).toBe(expected);
  });

  it("knows a known limitation: a wood stove described by brand and power reads as electric", () => {
    expect(heaterFromOvenLabel("Narvi 9 kW")).toBe("electric");
  });

  it("recognises oven groups by a trimmed, case insensitive 'Piec' prefix", () => {
    expect(isOvenGroupName("Piec")).toBe(true);
    expect(isOvenGroupName("  piec w saunie")).toBe(true);
    expect(isOvenGroupName("Kamienie")).toBe(false);
  });
});

describe("modelCompletionStandard (AC-10)", () => {
  it("one variant gives its standard", () => {
    expect(modelCompletionStandard(["deweloperski"], null)).toBe("deweloperski");
  });
  it("variants with the same standard give that standard", () => {
    expect(modelCompletionStandard(["pod-klucz", "pod-klucz"], "deweloperski")).toBe("pod-klucz");
  });
  it("variants with different standards give no value", () => {
    expect(modelCompletionStandard(["deweloperski", "pod-klucz"], "pod-klucz")).toBeUndefined();
  });
  it("no variants falls back to the product standard", () => {
    expect(modelCompletionStandard([], "surowy-zamkniety")).toBe("surowy-zamkniety");
  });
  it("'katalogowy' is not a selectable standard", () => {
    expect(modelCompletionStandard(["katalogowy"], null)).toBeUndefined();
  });
});

describe("comparison with the model (AC-19)", () => {
  it("lists are equal regardless of order", () => {
    expect(specValueEquals(["grill", "sink"], ["sink", "grill"])).toBe(true);
    expect(specValueEquals(["grill"], ["sink", "grill"])).toBe(false);
  });
  it("area range 50 to 80 matches a 60 m² model, 70 to 80 does not", () => {
    expect(areaMatchesModel(50, 80, 60)).toBe(true);
    expect(areaMatchesModel(70, 80, 60)).toBe(false);
    expect(areaMatchesModel(60, null, 60)).toBe(true);
    expect(areaMatchesModel(null, null, 60)).toBe(false);
  });
  it("row origin: from the model, changed, or no tag without a model value", () => {
    const model = { seats: 6, heater: "electric" };
    expect(rowOrigin(["seats"], { seats: 6 }, model)).toBe("model");
    expect(rowOrigin(["seats"], { seats: 8 }, model)).toBe("changed");
    expect(rowOrigin(["seats"], {}, model)).toBe("changed");
    expect(rowOrigin(["heater", "infraredPanels"], { heater: "electric", infraredPanels: true }, model)).toBe("model");
    expect(rowOrigin(["antechamber"], { antechamber: "yes" }, model)).toBeNull();
    expect(rowOrigin(["seats"], { seats: 6 }, null)).toBeNull();
  });
});

describe("investor values (AC-9, AC-12)", () => {
  it("drops empty lists and duplicates", () => {
    expect(parseInvestorSpecs("kuchnia", { equipment: [] })).toEqual({ ok: true, values: {} });
    expect(parseInvestorSpecs("kuchnia", { equipment: ["grill", "grill"] }).values).toEqual({ equipment: ["grill"] });
  });
  it("reports the first wrong field", () => {
    expect(parseInvestorSpecs("sauna", { seats: 99 })).toEqual({ ok: false, field: "seats" });
    expect(parseInvestorSpecs("dom", { heatSource: "inne" })).toEqual({ ok: false, field: "heatSource" });
    expect(parseInvestorSpecs("kuchnia", { lengthM: 2.55 })).toEqual({ ok: false, field: "lengthM" });
  });
  it("rejects keys of another kind", () => {
    expect(parseInvestorSpecs("sauna", { bedrooms: 2 }).ok).toBe(false);
  });
  it("starts from model values that fit the investor ranges", () => {
    expect(investorStartFromModel("sauna", { seats: 40, heater: "wood", antechamber: "no" })).toEqual({ heater: "wood", antechamber: "no" });
    expect(investorStartFromModel("dom", { floorAreaM2: 60, bedrooms: 2 })).toEqual({ bedrooms: 2 });
  });
});

describe("readPositionSpecs (Key invariants: safeParse on read)", () => {
  it("reads a valid document", () => {
    const doc = { v: 1, kind: "sauna", investor: { seats: 8 }, model: { seats: 6, heater: "electric" } };
    expect(readPositionSpecs(doc)).toEqual(doc);
  });
  it("gives null for a broken document", () => {
    expect(readPositionSpecs({ v: 1, kind: "sauna", investor: { seats: "many" }, model: null })).toBeNull();
    expect(readPositionSpecs({ v: 2, kind: "dom", investor: {}, model: null })).toBeNull();
    expect(readPositionSpecs(null)).toBeNull();
  });
});
