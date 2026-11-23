import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/ui";
import { ClientPanelSidebar, type ClientPanelSidebarProps } from "./ClientPanelSidebar";

let mockPathname = "/pl/panel/quotes";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/i18n/navigation", () => ({
  usePathname: () => "/panel/quotes",
  useRouter: () => ({ replace: vi.fn() }),
}));

vi.mock("@/lib/auth-session-actions", () => ({ signOutAction: async () => {} }));
vi.mock("@/lib/panel-seen-actions", () => ({ trackSupportPhoneClicked: vi.fn() }));

const account: ClientPanelSidebarProps["account"] = {
  companyName: "Inwestycje Testowe",
  personName: "Iwo Inwestor",
  email: "iwo@example.test",
  b2bStatus: "approved",
};

function renderSidebar(props: Partial<ClientPanelSidebarProps> = {}) {
  return render(
    <ThemeProvider initialTheme="light" scopeClassName="theme-klient">
      <ClientPanelSidebar locale="pl" account={account} {...props} />
    </ThemeProvider>,
  );
}

function aside() {
  return within(document.querySelector("aside") as HTMLElement);
}

beforeEach(() => {
  mockPathname = "/pl/panel/quotes";
});

describe("ClientPanelSidebar navigation (spec 0088 AC-6, AC-22, AC-23)", () => {
  it("lists ModularProjects, Zapytania and the catalogue link, without Ulubione (spec 0090 AC-19), profile or verification", () => {
    renderSidebar();
    const nav = aside().getByRole("navigation", { name: "Panel klienta" });

    expect(within(nav).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "ModularProjects",
      "Zapytania",
      "Przeglądaj katalog",
    ]);
    expect(within(nav).getByRole("link", { name: "Przeglądaj katalog" })).toHaveAttribute("href", "/pl/results");
    expect(within(nav).getByRole("link", { name: "Przeglądaj katalog" })).not.toHaveAttribute("target");
  });

  it("points the logo at /panel/quotes and has no collapse button", () => {
    renderSidebar();

    expect(aside().getByRole("link", { name: "ModularHub Europe" })).toHaveAttribute("href", "/pl/panel/quotes");
    expect(screen.queryByRole("button", { name: /Zwiń|Rozwiń/ })).toBeNull();
  });

  it("marks the current entry", () => {
    mockPathname = "/pl/panel/inquiries/abc";
    renderSidebar();

    expect(aside().getByRole("link", { name: "Zapytania" })).toHaveAttribute("aria-current", "page");
  });
});

describe("ClientPanelSidebar counters (spec 0088 AC-24)", () => {
  it("shows both counters as numbers", () => {
    renderSidebar({ counts: { quotes: 1, inquiries: 2 } });

    expect(aside().getByRole("img", { name: "Nowe wyceny ModularProjects: 1" })).toHaveTextContent("1");
    expect(aside().getByRole("img", { name: "Zapytania z nową ofertą: 2" })).toHaveTextContent("2");
  });

  it("hides counters at zero", () => {
    renderSidebar({ counts: { quotes: 0, inquiries: 0 } });

    expect(aside().queryAllByRole("img")).toHaveLength(0);
  });
});

describe("ClientPanelSidebar account button (spec 0088 AC-27)", () => {
  it.each([
    [{ companyName: "Firma X", personName: "Iwo", email: "a@b.c" }, "Firma X"],
    [{ companyName: null, personName: "Iwo", email: "a@b.c" }, "Iwo"],
    [{ companyName: null, personName: null, email: "a@b.c" }, "a@b.c"],
  ])("labels the button with company, then name, then e-mail", (names, label) => {
    renderSidebar({ account: { ...names, b2bStatus: "approved" } });

    expect(aside().getByRole("button", { name: `Menu konta: ${label}` })).toBeInTheDocument();
  });

  it.each([
    ["not_submitted", "Potwierdź firmę, żeby korzystać z ModularProjects"],
    ["rejected", "Dane firmy odrzucone, popraw je"],
  ] as const)("shows a verification dot for %s", (status, label) => {
    renderSidebar({ account: { ...account!, b2bStatus: status } });

    expect(aside().getByRole("img", { name: label })).toBeInTheDocument();
  });

  it("shows no dot once the company is approved", () => {
    renderSidebar();

    expect(aside().queryByRole("img", { name: /firm/ })).toBeNull();
  });

  it("offers account settings and no mail language note", async () => {
    const user = userEvent.setup();
    renderSidebar();

    await user.click(aside().getByRole("button", { name: /Menu konta/ }));
    expect(screen.getByRole("link", { name: "Ustawienia konta" })).toHaveAttribute("href", "/pl/panel/settings");
    await user.click(screen.getByRole("button", { name: /Język/ }));
    expect(screen.queryByText(/Maile do firmy/)).toBeNull();
  });
});
