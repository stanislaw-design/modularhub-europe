// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { readFile } from "node:fs/promises";
import { build } from "./scene";
import { applyIndirect, matchesShowroom, receivers } from "./indirect";
import { showroom, level } from "./model";

describe("Cycles daylight", () => {
  it("only uses baked illumination for the exact plan", () => {
    expect(matchesShowroom(level(showroom, 0))).toBe(true);
    expect(matchesShowroom({ ...showroom, lights: [] })).toBe(false);
    expect(
      matchesShowroom({ ...showroom, items: showroom.items.slice(1) }),
    ).toBe(false);
    expect(matchesShowroom({ ...showroom, flooring: "walnut" })).toBe(false);
  });
  it("loads the shipped vertex data on the actual model and rejects partial files", async () => {
    const file = async (name: string) =>
      Uint8Array.from(await readFile("public/studio/" + name)).buffer;
    const model = async (name: string) =>
      (await new GLTFLoader().parseAsync(await file(name), "")).scene;
    const bytes = await file("showroom.bin");
    const ctx = new Proxy(
      { createImageData: () => ({ data: new Uint8Array(256 * 256 * 4) }) },
      { get: (target, key) => Reflect.get(target, key) ?? (() => {}) },
    );
    const assets = {
      sofa: await model("cove-sofa.glb"),
      chair: await model("cove-chair.glb"),
      plant: await model("cove-plant.glb"),
      decor: await model("cove-decor.glb"),
      shelf: await model("cove-shelf.glb"),
      curtain: await model("cove-curtain.glb"),
      linen: undefined,
      boards: undefined,
      oak: undefined,
    };
    vi.stubGlobal("document", {
      createElement: () => ({ getContext: () => ctx }),
    });
    try {
      const { group } = build(level(showroom, 0), true, -1, false, assets);
      expect(applyIndirect(group, showroom, bytes.slice(0, -1))).toBe(false);
      expect(applyIndirect(group, showroom, bytes)).toBe(true);
      const parts = receivers(group);
      const plants = parts.filter((part) => part.material.name === "planter");
      expect(plants).toHaveLength(2);
      expect(plants[0].geometry.attributes.bounceRGB).not.toBe(
        plants[1].geometry.attributes.bounceRGB,
      );
      expect(parts.length).toBeGreaterThan(100);
      for (const { geometry } of parts)
        expect(geometry.attributes.bounceRGB.count).toBe(
          geometry.attributes.position.count,
        );
      expect(parts[1].geometry.attributes.uv1.count).toBe(
        parts[1].geometry.attributes.position.count,
      );
      expect(
        parts[1].geometry.attributes.bounceRGB.array.some((x) => x > 20),
      ).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
