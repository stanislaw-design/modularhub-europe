import { describe, expect, it } from "vitest";
import type { Project } from "@/lib/data/types";
import {
  buildOutdoorKitchenHref,
  filterOutdoorKitchens,
  hasActiveOutdoorKitchenFilter,
  parseOutdoorKitchenSearchParams,
} from "./outdoor-kitchen-filters";
import { splitOutdoorKitchenSections } from "./outdoor-kitchen-sections";

function kitchen(id: string, kitchenType: "box" | "modular", priceMin: number): Project {
  return {
    id,
    priceMin,
    priceOnRequest: false,
    outdoorKitchenTechnicalSpecs: { kitchenType } as Project["outdoorKitchenTechnicalSpecs"],
  } as Project;
}

const all = [
  kitchen("compact", "modular", 4554),
  kitchen("wood", "box", 6500),
  kitchen("premium-360", "modular", 8750),
  kitchen("set", "box", 15600),
];

describe("parseOutdoorKitchenSearchParams", () => {
  // Spec 0090 AC-22: filtra ceny już nie ma, stare parametry ceny są ignorowane.
  it("reads type and sort, and ignores old price params", () => {
    expect(
      parseOutdoorKitchenSearchParams({ type: "box", priceMin: "5000", priceMax: "7500", sort: "price-desc" }),
    ).toEqual({ type: "box", sort: "price-desc" });
    expect(hasActiveOutdoorKitchenFilter(parseOutdoorKitchenSearchParams({ priceMin: "5000" }))).toBe(false);
  });

  it("drops unknown values silently", () => {
    expect(parseOutdoorKitchenSearchParams({ type: "island", sort: "name" })).toEqual({ type: undefined, sort: undefined });
  });
});

describe("buildOutdoorKitchenHref and hasActiveOutdoorKitchenFilter", () => {
  it("round trips the filter through the URL", () => {
    const filter = { type: "modular" as const, sort: "price-asc" as const };
    const href = buildOutdoorKitchenHref("de", filter);
    expect(href).toBe("/de/outdoor-kitchen?type=modular&sort=price-asc");
    const params = Object.fromEntries(new URLSearchParams(href.split("?")[1]));
    expect(parseOutdoorKitchenSearchParams(params)).toEqual(filter);
  });

  it("builds the bare path without a filter", () => {
    expect(buildOutdoorKitchenHref("pl")).toBe("/pl/outdoor-kitchen");
    expect(hasActiveOutdoorKitchenFilter({})).toBe(false);
    expect(hasActiveOutdoorKitchenFilter({ sort: "price-desc" })).toBe(true);
  });
});

describe("filterOutdoorKitchens", () => {
  it("filters by kitchen type", () => {
    expect(filterOutdoorKitchens(all, { type: "box" }).map((p) => p.id)).toEqual(["wood", "set"]);
  });

  it("keeps every kitchen without a type filter", () => {
    expect(filterOutdoorKitchens(all, {}).map((p) => p.id)).toEqual(["compact", "wood", "premium-360", "set"]);
  });

  it("sorts each section descending when asked", () => {
    const sections = splitOutdoorKitchenSections(all, "price-desc");
    expect(sections[0].projects.map((p) => p.id)).toEqual(["set", "wood"]);
    expect(sections[1].projects.map((p) => p.id)).toEqual(["premium-360", "compact"]);
  });
});
