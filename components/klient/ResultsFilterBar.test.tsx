import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ResultsFilter } from "@/lib/results-filters";
import { ResultsFilterBar } from "./ResultsFilterBar";

const push = vi.fn();

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push }),
}));

afterEach(() => {
  push.mockClear();
});

const baseFilter: ResultsFilter = { family: "dom" };

// The desktop/tablet inline row (visible on the first frame, no dialog
// needed) and the "Filtruj" bottom sheet render the same fields twice —
// jsdom doesn't apply the `hidden`/`sm:flex` breakpoint classes that keep
// only one on screen at a time, so most tests here exercise the inline row
// (present whenever the dialog is closed, the default) and only the
// dedicated sheet test below opens the dialog, scoping its queries with
// `within` since both copies exist in the DOM at once once it's open.
describe("ResultsFilterBar", () => {
  it("pre-fills fields from the current URL values (AC-11)", () => {
    render(
      <ResultsFilterBar
        locale="pl"
        filter={{ ...baseFilter, countryCode: "DE", sizeMin: 50, sizeMax: 100 }}
        mobileFilters={null}
      />
    );
    expect(screen.getByText("50 m²")).toBeInTheDocument();
    expect(screen.getByText("100 m²")).toBeInTheDocument();
  });

  // Spec 0090 AC-11: kraj, cechy techniczne, sortowanie i słowo kluczowe z adresu odpadają.
  it("navigates with only family and size when Szukaj is clicked, dropping old params (spec 0090 AC-11)", async () => {
    const user = userEvent.setup();
    render(
      <ResultsFilterBar
        locale="pl"
        filter={{ family: "kontenery-modulowe", countryCode: "DE", sizeMin: 50, sizeMax: 100, heatSource: "pompa-ciepla", sort: "price-asc", q: "x" }}
        mobileFilters={null}
      />
    );

    await user.click(screen.getByRole("button", { name: /szukaj/i }));

    expect(push).toHaveBeenCalledWith("/pl/results?family=kontenery-modulowe&sizeMin=50&sizeMax=100");
  });

  it("navigates to the bare results URL when no filter is selected (AC-11)", async () => {
    const user = userEvent.setup();
    render(<ResultsFilterBar locale="pl" filter={baseFilter} mobileFilters={null} />);

    await user.click(screen.getByRole("button", { name: /szukaj/i }));

    expect(push).toHaveBeenCalledWith("/pl/results");
  });

  it("has no sort, keyword or price field (spec 0090 AC-11)", () => {
    render(<ResultsFilterBar locale="pl" filter={baseFilter} mobileFilters={null} />);
    expect(screen.queryByRole("button", { name: "Sortowanie wyników" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Słowo kluczowe")).not.toBeInTheDocument();
    expect(screen.queryByText(/Cena/)).not.toBeInTheDocument();
  });

  it("renders no size fields for a family without floor area (spec 0090 AC-11)", () => {
    render(<ResultsFilterBar locale="pl" filter={{ family: "outdoor-kitchen" }} mobileFilters={null} showSizeFields={false} />);
    expect(screen.queryByText("Metraż od")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /szukaj/i })).not.toBeInTheDocument();
  });

  it("shows a badge with the count of staged filters on the Filtruj trigger pill", () => {
    render(
      <ResultsFilterBar
        locale="pl"
        filter={{ ...baseFilter, countryCode: "DE", sizeMin: 50 }}
        mobileFilters={null}
      />
    );
    expect(screen.getByRole("button", { name: /filtruj/i })).toHaveTextContent("1");
  });

  it("navigates when Pokaż wyniki is clicked in the Filtruj bottom sheet, same fields as the inline row (AC-11)", async () => {
    const user = userEvent.setup();
    render(
      <ResultsFilterBar
        locale="pl"
        filter={{ ...baseFilter, countryCode: "DE" }}
        mobileFilters={null}
      />
    );

    await user.click(screen.getByRole("button", { name: /filtruj/i }));
    const dialog = within(screen.getByRole("dialog"));

    await user.click(dialog.getByRole("button", { name: /pokaż wyniki/i }));

    expect(push).toHaveBeenCalledWith("/pl/results");
  });
});
