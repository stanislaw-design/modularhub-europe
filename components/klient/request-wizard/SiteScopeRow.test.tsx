import userEvent from "@testing-library/user-event";
import { render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { SiteScope } from "@/lib/project-request-site-scope";
import { SiteScopeRow } from "./SiteScopeRow";

// Spec 0093 AC-16: wiersz „Zakres i teren” w informacjach ogólnych.
function Harness({ initial = {}, onChange }: { initial?: SiteScope; onChange: (next: SiteScope) => void }) {
  const [value, setValue] = useState<SiteScope>(initial);
  return (
    <SiteScopeRow
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

describe("SiteScopeRow", () => {
  it("is closed and says 'bez preferencji' for an empty row", () => {
    render(<Harness onChange={vi.fn()} />);
    const toggle = screen.getByRole("button", { name: /Zakres i teren/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getAllByText("bez preferencji")).toHaveLength(3);
  });

  it("collects offer items, access and utilities, with 'Nie wiem' exclusive for utilities", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.click(screen.getByRole("button", { name: /Zakres i teren/ }));

    await user.click(screen.getByRole("button", { name: "Transport" }));
    await user.click(screen.getByRole("button", { name: "Dojazd utrudniony" }));
    await user.click(screen.getByRole("button", { name: "Woda" }));
    expect(onChange).toHaveBeenLastCalledWith({ offerIncludes: ["transport"], access: "difficult", utilities: ["water"] });

    const utilities = screen.getByRole("group", { name: "Media na terenie" });
    const unknown = Array.from(utilities.querySelectorAll("button")).find((button) => button.textContent === "Nie wiem")!;
    await user.click(unknown);
    expect(onChange).toHaveBeenLastCalledWith({ offerIncludes: ["transport"], access: "difficult", utilities: "unknown" });
    expect(screen.getByRole("button", { name: "Woda" })).toHaveAttribute("aria-pressed", "false");
    expect(unknown).toHaveAttribute("aria-pressed", "true");
  });
});
