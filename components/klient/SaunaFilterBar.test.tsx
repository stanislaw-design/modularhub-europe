import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SaunaFilterBar } from "./SaunaFilterBar";

const push = vi.fn();
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push }),
}));

async function renderBar(filter = {}) {
  render(await SaunaFilterBar({ locale: "pl", filter }));
}

async function pick(listLabel: string, optionName: string | RegExp) {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: new RegExp(listLabel) }));
  await user.click(screen.getByRole("option", { name: optionName }));
}

async function search() {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Szukaj" }));
}

describe("SaunaFilterBar (spec 0068, spec 0090 AC-12)", () => {
  beforeEach(() => push.mockClear());

  it("has only the seating filter: no price, producer or sort (spec 0090 AC-12)", async () => {
    await renderBar();

    expect(screen.getByRole("button", { name: /Liczba miejsc/ })).toHaveTextContent("Wszystkie");
    expect(screen.queryByRole("button", { name: /Producent/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Sortuj/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Cena/ })).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/€/);
    expect(screen.queryByRole("link", { name: "Wyczyść filtry" })).not.toBeInTheDocument();
  });

  it("navigates only after Szukaj is clicked (AC-7)", async () => {
    await renderBar();

    await pick("Liczba miejsc", "6+ miejsc");
    expect(push).not.toHaveBeenCalled();
    await search();
    expect(push).toHaveBeenCalledWith("/pl/sauna?seatingMin=6", { scroll: false });
  });

  it("shows the active value, clears it with 'Wszystkie' and offers a clear link (AC-10)", async () => {
    await renderBar({ seatingMin: 4 });

    expect(screen.getByRole("button", { name: /Liczba miejsc/ })).toHaveTextContent("4+ miejsc");
    expect(screen.getByRole("link", { name: "Wyczyść filtry" })).toHaveAttribute("href", "/pl/sauna");
    await pick("Liczba miejsc", "Wszystkie");
    await search();
    expect(push).toHaveBeenCalledWith("/pl/sauna", { scroll: false });
  });
});
