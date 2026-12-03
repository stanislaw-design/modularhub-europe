import { describe, expect, it } from "vitest";
import { ATTRIBUTED_PAGE_TYPES, clientEventFromDataset, pageTypeFromPath } from "./analytics-client";

describe("pageTypeFromPath", () => {
  it.each([
    ["/", "home"],
    ["/results", "results"],
    ["/sauna", "other"],
    ["/sauna/kora-relax-550", "sauna"],
    ["/project/x", "project"],
    ["/outdoor-tv/x", "outdoor_tv"],
    ["/outdoor-kitchen", "other"],
    ["/outdoor-kitchen/compact-240", "outdoor_kitchen"],
    ["/modularprojects/x", "modularproject"],
    ["/producers/abc", "producer"],
    ["/contact", "other"],
  ])("%s -> %s", (path, type) => {
    expect(pageTypeFromPath(path)).toBe(type);
  });

  it("leaves detail pages to the attribution component", () => {
    expect(ATTRIBUTED_PAGE_TYPES.has(pageTypeFromPath("/sauna/x"))).toBe(true);
    expect(ATTRIBUTED_PAGE_TYPES.has(pageTypeFromPath("/results"))).toBe(false);
  });
});

describe("clientEventFromDataset (spec 0090 AC-20)", () => {
  it("reads an entry door with its location", () => {
    expect(clientEventFromDataset({ entryDoor: "idea", entryLocation: "closing" })).toEqual({
      name: "entry_door_selected",
      properties: { door: "idea", location: "closing" },
    });
  });

  it("reads a request button source", () => {
    expect(clientEventFromDataset({ requestCta: "commercial_displays" })).toEqual({
      name: "request_cta_clicked",
      properties: { source: "commercial_displays" },
    });
  });

  it.each([
    [{ entryDoor: "project" }],
    [{ entryDoor: "shop", entryLocation: "hero" }],
    [{ requestCta: "footer" }],
    [{}],
  ])("ignores unknown or incomplete values %o", (dataset) => {
    expect(clientEventFromDataset(dataset)).toBeNull();
  });
});
