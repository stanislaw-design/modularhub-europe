import userEvent from "@testing-library/user-event";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { InfoTip } from "./wizard-ui";

function setup() {
  render(
    <>
      <InfoTip topic="Dostawa">Kiedy moduły mają przyjechać na działkę.</InfoTip>
      <p>poza dymkiem</p>
    </>,
  );
  return screen.getByRole("button", { name: "Więcej informacji: Dostawa" });
}

describe("InfoTip", () => {
  it("opens on tap (mobile) and closes on a second tap", () => {
    const button = setup();
    expect(screen.queryByText("Kiedy moduły mają przyjechać na działkę.")).not.toBeVisible();
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Kiedy moduły mają przyjechać na działkę.")).toBeVisible();
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("closes a pinned tip on Escape and on a click outside", async () => {
    const user = userEvent.setup();
    const button = setup();
    await user.click(button);
    await user.keyboard("{Escape}");
    expect(button).toHaveAttribute("aria-expanded", "false");
    await user.click(button);
    await user.click(screen.getByText("poza dymkiem"));
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("opens on mouse hover and closes when the mouse leaves", () => {
    const button = setup();
    const root = button.parentElement!;
    fireEvent.pointerEnter(root, { pointerType: "mouse" });
    expect(button).toHaveAttribute("aria-expanded", "true");
    fireEvent.pointerLeave(root, { pointerType: "mouse" });
    expect(button).toHaveAttribute("aria-expanded", "false");
  });
});
