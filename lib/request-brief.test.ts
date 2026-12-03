import { describe, expect, it } from "vitest";
import {
  briefRows,
  buildAnswerChecklist,
  daysUntilDeadline,
  parseRequestBrief,
  titleNounKey,
  type RequestBriefSource,
} from "./request-brief";

// Spec 0093 kawałek 4: dane widoku zapytania (AC-19, AC-23, AC-26).
function source(overrides: Partial<RequestBriefSource> = {}): RequestBriefSource {
  return {
    isPlatformOwned: false,
    title: null,
    unitCount: 5,
    families: ["spa-modulowe"],
    spaSubcategory: "sauna",
    containerSubcategory: null,
    projectType: "holiday-park",
    countryName: "Holandia",
    locationDetail: null,
    deadlineAt: new Date("2026-12-10T12:00:00Z"),
    startWindowFrom: null,
    startWindowTo: null,
    deliveryWindowFrom: null,
    deliveryWindowTo: null,
    intendedUse: null,
    intendedUseMonths: null,
    floorAreaM2Min: null,
    floorAreaM2Max: null,
    completionStandard: null,
    positionSpecs: null,
    siteScope: null,
    positionNote: null,
    extrasNote: null,
    inspiration: null,
    ...overrides,
  };
}

const saunaSpecs = {
  v: 1,
  kind: "sauna",
  investor: { seats: 8, heater: "wood", antechamber: "yes" },
  model: { seats: 6, heater: "wood" },
};

describe("parseRequestBrief (AC-26)", () => {
  it("reads a valid document and site scope", () => {
    const { brief, broken } = parseRequestBrief(source({ positionSpecs: saunaSpecs, siteScope: { access: "difficult" } }));
    expect(broken).toEqual([]);
    expect(brief.kind).toBe("sauna");
    expect(brief.specs?.investor.seats).toBe(8);
    expect(brief.site).toEqual({ access: "difficult" });
  });

  it("drops a document that fails the schema and reports it", () => {
    const { brief, broken } = parseRequestBrief(
      source({ positionSpecs: { v: 1, kind: "sauna", investor: { seats: "many" }, model: null }, siteScope: { access: 5 } }),
    );
    expect(brief.specs).toBeNull();
    expect(brief.site).toBeNull();
    expect(broken).toEqual(["position_specs", "site_scope"]);
  });

  it("drops a document whose kind differs from the request family and subcategory", () => {
    const { brief, broken } = parseRequestBrief(source({ spaSubcategory: "jacuzzi", positionSpecs: saunaSpecs }));
    expect(brief.specs).toBeNull();
    expect(broken).toEqual(["position_specs"]);
  });

  it("treats an old request without new columns as clean", () => {
    const { brief, broken } = parseRequestBrief(source({ families: ["dom"], spaSubcategory: null }));
    expect(broken).toEqual([]);
    expect(brief.kind).toBe("dom");
    expect(brief.specs).toBeNull();
    expect(brief.site).toBeNull();
  });

  it("has no kind for several families (old 0070 requests)", () => {
    expect(parseRequestBrief(source({ families: ["dom", "spa-modulowe"], spaSubcategory: null })).brief.kind).toBeNull();
  });
});

