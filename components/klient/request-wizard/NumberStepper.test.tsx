import userEvent from "@testing-library/user-event";
import { render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { NumberStepper } from "./wizard-ui";

function Harness({ initial = null, max }: { initial?: number | null; max?: number }) {
  const [value, setValue] = useState<number | null>(initial);
  return (
    <>
      <NumberStepper value={value} onChange={setValue} max={max} ariaLabel="Liczba sztuk" decreaseLabel="Mniej" increaseLabel="Więcej" />
      <output data-testid="value">{String(value)}</output>
    </>
  );
}

const value = () => screen.getByTestId("value").textContent;

describe("NumberStepper", () => {
  it("starts empty with minus disabled, plus sets the minimum", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.getByRole("button", { name: "Mniej" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Więcej" }));
    expect(value()).toBe("1");
    await user.click(screen.getByRole("button", { name: "Więcej" }));
    expect(value()).toBe("2");
    await user.click(screen.getByRole("button", { name: "Mniej" }));
    expect(value()).toBe("1");
    expect(screen.getByRole("button", { name: "Mniej" })).toBeDisabled();
  });

  it("accepts typed digits only and an empty field as no value", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const input = screen.getByRole("textbox", { name: "Liczba sztuk" });
    await user.type(input, "2a3");
    expect(value()).toBe("23");
    await user.clear(input);
    expect(value()).toBe("null");
  });

  it("steps with arrow keys and stops at the maximum", async () => {
    const user = userEvent.setup();
    render(<Harness initial={9} max={10} />);
    const input = screen.getByRole("textbox", { name: "Liczba sztuk" });
    await user.click(input);
    await user.keyboard("{ArrowUp}{ArrowUp}");
    expect(value()).toBe("10");
    expect(screen.getByRole("button", { name: "Więcej" })).toBeDisabled();
    await user.keyboard("{ArrowDown}");
    expect(value()).toBe("9");
  });
});
