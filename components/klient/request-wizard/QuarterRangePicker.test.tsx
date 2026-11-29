import userEvent from "@testing-library/user-event";
import { render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { QuarterRangePicker } from "./wizard-ui";

const quarters = ["2026-Q4", "2027-Q1", "2027-Q2", "2027-Q3", "2027-Q4", "2028-Q1"];
const format = (id: string) => {
  const [year, q] = id.split("-Q");
  return `${["I", "II", "III", "IV"][Number(q) - 1]} kw. ${year}`;
};

function Harness({ initialFrom = null, dimBefore }: { initialFrom?: string | null; dimBefore?: string | null }) {
  const [value, setValue] = useState<{ from: string | null; to: string | null }>({ from: initialFrom, to: null });
  return (
    <>
      <QuarterRangePicker
        from={value.from}
        to={value.to}
        onChange={setValue}
        quarters={quarters}
        formatQuarter={format}
        ariaLabel="Start budowy"
        dimBefore={dimBefore}
      />
      <output data-testid="value">{`${value.from ?? "-"}|${value.to ?? "-"}`}</output>
    </>
  );
}

const value = () => screen.getByTestId("value").textContent;
const grid = () => within(screen.getByRole("group", { name: "Start budowy" }));

describe("QuarterRangePicker", () => {
  it("picks one quarter, then closes the range with a later one", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(grid().getByRole("button", { name: "II kw. 2027" }));
    expect(value()).toBe("2027-Q2|-");
    await user.click(grid().getByRole("button", { name: "IV kw. 2027" }));
    expect(value()).toBe("2027-Q2|2027-Q4");
    // Kwartał w środku zakresu też jest oznaczony jako wybrany.
    expect(grid().getByRole("button", { name: "III kw. 2027" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("II kw. 2027 – IV kw. 2027")).toBeInTheDocument();
  });

  it("moves the start instead of creating a reversed range", async () => {
    const user = userEvent.setup();
    render(<Harness initialFrom="2027-Q3" />);
    await user.click(grid().getByRole("button", { name: "I kw. 2027" }));
    expect(value()).toBe("2027-Q1|-");
  });

  it("starts over after a complete range and clears on the same quarter or 'not sure yet'", async () => {
    const user = userEvent.setup();
    render(<Harness initialFrom="2027-Q1" />);
    await user.click(grid().getByRole("button", { name: "III kw. 2027" }));
    await user.click(grid().getByRole("button", { name: "IV kw. 2026" }));
    expect(value()).toBe("2026-Q4|-");
    await user.click(grid().getByRole("button", { name: "IV kw. 2026" }));
    expect(value()).toBe("-|-");
    await user.click(grid().getByRole("button", { name: "I kw. 2028" }));
    await user.click(screen.getByRole("button", { name: "Jeszcze nie wiem" }));
    expect(value()).toBe("-|-");
  });

  it("dims quarters before dimBefore but keeps them clickable", async () => {
    const user = userEvent.setup();
    render(<Harness dimBefore="2027-Q2" />);
    const early = grid().getByRole("button", { name: "I kw. 2027" });
    expect(early.className).toMatch(/text-brand-v5-muted/);
    expect(grid().getByRole("button", { name: "II kw. 2027" }).className).not.toMatch(/text-brand-v5-muted/);
    await user.click(early);
    expect(value()).toBe("2027-Q1|-");
  });
});
