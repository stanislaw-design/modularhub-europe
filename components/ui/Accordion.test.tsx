import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Accordion } from "./Accordion";

const items = [
  { id: "a", question: "Pierwsze pytanie", answer: "Pierwsza odpowiedź" },
  { id: "b", question: "Drugie pytanie", answer: "Druga odpowiedź" },
  { id: "c", question: "Trzecie pytanie", answer: "Trzecia odpowiedź" },
];

const trigger = (name: string) => screen.getByRole("button", { name: new RegExp(name) });

describe("Accordion: tryb niekontrolowany (jak dotąd)", () => {
  it("wariant card startuje zwinięty, a klik rozwija i zwija wiersz", async () => {
    const user = userEvent.setup();
    render(<Accordion items={items} />);

    expect(trigger("Pierwsze")).toHaveAttribute("aria-expanded", "false");
    await user.click(trigger("Pierwsze"));
    expect(trigger("Pierwsze")).toHaveAttribute("aria-expanded", "true");
    await user.click(trigger("Pierwsze"));
    expect(trigger("Pierwsze")).toHaveAttribute("aria-expanded", "false");
  });

  it("wariant ruled ma pierwszy wiersz rozwinięty", () => {
    render(<Accordion items={items} variant="ruled" />);
    expect(trigger("Pierwsze")).toHaveAttribute("aria-expanded", "true");
    expect(trigger("Drugie")).toHaveAttribute("aria-expanded", "false");
  });
});

// Spec 0091 AC-4: pasujące pytania są rozwinięte, gdy wyszukiwarka podaje `openIds`.
describe("Accordion: openIds", () => {
  it("rozwija tylko wskazane wiersze, reszta zwinięta", () => {
    render(<Accordion items={items} openIds={["b"]} />);
    expect(trigger("Pierwsze")).toHaveAttribute("aria-expanded", "false");
    expect(trigger("Drugie")).toHaveAttribute("aria-expanded", "true");
    expect(trigger("Trzecie")).toHaveAttribute("aria-expanded", "false");
  });

  it("pusta lista zwija wszystko, także pierwszy wiersz wariantu ruled", () => {
    render(<Accordion items={items} variant="ruled" openIds={[]} />);
    expect(trigger("Pierwsze")).toHaveAttribute("aria-expanded", "false");
  });

  it("zmiana openIds rozwija nowy wiersz i zwija ten, który z listy zniknął", () => {
    const { rerender } = render(<Accordion items={items} openIds={["a"]} />);
    expect(trigger("Pierwsze")).toHaveAttribute("aria-expanded", "true");

    rerender(<Accordion items={items} openIds={["c"]} />);
    expect(trigger("Pierwsze")).toHaveAttribute("aria-expanded", "false");
    expect(trigger("Trzecie")).toHaveAttribute("aria-expanded", "true");
  });

  it("wymuszony wiersz da się dalej zwinąć kliknięciem", async () => {
    const user = userEvent.setup();
    render(<Accordion items={items} openIds={["a"]} />);
    await user.click(trigger("Pierwsze"));
    expect(trigger("Pierwsze")).toHaveAttribute("aria-expanded", "false");
  });
});
