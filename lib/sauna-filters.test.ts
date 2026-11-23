import { describe, expect, it } from "vitest";
import {
  buildSaunaHref,
  hasActiveSaunaFilter,
  parseSaunaSearchParams,
} from "./sauna-filters";

const PRODUCER_ID = "2b6b6c2e-9e2a-4e3a-9a1a-2b7a6c5e4d3c";

describe("parseSaunaSearchParams (spec 0068)", () => {
  it("returns an empty filter for no params", () => {
    expect(hasActiveSaunaFilter(parseSaunaSearchParams({}))).toBe(false);
  });

  it("parses every valid field (AC-7, AC-8, AC-9, AC-10)", () => {
    expect(
      parseSaunaSearchParams({
        seatingMin: "4",
        producer: PRODUCER_ID,
        sort: "price-desc",
      }),
    ).toEqual({ seatingMin: 4, producer: PRODUCER_ID, sort: "price-desc" });
  });

  it("silently drops invalid values, never throws (AC-10)", () => {
    const filter = parseSaunaSearchParams({
      seatingMin: "abc",
      priceMin: "99",
      producer: "abc",
      sort: "size-asc",
    });
    expect(hasActiveSaunaFilter(filter)).toBe(false);
  });

  it("drops a seatingMin outside the threshold scale", () => {
    expect(parseSaunaSearchParams({ seatingMin: "3" }).seatingMin).toBeUndefined();
  });

  // Spec 0090 AC-22: filtra ceny już nie ma; stary link z ceną otwiera widok bez filtra.
  it("ignores old priceMin/priceMax params (spec 0090 AC-22)", () => {
    const filter = parseSaunaSearchParams({ priceMin: "5000", priceMax: "15000" });
    expect(filter).toEqual({ seatingMin: undefined, producer: undefined, sort: undefined });
    expect(hasActiveSaunaFilter(filter)).toBe(false);
  });

  it("ignores repeated params given as arrays", () => {
    expect(parseSaunaSearchParams({ seatingMin: ["4", "6"], producer: [PRODUCER_ID] })).toEqual({
      seatingMin: undefined,
      producer: undefined,
      sort: undefined,
    });
  });
});

describe("buildSaunaHref", () => {
  it("returns the bare category URL for an empty filter", () => {
    expect(buildSaunaHref("pl")).toBe("/pl/sauna");
  });

  it("serializes every set field", () => {
    expect(buildSaunaHref("de", { seatingMin: 6, producer: PRODUCER_ID, sort: "price-asc" })).toBe(
      `/de/sauna?seatingMin=6&producer=${PRODUCER_ID}&sort=price-asc`,
    );
  });

  it("round trips through parseSaunaSearchParams", () => {
    const filter = { seatingMin: 2 as const, sort: "price-asc" as const };
    const query = Object.fromEntries(new URL(`http://x${buildSaunaHref("pl", filter)}`).searchParams);
    expect(parseSaunaSearchParams(query)).toMatchObject(filter);
  });
});
