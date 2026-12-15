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
          plant: undefined,
          decor: undefined,
          shelf: undefined,
          curtain: undefined,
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

it("keeps the settled cloth, plant and tabletop pieces within their placement bounds", async () => {
  const load = async (name: string) => {
    const file = await readFile("public/studio/cove-" + name + ".glb");
    return (await new GLTFLoader().parseAsync(Uint8Array.from(file).buffer, ""))
      .scene;
  };
  const bounds = (o: T.Object3D) => new T.Box3().setFromObject(o, true);
  const plant = await load("plant");
  const box = bounds(plant);
  expect(box.min.y).toBeCloseTo(0, 5);
  for (const axis of ["x", "z"] as const) {
    expect(Math.max(-box.min[axis], box.max[axis])).toBeLessThanOrEqual(
      sizes.plant[0] / 2,
    );
  }
  const leaves = plant.getObjectByName("leaves") as T.Mesh;
  expect(leaves.geometry.attributes.color.count).toBeGreaterThan(1000);
  const panel = bounds(await load("curtain"));
  expect(panel.min.y).toBeCloseTo(0.025, 4);
  expect(panel.max.y).toBeCloseTo(2.63, 4);
  expect(panel.max.z - panel.min.z).toBeGreaterThan(0.05);
  const shelf = await load("shelf");
  const contents = bounds(shelf);
  expect(contents.min.y).toBeCloseTo(0.5125, 4);
  expect(contents.max.y).toBeLessThan(1.7325);
  expect(bounds(shelf.getObjectByName("stoneware")!).min.y).toBeCloseTo(
    0.9375,
    4,
  );
  expect(Math.max(-contents.min.z, contents.max.z)).toBeLessThan(
    sizes.shelf[1] / 2,
  );
  const decor = await load("decor");
  expect(bounds(decor).min.y).toBeCloseTo(0, 5);
  const bowl = bounds(decor.getObjectByName("celadon")!);
  decor.traverse((part) => {
    if (part instanceof T.Mesh && part.material.name.startsWith("cloth"))
      expect(bowl.intersectsBox(bounds(part))).toBe(false);
  });
});
