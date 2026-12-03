import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InfoTip } from "./InfoTip";

// Spec 0095 AC-19: dostępność przycisku ⓘ. Mysz: dymek po fokusie klawiatury; dotyk: stuknięcie.
function mockPointer(fine: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: fine && query.includes("hover: hover"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

function renderTip() {
  return render(
    <div>
      <label htmlFor="pole">Pole</label>
      <input id="pole" />
      <InfoTip field="VAT" text="Stawka VAT dla tej oferty." fieldId="pole" />
    </div>,
  );
}

beforeEach(() => mockPointer(true));
afterEach(() => vi.unstubAllGlobals());

describe("InfoTip", () => {
  it("names the button after the field and links the text through aria-describedby", () => {
    renderTip();
    const button = screen.getByRole("button", { name: "Więcej informacji: VAT" });
    const bubble = screen.getByRole("tooltip", { hidden: true });
    expect(button).toHaveAttribute("aria-describedby", bubble.id);
    expect(bubble).toHaveTextContent("Stawka VAT dla tej oferty.");
  });

  it("shows the bubble on keyboard focus and closes it on Escape, returning focus to the button", async () => {
    const user = userEvent.setup();
    renderTip();
    const bubble = screen.getByRole("tooltip", { hidden: true });
    expect(bubble).toHaveClass("hidden");

    await user.tab();
    await user.tab();
    const button = screen.getByRole("button", { name: "Więcej informacji: VAT" });
    expect(button).toHaveFocus();
    expect(bubble).toHaveClass("block");

    await user.keyboard("{Escape}");
    expect(bubble).toHaveClass("hidden");
    expect(button).toHaveFocus();
  });

  it("opens and closes on tap for touch devices", async () => {
    mockPointer(false);
    const user = userEvent.setup();
    renderTip();
    const button = screen.getByRole("button", { name: "Więcej informacji: VAT" });
    const bubble = screen.getByRole("tooltip", { hidden: true });

    await user.click(button);
    expect(bubble).toHaveClass("block");
    await user.click(button);
    expect(bubble).toHaveClass("hidden");
  });

  it("closes on a click outside the bubble", async () => {
    mockPointer(false);
    const user = userEvent.setup();
    renderTip();
    await user.click(screen.getByRole("button", { name: "Więcej informacji: VAT" }));
    const bubble = screen.getByRole("tooltip", { hidden: true });
    expect(bubble).toHaveClass("block");
    await user.click(document.body);
    expect(bubble).toHaveClass("hidden");
  });
});
