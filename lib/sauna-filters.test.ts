import { describe, expect, it } from "vitest";
import {
  buildSaunaHref,
  hasActiveSaunaFilter,
  parseSaunaSearchParams,
} from "./sauna-filters";

const PRODUCER_ID = "2b6b6c2e-9e2a-4e3a-9a1a-2b7a6c5e4d3c";

describe("parseSaunaSearchParams (spec 0068, spec 0090 AC-12)", () => {
  it("returns an empty filter for no params", () => {
    expect(hasActiveSaunaFilter(parseSaunaSearchParams({}))).toBe(false);
  });

  it("parses the seating filter (AC-7)", () => {
    expect(parseSaunaSearchParams({ seatingMin: "4" })).toEqual({ seatingMin: 4 });
  });

  it("silently drops invalid values, never throws (AC-10)", () => {
    expect(hasActiveSaunaFilter(parseSaunaSearchParams({ seatingMin: "abc" }))).toBe(false);
  });

  it("drops a seatingMin outside the threshold scale", () => {
    expect(parseSaunaSearchParams({ seatingMin: "3" }).seatingMin).toBeUndefined();
  });

  // Spec 0090 AC-12, AC-22: bez filtra ceny, producenta i sortowania; stary link otwiera widok bez filtra.
  it("ignores old price, producer and sort params (spec 0090 AC-12)", () => {
    const filter = parseSaunaSearchParams({
      priceMin: "5000",
      priceMax: "15000",
      producer: PRODUCER_ID,
      sort: "price-desc",
    });
    expect(filter).toEqual({ seatingMin: undefined });
    expect(hasActiveSaunaFilter(filter)).toBe(false);
  });

  it("ignores repeated params given as arrays", () => {
    expect(parseSaunaSearchParams({ seatingMin: ["4", "6"] })).toEqual({ seatingMin: undefined });
  });
});

describe("buildSaunaHref", () => {
  it("returns the bare category URL for an empty filter", () => {
    expect(buildSaunaHref("pl")).toBe("/pl/sauna");
  });

  it("serializes the seating filter", () => {
    expect(buildSaunaHref("de", { seatingMin: 6 })).toBe("/de/sauna?seatingMin=6");
  });

  it("round trips through parseSaunaSearchParams", () => {
    const filter = { seatingMin: 2 as const };
    const query = Object.fromEntries(new URL(`http://x${buildSaunaHref("pl", filter)}`).searchParams);
    expect(parseSaunaSearchParams(query)).toEqual(filter);
  });
});
