import { expect, it } from "vitest";
import * as T from "three";
import { furnitureParent, placement } from "./furniture-drag";
import { showroom } from "./model";

it("selects the whole item when grabbing a nested GLB mesh", () => {
  const root = new T.Group(),
    item = new T.Group(),
    leaf = new T.Mesh();
  item.userData.index = 0;
  root.add(item.add(new T.Group().add(leaf)));
  expect(furnitureParent(leaf, root)).toBe(item);
  const wall = new T.Mesh();
  root.add(new T.Group().add(wall));
  expect(furnitureParent(wall, root)).toBeNull();
});

it("snaps a preview without moving the saved item and permits furniture on a rug", () => {
  const index = showroom.items.findIndex((item) => item.kind === "coffee");
  const original = { ...showroom.items[index] };
  expect(placement(showroom, index, -1.87, -0.97)).toEqual({
    x: -1.9,
    z: -1,
    allowed: true,
  });
  expect(showroom.items[index]).toEqual(original);
});

it("rejects furniture collisions, the walk start, partition, and outside drops", () => {
  const index = showroom.items.findIndex((item) => item.kind === "coffee");
  for (const [x, z] of [
    [-2, -2.2],
    [-1, 1.8],
    [1, 1.5],
    [5, 0],
  ]) {
    expect(placement(showroom, index, x, z).allowed).toBe(false);
  }
});
