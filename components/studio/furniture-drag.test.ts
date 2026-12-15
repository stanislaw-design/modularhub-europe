import { expect, it } from "vitest";
import { placement } from "./furniture-drag";
import { showroom } from "./model";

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