describe("briefRows (AC-19)", () => {
  const house = (overrides: Partial<RequestBriefSource>) =>
    parseRequestBrief(
      source({
        families: ["dom"],
        spaSubcategory: null,
        positionSpecs: { v: 1, kind: "dom", investor: {}, model: { floorAreaM2: 60, completionStandard: "deweloperski" } },
        ...overrides,
      }),
    ).brief;

  it("area 50 to 80 with model 60 has no mark, 70 to 80 is a change", () => {
    expect(briefRows(house({ floorAreaM2Min: 50, floorAreaM2Max: 80 }))[0]).toMatchObject({ id: "area", mark: null });
    expect(briefRows(house({ floorAreaM2Min: 70, floorAreaM2Max: 80 }))[0]).toMatchObject({ id: "area", mark: "change" });
  });

  it("standard equal to the model has no mark, a different one is a change", () => {
    expect(briefRows(house({ completionStandard: "deweloperski" }))).toEqual([
      expect.objectContaining({ id: "standard", mark: null }),
    ]);
    expect(briefRows(house({ completionStandard: "pod-klucz" }))).toEqual([
      expect.objectContaining({ id: "standard", mark: "change", model: "deweloperski" }),
    ]);
  });

  it("marks change, requirement and none for sauna rows, in table order, hiding no preference", () => {
    const rows = briefRows(parseRequestBrief(source({ positionSpecs: saunaSpecs })).brief);
    expect(rows.map((row) => (row.id === "spec" ? [row.key, row.mark] : [row.id, row.mark]))).toEqual([
      ["seats", "change"],
      ["heater", null],
      ["antechamber", "requirement"],
    ]);
  });

  it("compares lists regardless of order", () => {
    const rows = briefRows(
      parseRequestBrief(
        source({
          families: ["outdoor-kitchen"],
          spaSubcategory: null,
          positionSpecs: { v: 1, kind: "kuchnia", investor: { equipment: ["sink", "grill"] }, model: { equipment: ["grill", "sink"] } },
        }),
      ).brief,
    );
    expect(rows).toEqual([expect.objectContaining({ key: "equipment", mark: null })]);
  });

  it("own project: every row is a requirement", () => {
    const rows = briefRows(
      parseRequestBrief(source({ positionSpecs: { v: 1, kind: "sauna", investor: { seats: 4 }, model: null } })).brief,
    );
    expect(rows).toEqual([expect.objectContaining({ key: "seats", mark: "requirement" })]);
  });

  it("old request shows only area and standard when present, nothing otherwise (AC-26)", () => {
    const old = (overrides: Partial<RequestBriefSource>) =>
      briefRows(parseRequestBrief(source({ families: ["dom", "spa-modulowe"], spaSubcategory: null, ...overrides })).brief);
    expect(old({}).length).toBe(0);
    expect(old({ floorAreaM2Min: 60, completionStandard: "pod-klucz" }).map((row) => [row.id, row.mark])).toEqual([
      ["area", "requirement"],
      ["standard", "requirement"],
    ]);
  });
});

describe("buildAnswerChecklist (AC-23)", () => {
  it("one item per marked row, offer item, difficult or unknown access and unknown utilities", () => {
    const brief = parseRequestBrief(
      source({ positionSpecs: saunaSpecs, siteScope: { offerIncludes: ["transport", "foundations"], access: "unknown", utilities: "unknown" } }),
    ).brief;
    const items = buildAnswerChecklist(briefRows(brief), brief.site);
    expect(items.map((item) => (item.type === "offer" ? `offer:${item.item}` : item.type === "access" ? `access:${item.access}` : item.type))).toEqual([
      "change",
      "requirement",
      "offer:transport",
      "offer:foundations",
      "access:unknown",
      "utilitiesUnknown",
    ]);
  });

  it("is empty with no marks, crane access and known utilities", () => {
    const brief = parseRequestBrief(
      source({
        positionSpecs: { v: 1, kind: "sauna", investor: { seats: 6 }, model: { seats: 6 } },
        siteScope: { access: "crane-ok", utilities: ["water"] },
      }),
    ).brief;
    expect(buildAnswerChecklist(briefRows(brief), brief.site)).toEqual([]);
  });
});

describe("titleNounKey and daysUntilDeadline (AC-18)", () => {
  it("uses the kind, then the family, wellness-combo and mixed", () => {
    expect(titleNounKey(parseRequestBrief(source()).brief)).toBe("sauna");
    expect(titleNounKey(parseRequestBrief(source({ spaSubcategory: "wellness-combo" })).brief)).toBe("wellness-combo");
    expect(titleNounKey(parseRequestBrief(source({ families: ["kontenery-modulowe"], spaSubcategory: null })).brief)).toBe("kontenery-modulowe");
    expect(titleNounKey(parseRequestBrief(source({ families: ["outdoor-tv"], spaSubcategory: null })).brief)).toBe("outdoor-tv");
    expect(titleNounKey(parseRequestBrief(source({ families: ["dom", "outdoor-tv"], spaSubcategory: null })).brief)).toBe("mixed");
  });

  it("counts days up and gives -1 after the deadline", () => {
    const deadline = new Date("2026-12-10T12:00:00Z");
    expect(daysUntilDeadline(deadline, Date.parse("2026-12-07T12:00:00Z"))).toBe(3);
    expect(daysUntilDeadline(deadline, Date.parse("2026-12-10T11:00:00Z"))).toBe(1);
    expect(daysUntilDeadline(deadline, Date.parse("2026-12-10T13:00:00Z"))).toBe(-1);
  });
});
