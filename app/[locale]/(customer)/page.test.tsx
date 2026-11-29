import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import pl from "@/messages/pl.json";
import { createMockProject } from "@/test/fixtures/project";
import { resolveAsyncTree } from "@/test/resolve-async-tree";
import KlientHomePage from "./page";

// Sekcje, które nie zależą od danych z bazy, są zastąpione znacznikami: test dotyczy
// kolejności sekcji (spec 0090 AC-2) i tego, co strona pokazuje, gdy zapytania padają
// (spec 0073 AC-8, AC-9).
vi.mock("@/components/klient/Hero", () => ({
  Hero: ({ children }: { children: React.ReactNode }) => <div data-testid="hero">{children}</div>,
}));
vi.mock("@/components/klient/FeaturedProjectShowcase", () => ({
  FeaturedProjectShowcase: () => <div data-testid="featured" />,
}));
vi.mock("@/components/klient/ProducerInvite", () => ({ ProducerInvite: () => <div data-testid="producer-invite" /> }));
vi.mock("@/components/klient/Faq", () => ({ Faq: () => <div data-testid="faq" /> }));
vi.mock("@/components/klient/FloatingRequestButton", () => ({
  FloatingRequestButton: () => <div data-testid="floating" />,
}));
vi.mock("@/components/klient/HomeStructuredData", () => ({ HomeStructuredData: () => null }));
vi.mock("@/components/klient/ClosingDoors", () => ({ ClosingDoors: () => <div data-testid="closing" /> }));
vi.mock("@/components/klient/ModularProjectsSteps", () => ({
  ModularProjectsSteps: () => <div data-testid="steps" />,
}));

const getProjectsMock = vi.fn();
const getMarketStatsMock = vi.fn();
vi.mock("@/lib/data/public-cache", () => ({
  getProjectsCached: (...args: unknown[]) => getProjectsMock(...args),
  getMarketStatsCached: (...args: unknown[]) => getMarketStatsMock(...args),
}));

const captureErrorMock = vi.fn();
vi.mock("@/lib/observability/errors", () => ({ captureError: (...args: unknown[]) => captureErrorMock(...args) }));

async function renderHome() {
  const element = await KlientHomePage({ params: Promise.resolve({ locale: "pl" }) });
  render(await resolveAsyncTree(element));
}

const house = (id: string, name: string) => createMockProject({ id, name, coverImageUrl: `https://example.com/${id}.jpg` });

beforeEach(() => {
  vi.clearAllMocks();
  getProjectsMock.mockImplementation(async (filters: { family?: string }) =>
    filters.family === "wiecej-niz-dom" ? [] : [house("a", "Dom A"), house("b", "Dom B")],
  );
  getMarketStatsMock.mockResolvedValue({ verifiedProducers: 14, publishedModels: 180 });
});

describe("strona główna inwestora (spec 0090)", () => {
  it("puts the two doors in the hero, linking to the request and the plan screen (AC-1, spec 0092 AC-1)", async () => {
    await renderHome();

    const hero = screen.getByTestId("hero");
    expect(within(hero).getByRole("link", { name: new RegExp(pl.EntryDoors.project.title) })).toHaveAttribute(
      "href",
      "/pl/project-request",
    );
    expect(within(hero).getByRole("link", { name: new RegExp(pl.EntryDoors.idea.title) })).toHaveAttribute(
      "href",
      "/pl/project-request?door=idea",
    );
    expect(within(hero).queryByRole("button")).not.toBeInTheDocument();
    // AC-20: drzwi niosą dane zdarzenia entry_door_selected.
    const doors = within(hero).getAllByRole("link");
    expect(doors.map((link) => [link.dataset.entryDoor, link.dataset.entryLocation])).toEqual([
      ["project", "hero"],
      ["idea", "hero"],
    ]);
  });

  it("renders the sections in the order the spec sets (AC-2)", async () => {
    await renderHome();

    const order = ["hero", "featured", "inspiration", "steps", "stats", "producer-invite", "closing", "faq"];
    const nodes = [
      screen.getByTestId("hero"),
      screen.getByTestId("featured"),
      screen.getByRole("heading", { name: pl.InspirationTeaser.heading }),
      screen.getByTestId("steps"),
      screen.getByRole("heading", { name: pl.MarketStats.heading }),
      screen.getByTestId("producer-invite"),
      screen.getByTestId("closing"),
      screen.getByTestId("faq"),
    ];
    for (let i = 1; i < nodes.length; i++) {
      const follows = nodes[i - 1].compareDocumentPosition(nodes[i]) & Node.DOCUMENT_POSITION_FOLLOWING;
      expect(follows, `${order[i]} after ${order[i - 1]}`).toBeTruthy();
    }
    expect(screen.getByTestId("floating")).toBeInTheDocument();
  });

  it("shows the producer numbers without names, and six market countries (AC-2)", async () => {
    await renderHome();

    expect(screen.getByText("14")).toBeInTheDocument();
    expect(screen.getByText("180")).toBeInTheDocument();
    expect(screen.getByText("6")).toBeInTheDocument();
  });

  it("shows no price in the inspiration teaser (AC-22)", async () => {
    await renderHome();

    expect(document.body.textContent).not.toMatch(/€|EUR/);
  });
});

describe("strona główna: odporność na błędy danych (spec 0073)", () => {
  it("renders the rest of the page when the projects query fails and reports it (AC-8)", async () => {
    getProjectsMock.mockRejectedValue(new Error("db down"));
    await renderHome();

    expect(screen.getByTestId("hero")).toBeInTheDocument();
    expect(screen.getByTestId("faq")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: pl.InspirationTeaser.heading })).not.toBeInTheDocument();
    expect(captureErrorMock).toHaveBeenCalledWith(expect.any(Error), { area: "home", section: "projects" });
  });

  it("hides only the numbers when the stats query fails (spec 0090 AC-2)", async () => {
    getMarketStatsMock.mockRejectedValue(new Error("db down"));
    await renderHome();

    expect(screen.queryByRole("heading", { name: pl.MarketStats.heading })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: pl.InspirationTeaser.heading })).toBeInTheDocument();
    expect(captureErrorMock).toHaveBeenCalledWith(expect.any(Error), { area: "home", section: "market-stats" });
  });

  it("leaves no empty heading when there are no projects (AC-9)", async () => {
    getProjectsMock.mockResolvedValue([]);
    await renderHome();

    expect(screen.queryByRole("heading", { name: pl.InspirationTeaser.heading })).not.toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 }).every((h) => h.textContent?.trim())).toBe(true);
  });
});
