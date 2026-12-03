import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { getTutorial } from "@/lib/help/tutorials";
import { HelpTutorialPage } from "./HelpTutorialPage";

// Spec 0091 AC-7, AC-9.
async function renderTutorial(slug: string, options: { isFallbackLocale?: boolean; locale?: string } = {}) {
  const locale = options.locale ?? "pl";
  const { tutorial } = (await getTutorial(slug, locale))!;
  render(
    await HelpTutorialPage({
      tutorial,
      locale,
      isFallbackLocale: options.isFallbackLocale ?? false,
      selfPath: `/${locale}/producer/panel/help/${slug}`,
    }),
  );
  return tutorial;
}

describe("HelpTutorialPage", () => {
  it("AC-7: ma link powrotu, tytuł, spis kroków z kotwicami i sekcję na każdy krok", async () => {
    const tutorial = await renderTutorial("first-offer");

    expect(screen.getByRole("link", { name: "Wróć do Pomocy" })).toHaveAttribute("href", "/pl/producer/panel/help");
    expect(screen.getByRole("heading", { level: 1, name: "Jak złożyć pierwszą ofertę" })).toBeInTheDocument();

    const toc = within(screen.getByRole("navigation", { name: "Kroki" }));
    const links = toc.getAllByRole("link");
    expect(links).toHaveLength(tutorial.steps.length);
    links.forEach((link, index) => {
      expect(link).toHaveAttribute("href", `#krok-${index + 1}`);
      expect(link).toHaveTextContent(tutorial.steps[index]!.title);
      expect(document.getElementById(`krok-${index + 1}`)).not.toBeNull();
    });
  });

  it("AC-7: każdy krok ma zrzut z opisem alt, a nazwy z panelu są pogrubione", async () => {
    const tutorial = await renderTutorial("first-offer");
    const step4 = document.getElementById("krok-4")!;

    expect(within(step4).getByRole("img", { name: tutorial.steps[3]!.image.alt })).toHaveAttribute("src", expect.stringContaining("/help/producer/first-offer/04.png"));
    const bold = Array.from(step4.querySelectorAll("strong")).map((node) => node.textContent);
    expect(bold).toContain("Dodaj wariant");
    expect(bold).toContain("Twoje warianty oferty");
  });

  it("AC-7: numer czynności odpowiada znacznikowi na zrzucie, czynność bez znacznika go nie ma", async () => {
    await renderTutorial("first-offer");
    const logistics = document.getElementById("krok-6")!;
    const items = within(logistics).getAllByRole("listitem");

    // Pierwsza czynność („wybierz jedną z trzech opcji”) nie ma znacznika, kolejne mają 1, 2, 3.
    expect(items[0]!.querySelector("span[aria-hidden='true']")?.textContent).toBe("");
    expect(items.slice(1).map((item) => item.querySelector("span.sr-only")?.textContent)).toEqual(["1. ", "2. ", "3. "]);
  });

  it("AC-7: kończy blokiem „Co dalej” i linkiem do zgłoszenia z from bieżącej ścieżki", async () => {
    await renderTutorial("first-offer");
    expect(screen.getByRole("heading", { name: "Co dalej" })).toBeInTheDocument();
    expect(screen.getByText(/Warianty możesz poprawiać/)).toBeInTheDocument();

    const report = screen.getByRole("link", { name: "Coś się nie zgadza? Zgłoś problem" });
    expect(report).toHaveAttribute("href", "/pl/producer/panel/help?from=%2Fpl%2Fproducer%2Fpanel%2Fhelp%2Ffirst-offer#report");
  });

  it("AC-9: bez zapasu języka nie ma notki, z zapasem jest", async () => {
    await renderTutorial("getting-started");
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });

  it("AC-9: w zapasowym języku pokazuje notkę, a treść zostaje polska i oznaczona lang=pl", async () => {
    await renderTutorial("getting-started", { isFallbackLocale: true, locale: "en" });
    expect(screen.getByRole("note")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Jak zacząć: uzupełnij profil firmy");
    expect(screen.getByRole("heading", { level: 1 }).closest("[lang='pl']")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Wróć do Pomocy" })).toHaveAttribute("href", "/en/producer/panel/help");
  });
});
