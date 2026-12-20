import { z } from "zod";

export const kinds = [
  "sofa",
  "bed",
  "table",
  "shelf",
  "chair",
  "kitchen",
  "desk",
  "plant",
  "lamp",
  "wardrobe",
  "coffee",
  "rug",
] as const;
export type Kind = (typeof kinds)[number];
export const sizes = {
  coffee: [1.18, 0.68],
  rug: [2.8, 2],
  chair: [0.6, 0.6],
  kitchen: [2.4, 0.65],
  desk: [1.2, 0.65],
  plant: [0.7, 0.7],
  lamp: [0.48, 0.48],
  wardrobe: [1.6, 0.62],
  sofa: [2, 0.9],
  bed: [1.6, 2.1],
  table: [1.4, 0.8],
  shelf: [1.2, 0.45],
};
const item = z.object({
  kind: z.enum(kinds),
  finish: z.enum(["natural", "graphite", "sage", "clay"]).optional(),
  x: z.number().min(-7).max(7),
  z: z.number().min(-5).max(5),
  turn: z.int().min(0).max(3),
});
export type Item = z.infer<typeof item>;
const coord = z.number().min(-7).max(7);
const opening = z.enum(["door", "window", "solid"]);
export const minOpeningMm = 200;
const detail = z.object({
  opening,
  at: z.number().min(0).max(1),
  widthMm: z.int().min(minOpeningMm).optional(),
});
const wall = detail.extend({ x: coord, z: coord, u: coord, v: coord });
export type Wall = z.infer<typeof wall>;
export type Point = { x: number; z: number };
export const lampTypes = ["spot", "flush", "pendant"] as const;
export const lampTones = ["warm", "neutral", "cool"] as const;
export const lightColors = {
  warm: 0xffd29a,
  neutral: 0xfff5e5,
  cool: 0xcbe4ff,
};
export const maxLights = 12;
const ceilingLamp = z.object({
  x: coord,
  z: coord,
  kind: z.enum(lampTypes),
  tone: z.enum(lampTones),
  power: z.int().min(0).max(100),
});
export type CeilingLamp = z.infer<typeof ceilingLamp>;
const floor = z.object({
  lights: z.array(ceilingLamp).max(maxLights).optional(),
  split: z.boolean(),
  dark: z.boolean(),
  items: z.array(item).max(24),
  walls: z.array(wall).max(32).optional(),
  sides: z.array(detail).length(4).optional(),
  flooring: z.enum(["oak", "walnut", "stone", "concrete"]).optional(),
});
export type Floor = z.infer<typeof floor>;
const layout = floor.extend({
  width: z.int().min(7).max(14),
  depth: z.int().min(5).max(10),
  upper: z.array(floor).max(2).optional(),
  roof: z.enum(["flat", "gable", "shed"]).optional(),
  facade: z.enum(["cedar", "white", "charcoal", "brick"]).optional(),
});
export type House = z.infer<typeof layout>;
export const demo: House = {
  width: 9,
  depth: 6,
  split: true,
  dark: false,
  sides: [
    { opening: "window", at: 0.5 },
    { opening: "window", at: 0.5 },
    { opening: "door", at: 0.62 },
    { opening: "window", at: 0.5 },
  ],
  items: [
    { kind: "sofa", x: -2, z: -2.2, turn: 0 },
    { kind: "table", x: -2, z: -0.75, turn: 0 },
    { kind: "bed", x: 2.55, z: -1.25, turn: 0 },
    { kind: "shelf", x: 2.5, z: 2.05, turn: 2 },
  ],
};
export const showroom: House = {
  ...demo,
  sides: [
    { opening: "window", at: 0.48, widthMm: 2090 },
    ...demo.sides!.slice(1),
  ],
  items: [
    { kind: "rug", x: -1.9, z: -1.12, turn: 0 },
    demo.items[0],
    { kind: "coffee", x: -1.88, z: -0.97, turn: 0 },
    demo.items[2],
    demo.items[3],
    { kind: "plant", x: -3.67, z: -2.34, turn: 0 },
    { kind: "lamp", x: -0.53, z: -2.35, turn: 0 },
    { kind: "chair", x: -3.57, z: -0.88, turn: 3 },
    { kind: "plant", x: 3.98, z: -2.41, turn: 0 },
    { kind: "desk", x: -3.17, z: 2.47, turn: 2 },
  ],
};
export function levels(h: House): Floor[] {
  return [h, ...(h.upper ?? [])];
}
export function level(h: House, n: number): House {
  const current = levels(h)[n];
  return {
    ...floor.parse(current),
    width: h.width,
    depth: h.depth,
    roof: h.roof,
    facade: h.facade,
  };
}
export function replaceLevel(h: House, n: number, next: House): House {
  const upper = [...(h.upper ?? [])];
  if (n) upper[n - 1] = floor.parse(next);
  return {
    ...(n ? h : next),
    width: next.width,
    depth: next.depth,
    roof: next.roof,
    facade: next.facade,
    upper,
  };
}
export function edges(h: House): Wall[] {
  const a = h.width / 2,
    b = h.depth / 2;
  return [
    [-a, -b, a, -b],
    [-a, b, -a, -b],
    [a, b, -a, b],
    [a, -b, a, b],
  ].map(([x, z, u, v], i) => ({
    x,
    z,
    u,
    v,
    ...(h.sides?.[i] ?? { opening: "window" as const, at: 0.5 }),
  }));
}
export function lengthOf(w: Wall) {
  return Math.hypot(w.u - w.x, w.v - w.z);
}
export function gap(w: Wall, outer = false) {
  if (w.opening === "solid") return 0;
  if (w.widthMm !== undefined) return w.widthMm / 1000;
  return w.opening === "door"
    ? 1.1
    : outer
      ? Math.min(lengthOf(w) * 0.54, 3.8)
      : 1.2;
}
export function point(w: Wall, t: number) {
  return { x: w.x + (w.u - w.x) * t, z: w.z + (w.v - w.z) * t };
}
// Project the axis-aligned footprint onto the wall and its normal.
function hits(wall: Wall, p: Point, a: number, b: number, furniture: boolean) {
  const l = lengthOf(wall),
    c = (wall.u - wall.x) / l,
    s = (wall.v - wall.z) / l;
  const dx = p.x - wall.x,
    dz = p.z - wall.z,
    along = dx * c + dz * s,
    across = dz * c - dx * s;
  const pad = Math.abs(c) * a + Math.abs(s) * b;
  if (xOutside(wall.x, wall.u, p.x, a) || xOutside(wall.z, wall.v, p.z, b))
    return false;
  if (along < -pad || along > l + pad) return false;
  const door =
    wall.opening === "door" &&
    Math.abs(along - l * wall.at) + (furniture ? -pad : pad) < gap(wall) / 2;
  if (door && !furniture) return false;
  return (
    Math.abs(across) < (door ? 0.5 : 0.07) + Math.abs(s) * a + Math.abs(c) * b
  );
}
function xOutside(start: number, end: number, center: number, radius: number) {
  return (
    center + radius + 0.07 < Math.min(start, end) ||
    center - radius - 0.07 > Math.max(start, end)
  );
}
const price = z.int().min(0).max(100000);
export const prices = z.object({
  coffee: price.default(270),
  rug: price.default(180),
  chair: price.default(135),
  kitchen: price.default(3100),
  desk: price.default(350),
  plant: price.default(65),
  lamp: price.default(190),
  wardrobe: price.default(740),
  rate: z.int().min(0).max(100000),
  sofa: z.int().min(0).max(100000),
  bed: z.int().min(0).max(100000),
  table: z.int().min(0).max(100000),
  shelf: z.int().min(0).max(100000),
});
export type Prices = z.infer<typeof prices>;
export const initialPrices: Prices = {
  coffee: 270,
  rug: 180,
  chair: 135,
  kitchen: 3100,
  desk: 350,
  plant: 65,
  lamp: 190,
  wardrobe: 740,
  rate: 1600,
  sofa: 800,
  bed: 650,
  table: 320,
  shelf: 240,
};
export function quote(h: House, p: Prices) {
  const base = h.width * h.depth * levels(h).length * p.rate;
  const furniture = levels(h)
    .flatMap((f) => f.items)
    .reduce((sum, i) => sum + p[i.kind], 0);
  return { base, furniture, total: base + furniture };
}
function half(i: Item) {
  const [w, d] = sizes[i.kind];
  return i.turn % 2 ? [d / 2, w / 2] : [w / 2, d / 2];
}
export function fits(
  h: House,
  x: number,
  z: number,
  w = 0.18,
  d = 0.18,
  ignore = -1,
) {
  return (
    Math.abs(x) + w <= h.width / 2 &&
    Math.abs(z) + d <= h.depth / 2 &&
    !(h.split && Math.abs(x - 1) < w + 0.07 && Math.abs(z) + d > 0.65) &&
    !(h.walls ?? []).some((wall) => hits(wall, { x, z }, w, d, ignore >= 0)) &&
    !(
      ignore >= 0 &&
      h.sides &&
      edges(h).some(
        (edge) => edge.opening === "door" && hits(edge, { x, z }, w, d, true),
      )
    ) &&
    !h.items.some((i, index) => {
      if ((i.kind === "rug") !== (h.items[ignore]?.kind === "rug"))
        return false;
      const [a, b] = half(i);
      return (
        index !== ignore &&
        Math.abs(x - i.x) < a + w + 0.02 &&
        Math.abs(z - i.z) < b + d + 0.02
      );
    })
  );
}
function clearsCeiling(h: House, lamp: CeilingLamp) {
  const radius = lamp.kind === "spot" ? 0.075 : 0.19;
  if (
    Math.abs(lamp.x) + radius > h.width / 2 ||
    Math.abs(lamp.z) + radius > h.depth / 2
  )
    return false;
  if (h.split && Math.abs(lamp.x - 1) < radius + 0.07) return false;
  return !(h.walls ?? []).some((w) => {
    const t =
      ((lamp.x - w.x) * (w.u - w.x) + (lamp.z - w.z) * (w.v - w.z)) /
      lengthOf(w) ** 2;
    const p = point(w, Math.max(0, Math.min(1, t)));
    return Math.hypot(p.x - lamp.x, p.z - lamp.z) < radius + 0.07;
  });
}

