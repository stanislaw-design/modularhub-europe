import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { resolveAsyncTree } from "@/test/resolve-async-tree";
import type { ClientProjectRequestWithQuotes } from "@/lib/db/queries";
import { InvestmentGroupCard } from "./InvestmentGroupCard";

const group = {
  id: "11111111-1111-4111-8111-111111111111",
  countryCode: "NL",
  locationDetail: "Zeeland",
  createdAt: new Date("2026-11-20T10:00:00Z"),
};

function position(overrides: Partial<ClientProjectRequestWithQuotes>): ClientProjectRequestWithQuotes {
  return {
    source: "project_request",
    id: crypto.randomUUID(),
    countryCode: "NL",
    projectType: "holiday-park",
    families: ["dom"],
    unitCount: 10,
    status: "open",
    createdAt: group.createdAt,
    deadlineAt: new Date("2026-12-04T10:00:00Z"),
    closedAt: null,
    closedReason: null,
    selectedQuoteId: null,
    summaryPublishedAt: null,
    reviewNote: null,
    neverApproved: false,
    quotes: [],
    group,
    positionIndex: 1,
    inspirationName: "Dom Aldea",
    inspirationImageUrl: "https://example.test/aldea.webp",
    ...overrides,
  };
}

async function renderCard(positions: ClientProjectRequestWithQuotes[]) {
  const element = await InvestmentGroupCard({
    group,
    locale: "pl",
    positions: positions.map((item) => ({ item, details: <p>Szczegóły {item.id}</p> })),
    actions: <button type="button">Anuluj całą inwestycję</button>,
  });
  render(await resolveAsyncTree(element));
}

// Spec 0092 AC-24.
describe("InvestmentGroupCard", () => {
  it("shows one investment card with country, place, count and one row per position", async () => {
    await renderCard([
      position({ positionIndex: 1 }),
      position({ positionIndex: 2, inspirationName: null, inspirationImageUrl: null, families: ["spa-modulowe"], unitCount: 3, status: "published" }),
    ]);

    expect(screen.getByRole("heading", { level: 2, name: /Inwestycja: Holandia/ })).toBeInTheDocument();
    expect(screen.getByText(/Zeeland · 2 pozycje · złożona/)).toBeInTheDocument();

    const rows = within(screen.getByRole("list", { name: "Pozycje inwestycji" })).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("1. Dom Aldea");
    expect(rows[0]).toHaveTextContent("10 sztuk");
    expect(rows[1]).toHaveTextContent("2. Własny projekt (spa modułowe)");
    expect(rows[1]).toHaveTextContent("3 sztuki");
    expect(rows[1]).toHaveTextContent("Podsumowanie gotowe");
    // Bez zdjęcia: grafika zastępcza zamiast pękniętego obrazka (AC-15).
    expect(within(rows[1]).getByTestId("inspiration-fallback")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Anuluj całą inwestycję" })).toBeInTheDocument();
  });

  it("keeps today's request view inside each row", async () => {
    const item = position({});
    await renderCard([item]);
    expect(screen.getByText(`Szczegóły ${item.id}`)).toBeInTheDocument();
  });
});
