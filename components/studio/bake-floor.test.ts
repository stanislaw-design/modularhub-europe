import { describe, expect, it } from "vitest";
import * as T from "three";
import { bakeFloor } from "./bake-floor";
import { showroom } from "./model";

function surface() {
  return new T.Mesh(
    new T.BoxGeometry(1, 0.01, 1),
    new T.MeshStandardMaterial(),
  );
}
describe("static floor lighting", () => {
  it("uses the same light and occlusion maps for rotated rugs and the floor", () => {
    const apply = bakeFloor(showroom);
    const floor = surface(),
      rug = surface();
    rug.rotation.y = Math.PI / 2;
    rug.position.set(-2, 0, 1);
    apply(floor);
    apply(rug);
    expect(rug.material.lightMap).toBe(floor.material.lightMap);
    expect(rug.material.aoMap).toBe(floor.material.aoMap);
    const uv = rug.geometry.attributes.uv1;
    const pos = rug.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      expect(uv.getX(i)).toBeCloseTo(0.5 + (pos.getZ(i) - 2) / showroom.width);
      expect(uv.getY(i)).toBeCloseTo(0.5 + (1 - pos.getX(i)) / showroom.depth);
    }
  });
  it("recalculates shadows after removing furniture and daylight after closing windows", () => {
    const before = surface(),
      after = surface();
    bakeFloor(showroom)(before);
    bakeFloor({
      ...showroom,
      items: [],
      sides: showroom.sides!.map(() => ({ at: 0.5, opening: "solid" })),
    })(after);
    const pixel = (showroom.depth / 2 - 2.2) * 32;
    const offset =
      Math.floor(pixel) * showroom.width * 32 + (showroom.width / 2 - 2) * 32;
    const value = (t: T.Texture | null, i: number) =>
      (t!.image as { data: Uint8Array }).data[i];
    expect(value(before.material.aoMap, offset)).toBeLessThan(
      value(after.material.aoMap, offset),
    );
    expect(value(before.material.lightMap, offset * 4)).toBeGreaterThan(0);
    expect(value(after.material.lightMap, offset * 4)).toBe(0);
  });
});
