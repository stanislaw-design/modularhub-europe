import { expect, it } from "vitest";
import { walkQuality } from "./walk-quality";

it("reduces moving resolution on sustained slow frames and preserves still detail", () => {
  const quality = walkQuality(1440, 900, 1);
  const initial = quality.moving();
  for (let i = 0; i < 5; i++) expect(quality.moving(36)).toBe(initial);
  const reduced = quality.moving(36);
  expect(reduced).toBeLessThan(initial);
  expect(quality.still).toBe(1);
  expect(quality.moving()).toBe(reduced);
  for (let i = 0; i < 59; i++) expect(quality.moving(16)).toBe(reduced);
  expect(quality.moving(16)).toBeGreaterThan(reduced);
});

it("does not mistake idle periods for sustained slow rendering", () => {
  const quality = walkQuality(1920, 1080, 1);
  const initial = quality.moving();
  for (let i = 0; i < 12; i++) {
    quality.moving(50);
    expect(quality.moving()).toBe(initial);
  }
});

it("bounds both render sizes on high-density screens and never upscales low resolutions", () => {
  const quality = walkQuality(3840, 2160, 2);
  expect(quality.still ** 2 * 3840 * 2160).toBeCloseTo(2304000);
  for (let i = 0; i < 100; i++) quality.moving(80);
  expect(quality.moving() ** 2 * 3840 * 2160).toBeCloseTo(360000);
  const small = walkQuality(500, 400, 1);
  expect(small.moving()).toBe(1);
  expect(small.still).toBe(1);
});
