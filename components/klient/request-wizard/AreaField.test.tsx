import userEvent from "@testing-library/user-event";
import { render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { AreaField } from "./wizard-ui";

function Harness({ initial = { areaMin: "", areaMax: "" } }: { initial?: { areaMin: string; areaMax: string } }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <AreaField min={value.areaMin} max={value.areaMax} onChange={setValue} />
      <output data-testid="value">{`${value.areaMin}|${value.areaMax}`}</output>
    </>
  );
}

const value = () => screen.getByTestId("value").textContent;

describe("AreaField", () => {
  it("starts with one size and writes it as both min and max", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.getByRole("switch", { name: "Widełki" })).toHaveAttribute("aria-checked", "false");
    await user.type(screen.getByRole("textbox", { name: "Metraż" }), "35");
    expect(value()).toBe("35|35");
  });

  it("switches to a range keeping the size as 'od', and back collapsing to one size", async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ areaMin: "35", areaMax: "35" }} />);
    await user.click(screen.getByRole("switch", { name: "Widełki" }));
    expect(value()).toBe("35|");
    await user.type(screen.getByRole("textbox", { name: "Metraż do" }), "50");
    expect(value()).toBe("35|50");
    await user.click(screen.getByRole("switch", { name: "Widełki" }));
    expect(value()).toBe("35|35");
    expect(screen.getByRole("textbox", { name: "Metraż" })).toHaveValue("35");
  });

  it("shows a saved range as a range so no value is hidden", () => {
    render(<Harness initial={{ areaMin: "40", areaMax: "60" }} />);
    expect(screen.getByRole("switch", { name: "Widełki" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("textbox", { name: "Metraż do" })).toHaveValue("60");
  });
});
