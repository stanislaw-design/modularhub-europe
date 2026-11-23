import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { getTutorial } from "@/lib/help/tutorials";
import { HelpTutorialCard } from "./HelpTutorialCard";

// Spec 0091 AC-1: karta ma tytuł, jedno zdanie, liczbę kroków i czas, a cała jest linkiem.
describe("HelpTutorialCard", () => {
  it("jest jednym linkiem do podstrony poradnika z src=help, z tytułem, opisem, krokami i czasem", async () => {
    const { tutorial } = (await getTutorial("first-offer", "pl"))!;
    render(await HelpTutorialCard({ tutorial, locale: "pl" }));

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/pl/producer/panel/help/first-offer?src=help");
    expect(link).toHaveTextContent("Jak złożyć pierwszą ofertę");
    expect(link).toHaveTextContent(tutorial.summary);
    expect(link).toHaveTextContent(`${tutorial.steps.length} kroków · ok. 15 min`);
  });

  it("używa języka panelu w adresie", async () => {
    const { tutorial } = (await getTutorial("getting-started", "de"))!;
    render(await HelpTutorialCard({ tutorial, locale: "de" }));
    expect(screen.getByRole("link")).toHaveAttribute("href", "/de/producer/panel/help/getting-started?src=help");
  });
});
