import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { daysUntil, isPast } from "./age-in-days";

const NOW = new Date("2026-11-23T12:00:00Z");
const HOUR = 3_600_000;

// Spec 0089 AC-3, AC-7: granice „dziś”, 1 dzień, 3 dni.
describe("daysUntil", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns 0 for a deadline within 24 hours or already past", () => {
    expect(daysUntil(new Date(NOW.getTime() + 23 * HOUR))).toBe(0);
    expect(daysUntil(new Date(NOW.getTime() - HOUR))).toBe(0);
  });

  it("counts full days", () => {
    expect(daysUntil(new Date(NOW.getTime() + 24 * HOUR))).toBe(1);
    expect(daysUntil(new Date(NOW.getTime() + 47 * HOUR))).toBe(1);
    expect(daysUntil(new Date(NOW.getTime() + 72 * HOUR))).toBe(3);
  });
});

describe("isPast", () => {
  it("tells a passed deadline from one later today", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-23T12:00:00Z"));
    expect(isPast(new Date("2026-11-02T12:00:00Z"))).toBe(true);
    expect(isPast(new Date("2026-11-23T18:00:00Z"))).toBe(false);
    vi.useRealTimers();
  });
});
