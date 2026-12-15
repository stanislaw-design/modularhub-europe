// @vitest-environment node
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { sizes } from "./model";
import { addSeat, type WalkAssets } from "./walk-assets";

describe("living room GLB assets", () => {
  for (const kind of ["sofa", "chair"] as const) {
    it(
      kind + " matches the placement footprint and isolates finishes",
      async () => {
        const file = await readFile("public/studio/cove-" + kind + ".glb");
        const { scene } = await new GLTFLoader().parseAsync(
          Uint8Array.from(file).buffer,
          "",
        );
        const assets: WalkAssets = {
          sofa: undefined,
          chair: undefined,
          linen: undefined,
          boards: undefined,
          oak: undefined,
          [kind]: scene,
        };
        const a = new T.Group(),
          b = new T.Group();
        expect(addSeat(a, kind, assets, 0x123456)).toBe(true);
        expect(addSeat(b, kind, assets)).toBe(true);
        const bounds = new T.Box3().setFromObject(a, true);
        const [width, depth] = sizes[kind];
        expect(bounds.min.y).toBeCloseTo(0, 5);
        expect(bounds.min.x).toBeCloseTo(-width / 2, 5);
        expect(bounds.max.x).toBeCloseTo(width / 2, 5);
        expect(bounds.min.z).toBeCloseTo(-depth / 2, 5);
        expect(bounds.max.z).toBeCloseTo(depth / 2, 5);
        const body = kind === "sofa" ? "linen" : "terracotta";
        const part = (g: T.Group, name: string) =>
          g.getObjectByName(name) as T.Mesh<
            T.BufferGeometry,
            T.MeshStandardMaterial
          >;
        expect(part(a, body).material.color.getHex()).toBe(0x123456);
        expect(part(b, body).material.color.getHex()).not.toBe(0x123456);
        expect(part(a, "walnut").material.color.getHex()).toBe(
          part(b, "walnut").material.color.getHex(),
        );
        expect(part(a, body).geometry.attributes.color.normalized).toBe(true);
        expect(part(a, body).geometry).toBe(part(b, body).geometry);
      },
    );
  }
});
