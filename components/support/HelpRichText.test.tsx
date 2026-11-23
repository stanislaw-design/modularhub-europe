import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HelpRichText } from "./HelpRichText";

// Spec 0091 AC-7: pogrubienie oznacza nazwę z panelu.
describe("HelpRichText", () => {
  it("pogrubia tylko fragmenty między ** i zostawia resztę zwykłym tekstem", () => {
    render(
      <p>
        <HelpRichText text="Kliknij **Dodaj wariant**, potem **Wyślij wycenę**." />
      </p>,
    );
    const bold = screen.getAllByText(/Dodaj wariant|Wyślij wycenę/);
    expect(bold.map((node) => node.tagName)).toEqual(["STRONG", "STRONG"]);
    expect(screen.getByText(/Kliknij/).textContent).toBe("Kliknij Dodaj wariant, potem Wyślij wycenę.");
  });

  it("tekst bez ** wraca bez zmian i bez elementów strong", () => {
    const { container } = render(
      <p>
        <HelpRichText text="Zwykłe zdanie." />
      </p>,
    );
    expect(container.querySelector("strong")).toBeNull();
    expect(container.textContent).toBe("Zwykłe zdanie.");
  });

  it("nie wstawia HTML z danych, tylko tekst", () => {
    const { container } = render(
      <p>
        <HelpRichText text="**<img src=x onerror=alert(1)>**" />
      </p>,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("strong")?.textContent).toBe("<img src=x onerror=alert(1)>");
  });
});
