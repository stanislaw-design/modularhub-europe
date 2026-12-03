import { describe, expect, it } from "vitest";
import type { Project } from "@/lib/data/types";
import { pickInspirationTeaser } from "./inspiration-teaser";

function project(id: string, overrides: Partial<Project> = {}): Project {
  return {
    id,
    family: "dom",
    spaSubcategory: null,
    featured: false,
    coverImageUrl: `https://example.com/${id}.jpg`,
    ...overrides,
  } as Project;
}

describe("pickInspirationTeaser (spec 0090 AC-2)", () => {
  it("takes one product per family first, then fills with more houses", () => {
    const picked = pickInspirationTeaser([
      project("dom-1"),
      project("dom-2"),
      project("dom-3"),
      project("sauna-1", { family: "spa-modulowe", spaSubcategory: "sauna" }),
      project("sauna-2", { family: "spa-modulowe", spaSubcategory: "sauna" }),
      project("kitchen-1", { family: "outdoor-kitchen" }),
    ]);

    expect(picked.map((p) => p.id)).toEqual(["dom-1", "sauna-1", "kitchen-1", "dom-2"]);
  });

  it("skips products without a photo and puts featured ones first", () => {
    const picked = pickInspirationTeaser([
      project("dom-1"),
      project("dom-2", { featured: true }),
      project("sauna-1", { family: "spa-modulowe", spaSubcategory: "sauna", coverImageUrl: "" }),
    ]);

    expect(picked.map((p) => p.id)).toEqual(["dom-2", "dom-1"]);
  });

  it("returns nothing for an empty list", () => {
    expect(pickInspirationTeaser([])).toEqual([]);
  });
});
