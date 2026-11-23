import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

// ResultCard (via FavoriteButton) imports lib/favorite-actions, które
// importuje auth.ts (next-auth) — niewczytywalne w środowisku testowym
// Vitest, ten sam wzorzec co InquiryFlow.test.tsx dla lib/inquiry-actions.
vi.mock("@/lib/favorite-actions", () => ({
  toggleFavorite: vi.fn(),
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

  it("still lets a home be picked for comparison (spec 0044 AC-4, until piece 2)", async () => {
    const user = userEvent.setup();
    render(<ResultsSelection serverItems={items} locale="pl" family="dom" />);

    await user.click(screen.getByRole("checkbox", { name: "Porównaj Dom Jeden z innymi domami" }));

    expect(screen.getByText("Do porównania: 1/3")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("disables the compare CTA until at least 2 homes are selected, then navigates to /compare (spec 0044 AC-5)", async () => {
    const user = userEvent.setup();
    render(
      <ResultsSelection serverItems={items} locale="pl" countryCode="DE" family="dom" />
    );

    await user.click(screen.getByRole("checkbox", { name: "Porównaj Dom Jeden z innymi domami" }));
    expect(screen.getByRole("button", { name: "Porównaj domy" })).toBeDisabled();

    await user.click(screen.getByRole("checkbox", { name: "Porównaj Dom Dwa z innymi domami" }));
    const compareButton = screen.getByRole("button", { name: "Porównaj domy" });
    expect(compareButton).toBeEnabled();

    await user.click(compareButton);
    expect(push).toHaveBeenCalledWith("/pl/compare?products=id1%2Cid2&country=DE");
  });

  it("clears the compare selection when 'Wyczyść' is clicked (spec 0044 AC-4)", async () => {
    const user = userEvent.setup();
    render(<ResultsSelection serverItems={items} locale="pl" family="dom" />);

    await user.click(screen.getByRole("checkbox", { name: "Porównaj Dom Jeden z innymi domami" }));
    await user.click(screen.getByRole("button", { name: "Wyczyść" }));

    expect(screen.queryByText(/Do porównania:/)).not.toBeInTheDocument();
  });

  it("hides the compare control entirely for a non-dom family (spec 0044 AC-4)", () => {
    render(
      <ResultsSelection serverItems={items} locale="pl" family="spa-modulowe" />
    );
    expect(screen.queryByRole("checkbox", { name: /Porównaj/ })).not.toBeInTheDocument();
  });

  // spec 0068 AC-3, AC-2: strona kategorii renderuje własny <h1>, więc
  // ResultsHeader (z własnym <h1>) jest pomijany, a pusty stan kieruje na emptyClearHref.
  it("omits the ResultsHeader h1 when hideHeader is set, and keeps it otherwise (spec 0068)", () => {
    const { unmount } = render(<ResultsSelection serverItems={items} locale="pl" family="dom" />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    unmount();

    render(<ResultsSelection serverItems={items} locale="pl" family="dom" hideHeader />);
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    expect(screen.getAllByRole("checkbox").length).toBeGreaterThan(0);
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

  // spec 0068 AC-12: kategoria saun włącza porównanie mimo family != "dom",
  // limit 3 jak dla domów, a przycisk niesie kind=sauna.
  it("enables compare for saunas via compareKind, capped at 3, and links with kind=sauna (spec 0068 AC-12)", async () => {
    const user = userEvent.setup();
    const saunaItems: ResultItem[] = ["s1", "s2", "s3", "s4"].map((id) => ({
      project: createMockProject({
        id,
        name: `Sauna ${id}`,
        family: "spa-modulowe",
        spaSubcategory: "sauna",
        producerName: "Kora",
      }),
      countryName: "Polska",
    }));
    render(
      <ResultsSelection
        serverItems={saunaItems}
        locale="pl"
        family="spa-modulowe"
       
        compareKind="sauna"
      />,
    );

    for (const id of ["s1", "s2", "s3"]) {
      await user.click(screen.getByRole("checkbox", { name: `Porównaj Sauna ${id} z innymi saunami` }));
    }
    expect(screen.getByText("Do porównania: 3/3")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Porównaj Sauna s4 z innymi saunami" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Porównaj sauny" }));
    expect(push).toHaveBeenCalledWith("/pl/compare?products=s1%2Cs2%2Cs3&kind=sauna");
  });
});