// Missing lights means the original track layout. An empty array is an
// intentionally unlit ceiling and must survive sharing and floor switches.
export function ceilingLayout(h: House): CeilingLamp[] {
  if (h.lights) return h.lights;
  return [-1, 1]
    .flatMap((side) =>
      [-1, 0, 1].map((row): CeilingLamp => ({
        x: side * h.width * 0.29,
        z: row * h.depth * 0.3,
        kind: "spot",
        tone: "warm",
        power: 60,
      })),
    )
    .filter((lamp) => clearsCeiling(h, lamp));
}
export function validLighting(h: House) {
  const lights = h.lights ?? [];
  return (
    lights.length <= maxLights &&
    lights.every(
      (lamp, i) =>
        clearsCeiling(h, lamp) &&
        lights.every(
          (other, j) =>
            j >= i || Math.hypot(lamp.x - other.x, lamp.z - other.z) >= 0.4,
        ),
    )
  );
}
function validFloor(h: House) {
  if (!validLighting(h)) return false;
  const inside = (x: number, z: number) =>
    Math.abs(x) <= h.width / 2 && Math.abs(z) <= h.depth / 2;
  if (
    (h.walls ?? []).some(
      (w) => !inside(w.x, w.z) || !inside(w.u, w.v) || lengthOf(w) < 0.25,
    )
  )
    return false;
  if (
    [...edges(h), ...(h.walls ?? [])].some(
      (w, i) =>
        w.opening !== "solid" &&
        Math.min(w.at, 1 - w.at) * lengthOf(w) <
          gap(w, i < 4) / 2 + 0.05 - 1e-6,
    )
  )
    return false;
  return (
    fits(h, -1, 1.8) &&
    h.items.every((i, index) => {
      const [w, d] = half(i);
      return (
        fits(h, i.x, i.z, w, d, index) &&
        !(h.split && Math.abs(i.x - 1) < w + 0.65 && Math.abs(i.z) < d + 0.65)
      );
    })
  );
}
export function valid(h: House) {
  return levels(h).every((f) =>
    validFloor({ ...f, width: h.width, depth: h.depth }),
  );
}
export const schema = layout.refine(valid);
export function place(h: House, kind: Kind) {
  if (h.items.length >= 24) return;
  for (let z = -h.depth / 2 + 0.25; z < h.depth / 2; z += 0.25)
    for (let x = -h.width / 2 + 0.25; x < h.width / 2; x += 0.25) {
      const next = { ...h, items: [...h.items, { kind, x, z, turn: 0 }] };
      if (valid(next)) return next;
    }
}
export function snapshot(h: House) {
  return encodeURIComponent(JSON.stringify(schema.parse(h)));
}
export function readSnapshot(hash: string) {
  if (!hash) return showroom;
  if (hash.length > 65536) throw Error();
  return schema.parse(JSON.parse(decodeURIComponent(hash)));
}
