import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/ui";
import { ProducerPanelSidebar, type ProducerPanelSidebarProps } from "./ProducerPanelSidebar";

let mockPathname = "/pl/producer/panel";
const replaceMock = vi.hoisted(() => vi.fn());
const setLocaleMock = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams("tab=1"),
}));

vi.mock("@/lib/i18n/navigation", () => ({
  usePathname: () => "/producer/panel",
  useRouter: () => ({ replace: replaceMock }),
}));

vi.mock("@/lib/auth-session-actions", () => ({ signOutAction: async () => {} }));
vi.mock("@/lib/producer-communication-locale-actions", () => ({ setProducerCommunicationLocale: setLocaleMock }));
vi.mock("@/lib/panel-seen-actions", () => ({ trackSupportPhoneClicked: vi.fn() }));

const account = { companyName: "Domy Testowe Sp. z o.o.", email: "ola@example.test" };

function renderSidebar(props: Partial<ProducerPanelSidebarProps> = {}) {
  return render(
    <ThemeProvider initialTheme="light" scopeClassName="theme-producer">
      <ProducerPanelSidebar locale="pl" account={account} volumeStatus="approved" {...props} />
    </ThemeProvider>,
  );
}

// Pasek desktopowy (szuflada mobilna renderuje się dopiero po otwarciu).
function aside() {
  return within(document.querySelector("aside") as HTMLElement);
}

beforeEach(() => {
  mockPathname = "/pl/producer/panel";
  replaceMock.mockReset();
  setLocaleMock.mockReset();
});

describe("ProducerPanelSidebar navigation (spec 0088 AC-6, AC-7, AC-11)", () => {
  it("lists the six items in order, without group headings or settings", () => {
    renderSidebar();
    const nav = aside().getByRole("navigation", { name: "Panel producenta" });

    expect(within(nav).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Pulpit",
      "ModularProjects",
      "Zapytania",
      "Produkty",
      "Kreator domu 3D",
      "Moce produkcyjne",
    ]);
    for (const heading of ["Zlecenia", "Oferta", "Firma"]) expect(within(nav).queryByText(heading)).toBeNull();
  });

  it("has no collapse button and a fixed width", () => {
    const { container } = renderSidebar();

    expect(screen.queryByRole("button", { name: /Zwiń|Rozwiń/ })).toBeNull();
    expect(container.querySelector("aside")).toHaveClass("md:w-[17rem]", "md:sticky", "md:h-screen");
  });

  it.each([
    ["/pl/producer/panel", "Pulpit"],
    ["/pl/producer/panel/inquiries/abc", "Zapytania"],
    ["/pl/producer/panel/product-inquiries/abc", "Zapytania"],
    ["/pl/producer/panel/board/abc", "ModularProjects"],
    ["/pl/producer/panel/board-quotes", "ModularProjects"],
  ])("highlights the right entry on %s", (path, label) => {
    mockPathname = path;
    renderSidebar();

    expect(aside().getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
  });

  it("points the logo at the dashboard (AC-20)", () => {
    renderSidebar();

    expect(aside().getByRole("link", { name: "ModularHub Europe" })).toHaveAttribute("href", "/pl/producer/panel");
  });
});

describe("ProducerPanelSidebar counters and dots (spec 0088 AC-8, AC-13, AC-14, AC-17)", () => {
  it("shows numbers with a full aria-label and hides them at zero", () => {
    renderSidebar({ counts: { inquiries: 3, board: 2 } });

    expect(aside().getByRole("img", { name: "Zapytania wymagające Twojej reakcji: 3" })).toHaveTextContent("3");
    expect(aside().getByRole("img", { name: "Nowe zapytania ModularProjects, jeszcze nieotwarte: 2" })).toHaveTextContent("2");
  });

  it("renders no counters at zero", () => {
    renderSidebar({ counts: { inquiries: 0, board: 0 } });

    expect(aside().queryAllByRole("img", { name: /Zapytania/ })).toHaveLength(0);
  });

  it.each([
    ["not_submitted", "Uzupełnij moce produkcyjne"],
    ["rejected", "Moce produkcyjne odrzucone, popraw je"],
  ] as const)("shows the capacity dot for %s", (status, label) => {
    renderSidebar({ volumeStatus: status });

    expect(aside().getByRole("img", { name: label })).toBeInTheDocument();
  });

  it.each(["pending", "approved"] as const)("shows no capacity dot for %s", (status) => {
    renderSidebar({ volumeStatus: status });

    expect(aside().queryByRole("img", { name: /moce produkcyjne/i })).toBeNull();
  });
});

describe("ProducerPanelSidebar bottom row (spec 0088 AC-1, AC-18, AC-19)", () => {
  it("shows the account button and the help button, no loose footer items", () => {
    renderSidebar();

    expect(aside().getByRole("button", { name: `Menu konta: ${account.companyName}` })).toHaveTextContent(account.companyName);
    expect(aside().getByRole("button", { name: "Pomoc" })).toBeInTheDocument();
    for (const name of ["Wyloguj", "Przełącz na ciemny motyw", "Zmień język"]) expect(aside().queryByRole("button", { name })).toBeNull();
    expect(aside().queryByRole("link", { name: /Strona Główna/i })).toBeNull();
  });

  it("falls back to the e-mail without a producer profile", () => {
    renderSidebar({ account: { companyName: null, email: "ola@example.test" } });

    expect(aside().getByRole("button", { name: "Menu konta: ola@example.test" })).toBeInTheDocument();
  });

  it("saves the mail language before switching the panel language", async () => {
    const user = userEvent.setup();
    setLocaleMock.mockResolvedValue({ ok: true });
    renderSidebar();

    await user.click(aside().getByRole("button", { name: /Menu konta/ }));
    expect(screen.getByRole("link", { name: "Ustawienia firmy" })).toHaveAttribute("href", "/pl/producer/panel/settings");
    await user.click(screen.getByRole("button", { name: /Język/ }));
    expect(screen.getByText("Maile do firmy też będą w tym języku")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Deutsch" }));

    expect(setLocaleMock).toHaveBeenCalledWith("de");
    expect(replaceMock).toHaveBeenCalledWith("/producer/panel?tab=1", { locale: "de", scroll: false });
  });

  it("keeps the language and shows an error when saving fails", async () => {
    const user = userEvent.setup();
    setLocaleMock.mockResolvedValue({ ok: false, error: "x" });
    renderSidebar();

    await user.click(aside().getByRole("button", { name: /Menu konta/ }));
    await user.click(screen.getByRole("button", { name: /Język/ }));
    await user.click(screen.getByRole("button", { name: "English" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Nie udało się zmienić języka");
    expect(replaceMock).not.toHaveBeenCalled();
  });
});
