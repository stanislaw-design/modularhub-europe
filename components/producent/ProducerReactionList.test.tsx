import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ProducerReactionList, type ReactionRow } from "./ProducerReactionList";

const row = (index: number): ReactionRow => ({
  key: `row-${index}`,
  tone: "action",
  title: `Wiersz ${index}`,
  href: `/pl/producer/panel/board/${index}`,
  cta: "Wyceń",
});

function renderList(count: number) {
  return render(
    <ProducerReactionList
      heading="Najważniejsze akcje"
      emptyMessage="Nic nie czeka na Twoją reakcję"
      rows={Array.from({ length: count }, (_, index) => row(index + 1))}
      showMoreLabel={`Pokaż więcej (${Math.max(0, count - 3)})`}
    />,
  );
}

// Spec 0089 AC-8.
describe("ProducerReactionList", () => {
  it("shows three rows and hides the rest under a native disclosure", async () => {
    renderList(5);
    const summary = screen.getByText("Pokaż więcej (2)").closest("summary")!;
    const details = summary.closest("details")!;

    expect(screen.getByText("Wiersz 3")).toBeVisible();
    expect(details.open).toBe(false);
    expect(details).toContainElement(screen.getByText("Wiersz 4"));
    expect(details).not.toContainElement(screen.getByText("Wiersz 1"));

    // Klawisz Enter na <summary> obsługuje przeglądarka (jsdom go nie emuluje): sprawdza go E2E.
    await userEvent.click(summary);
    expect(details.open).toBe(true);
  });

  it("has no disclosure with three rows or fewer", () => {
    renderList(3);
    expect(screen.queryByText(/Pokaż więcej/)).toBeNull();
    // Każdy wiersz jest w całości jednym linkiem.
    expect(screen.getAllByRole("link", { name: /Wiersz \d/ })).toHaveLength(3);
  });

  it("shows an accepted offer as a banner with one primary action", () => {
    render(
      <ProducerReactionList
        heading="Najważniejsze akcje"
        emptyMessage="Nic nie czeka"
        rows={[{ ...row(1), tone: "decision", title: "Klient wybrał Twoją ofertę", cta: "Zobacz szczegóły" }, row(2)]}
        showMoreLabel=""
      />,
    );
    expect(screen.getByRole("link", { name: "Zobacz szczegóły" })).toHaveAttribute("href", "/pl/producer/panel/board/1");
    expect(screen.getByRole("link", { name: /Wiersz 2/ })).toBeInTheDocument();
  });

  it("says nothing is waiting when there are no rows", () => {
    renderList(0);
    expect(screen.getByText("Nic nie czeka na Twoją reakcję")).toBeInTheDocument();
  });
});
