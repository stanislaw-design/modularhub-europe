import { beforeEach, describe, expect, it, vi } from "vitest";
import sitemap from "./sitemap";
import { MODULARPROJECT_ENTRIES } from "@/lib/data/modularprojects";

const getSitemapProductsMock = vi.fn();
vi.mock("@/lib/data/projects", () => ({ getSitemapProducts: () => getSitemapProductsMock() }));
const captureErrorMock = vi.fn();
vi.mock("@/lib/observability/errors", () => ({ captureError: (...args: unknown[]) => captureErrorMock(...args) }));

const UPDATED = new Date("2026-10-01T00:00:00Z");

beforeEach(() => vi.clearAllMocks());

describe("sitemap (spec 0073 AC-13)", () => {
  it("lists published products in four languages with hreflang alternates", async () => {
    getSitemapProductsMock.mockResolvedValue([
      { id: "1", slug: "dom-a", family: "dom", spaSubcategory: null, updatedAt: UPDATED },
      { id: "2", slug: "sauna-b", family: "spa-modulowe", spaSubcategory: "sauna", updatedAt: UPDATED },
      { id: "3", slug: "tv-c", family: "outdoor-tv", spaSubcategory: null, updatedAt: UPDATED },
    ]);
    const entries = await sitemap();
    const urls = entries.map((entry) => entry.url);

    for (const locale of ["pl", "en", "nl", "de"]) {
      expect(urls).toContain(`http://localhost:3000/${locale}/project/dom-a`);
      expect(urls).toContain(`http://localhost:3000/${locale}/sauna/sauna-b`);
      expect(urls).toContain(`http://localhost:3000/${locale}/outdoor-tv/tv-c`);
    }
    const entry = entries.find((e) => e.url.endsWith("/de/project/dom-a"));
    expect(entry?.alternates?.languages?.pl).toBe("http://localhost:3000/pl/project/dom-a");
    expect(entry?.lastModified).toEqual(UPDATED);
  });

  it("lists the modular projects page and every entry with publishedAt as lastModified (spec 0076 AC-11)", async () => {
    getSitemapProductsMock.mockResolvedValue([]);
    const entries = await sitemap();

    for (const locale of ["pl", "en", "nl", "de"]) {
      const list = entries.find((e) => e.url === `http://localhost:3000/${locale}/modularprojects`);
      expect(list).toBeDefined();
      const entry = entries.find((e) => e.url === `http://localhost:3000/${locale}/modularprojects/cocoleisure`);
      expect(entry?.lastModified).toEqual(new Date("2026-10-24"));
      expect(entry?.alternates?.languages?.de).toBe("http://localhost:3000/de/modularprojects/cocoleisure");
    }
  });

  it("falls back to the static pages and reports when the database fails", async () => {
    getSitemapProductsMock.mockRejectedValue(new Error("db down"));
    const entries = await sitemap();

    // 8 stałych stron (z /outdoor-kitchen, spec 0086; bez /producers i /verified-manufacturers,
    // spec 0090 AC-15) i każdy wpis ModularProjects, każde w czterech językach.
    expect(entries.length).toBe((8 + MODULARPROJECT_ENTRIES.length) * 4);
    expect(entries.some((e) => /\/(producers|verified-manufacturers)(\/|$)/.test(e.url))).toBe(false);
    expect(entries.some((e) => e.url.includes("/project/"))).toBe(false);
    expect(captureErrorMock).toHaveBeenCalledWith(expect.any(Error), { area: "sitemap", section: "products" });
  });
});
