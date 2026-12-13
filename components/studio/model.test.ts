import { expect, it } from "vitest";
import {
  demo,
  showroom,
  level,
  replaceLevel,
  prices,
  kinds,
  type House,
  quote,
  initialPrices,
  readSnapshot,
  snapshot,
  place,
  valid,
  fits,
} from "./model";

it("shares the furnished example and permits walking on rugs", () => {
  expect(readSnapshot(snapshot(showroom))).toEqual(showroom);
  expect(fits(showroom, -1.7, -0.31)).toBe(true);
  expect(fits(showroom, -1.88, -0.97)).toBe(false);
});

it("keeps costs out of shared tours", () => {
  const house = place(demo, "sofa")!;
  expect(quote(house, initialPrices)).toEqual({
    base: 86400,
    furniture: 2810,
    total: 89210,
  });
  const draft = { ...house, rates: initialPrices };
  expect(readSnapshot(snapshot(draft))).toEqual(house);
});
it("rejects malformed or overlapping models", () => {
  expect(() => readSnapshot("%ff")).toThrow();
  expect(() => snapshot({ ...demo, width: 20 })).toThrow();
  expect(valid({ ...demo, items: [...demo.items, demo.items[0]] })).toBe(false);
});
it("allows walking through the doorway but blocks walls and furniture", () => {
  expect(fits(demo, 1, 0)).toBe(true);
  expect(fits(demo, 1, 1)).toBe(false);
  expect(fits(demo, -2, -2)).toBe(false);
  expect(fits(demo, 4.45, 0)).toBe(false);
  expect(fits({ ...demo, split: false }, 1, 1)).toBe(true);
});
it("reserves the entrance and camera start when furnishing", () => {
  for (const [x, z] of [
    [1, 0],
    [-1, 1.8],
  ])
    expect(valid({ ...demo, items: [{ kind: "table", turn: 1, x, z }] })).toBe(
      false,
    );
});
const empty: House = {
  width: 9,
  depth: 6,
  items: [],
  dark: false,
  split: false,
};
it("keeps the ground floor intact when editing the upper floor and counting furniture", () => {
  const two = replaceLevel(demo, 1, place(empty, "desk")!);
  expect(level(two, 0).items).toEqual(demo.items);
  expect(level(two, 1).items[0].kind).toBe("desk");
  expect(quote(two, initialPrices).total).toBe(172800 + 2010 + 350);
  expect(
    readSnapshot(snapshot({ ...two, roof: "shed", facade: "brick" })),
  ).toEqual({ ...two, roof: "shed", facade: "brick" });
  expect(() => snapshot({ ...demo, upper: [empty, empty, empty] })).toThrow();
});
it("reads older tours and price drafts", () => {
  const old = { width: 7, depth: 5, split: false, dark: true, items: [] };
  expect(readSnapshot(encodeURIComponent(JSON.stringify(old)))).toEqual(old);
  expect(
    prices.parse({ rate: 1, sofa: 2, bed: 3, table: 4, shelf: 5 }).desk,
  ).toBe(initialPrices.desk);
});
it("allows a diagonal doorway but blocks its jambs, windows and furniture", () => {
  const wall = { x: -2, z: -2, u: 2, v: 2, opening: "door" as const, at: 0.5 };
  const h = { ...empty, walls: [wall] };
  expect(fits(h, 0, 0)).toBe(true);
  expect(fits(h, 0.6, 0.6)).toBe(false);
  expect(fits({ ...h, walls: [{ ...wall, opening: "window" }] }, 0, 0)).toBe(
    false,
  );
  expect(valid({ ...h, items: [{ kind: "chair", x: 0, z: 0, turn: 0 }] })).toBe(
    false,
  );
  expect(valid({ ...h, walls: [{ ...wall, at: 0 }] })).toBe(false);
  expect(
    valid({ ...demo, upper: [{ ...h, walls: [{ ...wall, u: 6 }] }] }),
  ).toBe(false);
});
it("supports each furniture type with a custom finish", () => {
  for (const kind of kinds) {
    const h = place(empty, kind)!;
    h.items[0].finish = "graphite";
    expect(quote(h, initialPrices).furniture).toBe(initialPrices[kind]);
    expect(readSnapshot(snapshot(h))).toEqual(h);
  }
});
