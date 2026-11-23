import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TutorialScreenshot } from "./TutorialScreenshot";

// Spec 0091 AC-8: zrzut otwiera się w oknie, zamykanym przyciskiem, Escape i kliknięciem obok.
function setup() {
  render(
    <TutorialScreenshot
      src="/help/producer/first-offer/04.png"
      alt="Sekcja Twoje warianty oferty. Znacznik 2 wskazuje przycisk Dodaj wariant."
      width={1440}
      height={900}
      title="Dodaj wariant oferty"
    />,
  );
  return userEvent.setup();
}

describe("TutorialScreenshot", () => {
  it("pokazuje zrzut z opisem alt, a przycisk ma nazwę z tytułem kroku", () => {
    setup();
    expect(screen.getByRole("img", { name: /Znacznik 2 wskazuje przycisk Dodaj wariant/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Powiększ zrzut ekranu: Dodaj wariant oferty" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("klik otwiera okno z pełnym obrazem, przycisk Zamknij je zamyka", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: /Powiększ zrzut ekranu/ }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveAccessibleName("Zrzut ekranu: Dodaj wariant oferty");
    await user.click(screen.getByRole("button", { name: "Zamknij" }));
    // Okno ma animację wyjścia, więc znika chwilę po zamknięciu.
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("Enter na przycisku otwiera okno, Escape je zamyka", async () => {
    const user = setup();
    screen.getByRole("button", { name: /Powiększ zrzut ekranu/ }).focus();
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("dialog")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("po zamknięciu fokus wraca na przycisk, który otworzył okno", async () => {
    const user = setup();
    const trigger = screen.getByRole("button", { name: /Powiększ zrzut ekranu/ });
    await user.click(trigger);
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});
