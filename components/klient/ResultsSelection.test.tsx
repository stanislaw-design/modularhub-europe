import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Project } from "@/lib/data/types";
import { createMockProject } from "@/test/fixtures/project";
import { type ResultItem, ResultsSelection } from "./ResultsSelection";

const push = vi.fn();

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push }),
  usePathname: () => "/pl/results",
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  push.mockClear();
});

function makeProject(id: string, name: string): Project {
  return createMockProject({ id, producerId: "prod-1", producerName: "Producent", name, floorAreaM2: 80, priceMin: 100000 });
}

const items: ResultItem[] = [
  { project: makeProject("id1", "Dom Jeden") },
  { project: makeProject("id2", "Dom Dwa") },
  { project: makeProject("id3", "Dom Trzy") },
  { project: makeProject("id4", "Dom Cztery") },
].map((item) => ({ ...item, countryName: "Polska" }));

describe("ResultsSelection", () => {
  it("has no inquiry selection and no shortlist bar leading to /inquiry (spec 0090 AC-14)", () => {
    render(<ResultsSelection serverItems={items} locale="pl" family="dom" countryCode="DE" sizeMin={50} sizeMax={100} />);

    expect(screen.queryByRole("checkbox", { name: /do zapytania/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Zaznaczono:/)).not.toBeInTheDocument();
    expect(document.querySelector('a[href*="/inquiry"]')).toBeNull();
  });

  it("has no compare checkbox, compare bar or link to /compare for homes (spec 0090 AC-22)", () => {
    render(<ResultsSelection serverItems={items} locale="pl" family="dom" countryCode="DE" />);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByText(/Do porównania/)).not.toBeInTheDocument();
    expect(document.querySelector('a[href*="/compare"]')).toBeNull();
  });

  // spec 0068 AC-3, AC-2: strona kategorii renderuje własny <h1>, więc
  // ResultsHeader (z własnym <h1>) jest pomijany, a pusty stan kieruje na emptyClearHref.
  it("omits the ResultsHeader h1 when hideHeader is set, and keeps it otherwise (spec 0068)", () => {
    const { unmount } = render(<ResultsSelection serverItems={items} locale="pl" family="dom" />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    unmount();

    render(<ResultsSelection serverItems={items} locale="pl" family="dom" hideHeader />);
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });

  it("points the empty state's clear-filters link at emptyClearHref (spec 0068 AC-2)", () => {
    render(
      <ResultsSelection
        serverItems={[]}
        locale="pl"
        family="spa-modulowe"
       
        hideHeader
        emptyClearHref="/pl/sauna"
      />,
    );
    expect(screen.getByRole("link", { name: /wyczyść filtry/i })).toHaveAttribute("href", "/pl/sauna");
  });

  // Spec 0090 AC-22: porównanie zniknęło, także na stronie saun.
  it("renders no compare checkbox or compare bar for saunas (spec 0090 AC-22)", () => {
    const saunaItems: ResultItem[] = ["s1", "s2"].map((id) => ({
      project: createMockProject({ id, name: `Sauna ${id}`, family: "spa-modulowe", spaSubcategory: "sauna" }),
      countryName: "Polska",
    }));
    render(<ResultsSelection serverItems={saunaItems} locale="pl" family="spa-modulowe" />);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByText(/Do porównania/)).not.toBeInTheDocument();
  });
});
