import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/ui";
import { PanelAccountMenu } from "./PanelAccountMenu";
import { PanelHelpMenu } from "./PanelHelpMenu";
import { PanelMobileBar } from "./PanelMobileBar";

let mockPathname = "/pl/producer/panel/board";
const trackMock = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/i18n/navigation", () => ({
  usePathname: () => "/producer/panel/board",
  useRouter: () => ({ replace: vi.fn() }),
}));
vi.mock("@/lib/auth-session-actions", () => ({ signOutAction: async () => {} }));
vi.mock("@/lib/panel-seen-actions", () => ({ trackSupportPhoneClicked: trackMock }));

beforeEach(() => {
  mockPathname = "/pl/producer/panel/board";
  trackMock.mockReset();
  document.cookie = "theme=; Max-Age=0; Path=/";
});

function renderAccount(props: Partial<Parameters<typeof PanelAccountMenu>[0]> = {}) {
  return render(
    <ThemeProvider initialTheme="light" scopeClassName="theme-producer">
      <PanelAccountMenu surface="producer" locale="pl" label="Domy Testowe" settingsHref="/pl/x" settingsLabel="Ustawienia firmy" showLanguage {...props} />
    </ThemeProvider>,
  );
}

describe("PanelAccountMenu (spec 0088 AC-2, AC-30, AC-32)", () => {
  it("shows the initial and the label, with popup attributes", () => {
    renderAccount();
    const button = screen.getByRole("button", { name: "Menu konta: Domy Testowe" });

    expect(button).toHaveTextContent("D");
    expect(button).toHaveAttribute("aria-haspopup", "true");
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("lists settings, language, the dark theme switch and sign out in that order", async () => {
    const user = userEvent.setup();
    renderAccount();

    await user.click(screen.getByRole("button", { name: /Menu konta/ }));
    const items = screen.getAllByRole("link").concat(screen.getAllByRole("button"), screen.getAllByRole("switch"));
    const names = items
      .filter((element) => !element.getAttribute("aria-label")?.startsWith("Menu konta"))
      .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
      .map((element) => element.textContent?.trim());
    expect(names).toEqual(["Ustawienia firmy", expect.stringMatching(/^Język/), "Ciemny motyw", "Wyloguj"]);
  });

  it("closes on Escape and returns focus to the button", async () => {
    const user = userEvent.setup();
    renderAccount();
    const button = screen.getByRole("button", { name: /Menu konta/ });

    await user.click(button);
    expect(screen.getByRole("link", { name: "Ustawienia firmy" })).toBeInTheDocument();
    await user.keyboard("{Escape}");

    // Panel zamyka się z animacją, więc czekamy na jej koniec.
    await waitFor(() => expect(screen.queryByRole("link", { name: "Ustawienia firmy" })).toBeNull());
    expect(button).toHaveFocus();
  });

  it("toggles the dark theme and stores the choice in the cookie", async () => {
    const user = userEvent.setup();
    renderAccount();

    await user.click(screen.getByRole("button", { name: /Menu konta/ }));
    const darkSwitch = screen.getByRole("switch", { name: "Ciemny motyw" });
    expect(darkSwitch).toHaveAttribute("aria-checked", "false");
    await user.click(darkSwitch);

    expect(darkSwitch).toHaveAttribute("aria-checked", "true");
    expect(document.cookie).toContain("theme=dark");
    expect(document.body.classList.contains("dark")).toBe(true);
  });

  it("shows an attention dot with its own label", () => {
    renderAccount({ attentionLabel: "Potwierdź firmę" });

    expect(screen.getByRole("img", { name: "Potwierdź firmę" })).toBeInTheDocument();
  });

  it("collapsed admin variant shows only the initial and no language", async () => {
    const user = userEvent.setup();
    renderAccount({ surface: "internal", label: "Ada Admin", caption: "Admin", collapsed: true, showLanguage: false, settingsHref: undefined });
    const button = screen.getByRole("button", { name: "Menu konta: Ada Admin" });

    expect(button).toHaveTextContent(/^A$/);
    expect(button).toHaveAttribute("title", "Ada Admin");
    await user.click(button);
    expect(screen.queryByRole("button", { name: /Język/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Wyloguj" })).toBeInTheDocument();
  });
});

describe("PanelHelpMenu (spec 0088 AC-5)", () => {
  it("links to help, the report form with the current path, and the phone", async () => {
    const user = userEvent.setup();
    render(<PanelHelpMenu surface="producer" panel="producer" locale="pl" />);

    await user.click(screen.getByRole("button", { name: "Pomoc" }));
    const menu = within(screen.getByRole("menu"));
    expect(menu.getByRole("menuitem", { name: "Pomoc i FAQ" })).toHaveAttribute(
      "href",
      "/pl/producer/panel/help?from=%2Fpl%2Fproducer%2Fpanel%2Fboard",
    );
    expect(menu.getByRole("menuitem", { name: "Zgłoś problem" })).toHaveAttribute(
      "href",
      "/pl/producer/panel/help?from=%2Fpl%2Fproducer%2Fpanel%2Fboard#report",
    );
    const phone = menu.getByRole("menuitem", { name: /Zadzwoń: Stanisław/ });
    expect(phone).toHaveAttribute("href", "tel:+48505753683");

    await user.click(phone);
    expect(trackMock).toHaveBeenCalledWith("producer");
  });

  it("marks the button as current on the help page", () => {
    mockPathname = "/pl/panel/help";
    render(<PanelHelpMenu surface="client" panel="client" locale="pl" />);

    expect(screen.getByRole("button", { name: "Pomoc" })).toHaveAttribute("aria-current", "page");
  });
});

describe("PanelMobileBar (spec 0088 AC-9)", () => {
  it("announces news on the menu button", () => {
    render(<PanelMobileBar surface="producer" logoHref="/pl/producer/panel" title="ModularProjects" hasNews isOpen={false} onOpen={() => {}} />);

    expect(screen.getByText("ModularProjects")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Otwórz menu, są nowości" })).toHaveAttribute("aria-haspopup", "dialog");
  });

  it("uses the plain label without news", () => {
    render(<PanelMobileBar surface="client" logoHref="/pl/panel/quotes" title={null} hasNews={false} isOpen={false} onOpen={() => {}} />);

    expect(screen.getByRole("button", { name: "Otwórz menu" })).toBeInTheDocument();
  });
});
