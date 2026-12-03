import { render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMockProject } from "@/test/fixtures/project";
import { resolveAsyncTree } from "@/test/resolve-async-tree";

vi.mock("next/navigation", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/navigation")>();
  return {
    ...actual,
    useSearchParams: () => new URLSearchParams(),
    usePathname: () => "/pl/results",
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  };
});

const getProjectsMock = vi.fn();
vi.mock("@/lib/data/public-cache", () => ({
  getProjectsForRequestCached: (...args: unknown[]) => getProjectsMock(...args),
}));

// FamilyTabs (async server component) trafia do klienckiego ResultsFilterBar jako prop,
// czego resolveAsyncTree nie rozwija; ma własne testy w FamilyTabs.test.tsx.
vi.mock("@/components/klient/FamilyTabs", () => ({ FamilyTabs: () => <nav aria-label="Rodzina produktu" /> }));

import ResultsPage, { generateMetadata } from "./page";

beforeEach(() => {
  getProjectsMock
    .mockReset()
    .mockResolvedValue([
      createMockProject({ id: "a", name: "Dom A", slug: "dom-a", priceMin: 120000 }),
      createMockProject({ id: "b", name: "Dom B", slug: "dom-b", priceMin: 90000 }),
    ]);
  document.head.querySelectorAll('meta[name="robots"]').forEach((node) => node.remove());
});

async function renderPage(searchParams: Record<string, string> = {}, locale = "pl") {
  const element = ResultsPage({
    params: Promise.resolve({ locale }),
    searchParams: Promise.resolve(searchParams),
  });
  const { container } = render(await resolveAsyncTree(element));
  return container;
}

describe("/results inspiration wall (spec 0090 AC-10, AC-11)", () => {
  it("renders cards with name and family, without price or producer, and the view stays indexable", async () => {
    const container = await renderPage();

    expect(screen.getByRole("heading", { name: "Dom A" })).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/€|Modulor Systems|Polska/);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
  });

  it("ignores old params (price, sort, producer, country, search) without error and marks the view noindex", async () => {
    await renderPage({ priceMax: "100000", sort: "price", producer: "x", country: "DE", q: "abc", heatSource: "gazowe" });

    expect(getProjectsMock).toHaveBeenCalledTimes(1);
    const args = getProjectsMock.mock.calls[0][0];
    expect(args).toEqual({ family: "dom", sizeMin: undefined, sizeMax: undefined, locale: "pl" });
    expect(screen.getAllByRole("article")).toHaveLength(2);
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute("content", "noindex, follow");
  });

  it("filters by family and size only, and has no sort, keyword, price or technical filters", async () => {
    await renderPage({ family: "kontenery-modulowe", sizeMin: "50" });

    expect(getProjectsMock.mock.calls[0][0]).toEqual(
      expect.objectContaining({ family: "kontenery-modulowe", sizeMin: 50 }),
    );
    expect(screen.queryByRole("button", { name: "Sortowanie wyników" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Słowo kluczowe")).not.toBeInTheDocument();
    expect(screen.queryByText("Parterowy")).not.toBeInTheDocument();
    expect(screen.queryByText(/Cena/)).not.toBeInTheDocument();
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute("content", "noindex, follow");
  });
});

describe("/results generateMetadata (spec 0090 AC-10)", () => {
  it("has its own title, description, self canonical and hreflang for four locales", async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ locale: "pl" }) });

    expect(meta.title).toBe("Inspiracje: domy i obiekty modułowe | ModularHub Europe");
    expect(meta.description).toMatch(/inspiracja/);
    expect(meta.alternates?.canonical).toBe("/pl/results");
    expect(meta.alternates?.languages).toMatchObject({
      pl: "/pl/results",
      en: "/en/results",
      de: "/de/results",
      nl: "/nl/results",
      "x-default": "/pl/results",
    });
    expect(meta.robots).toBeUndefined();
  });

  it("has the ResultsPage keys in all four locales, without amounts or the word price", () => {
    for (const locale of ["pl", "en", "de", "nl"]) {
      const messages = JSON.parse(
        readFileSync(path.resolve(__dirname, `../../../../messages/${locale}.json`), "utf-8"),
      ) as Record<string, Record<string, string>>;
      expect(Object.keys(messages.ResultsPage).sort(), locale).toEqual(["metaDescription", "metaTitle"]);
      expect(Object.values(messages.ResultsPage).join(" "), locale).not.toMatch(/€|cen[aey]|price|Preis|prijs/i);
    }
  });
});
