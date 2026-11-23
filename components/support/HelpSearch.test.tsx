import { act, fireEvent, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { normalizeSearchText } from "@/lib/help/normalize";
import {
  type HelpSearchEntry,
  HelpFaqList,
  HelpSearchBox,
  HelpSearchEmpty,
  HelpSearchProvider,
  HelpSearchSection,
  HelpSearchTutorial,
} from "./HelpSearch";

// Spec 0091 AC-3 do AC-5.
const index: HelpSearchEntry[] = [
  { kind: "tutorial", id: "first-offer", text: normalizeSearchText("Jak złożyć pierwszą ofertę. Dodaj wariant, wyślij wycenę.") },
  { kind: "tutorial", id: "getting-started", text: normalizeSearchText("Jak zacząć: uzupełnij profil firmy. Certyfikaty i moce.") },
  { kind: "faq", id: "faq-1", text: normalizeSearchText("Czy mogę poprawić ofertę? Tak, do terminu ofert.") },
  { kind: "faq", id: "faq-2", text: normalizeSearchText("Jak zmienić hasło? Logujesz się linkiem z maila.") },
];
const faqItems = [
  { id: "faq-1", question: "Czy mogę poprawić ofertę?", answer: "Tak, do terminu ofert." },
  { id: "faq-2", question: "Jak zmienić hasło?", answer: "Logujesz się linkiem z maila." },
];

function Page() {
  return (
    <HelpSearchProvider index={index}>
      <HelpSearchBox />
      <HelpSearchSection kind="tutorial" ids={["first-offer", "getting-started"]}>
        <h2>Poradniki krok po kroku</h2>
        <HelpSearchTutorial id="first-offer">
          <a href="#a">Jak złożyć pierwszą ofertę</a>
        </HelpSearchTutorial>
        <HelpSearchTutorial id="getting-started">
          <a href="#b">Jak zacząć: uzupełnij profil firmy</a>
        </HelpSearchTutorial>
      </HelpSearchSection>
      <HelpSearchSection kind="faq" ids={["faq-1", "faq-2"]}>
        <h2>Najczęstsze pytania</h2>
        <HelpFaqList items={faqItems} variant="card" surface="v3" />
      </HelpSearchSection>
      <HelpSearchEmpty />
      <section>
        <h2>Coś nie działa?</h2>
      </section>
      <section id="report">
        <h2>Zgłoś problem</h2>
      </section>
    </HelpSearchProvider>
  );
}

const box = () => screen.getByRole("searchbox", { name: "Szukaj w Pomocy" });

describe("HelpSearch", () => {
  it("AC-5: render serwerowy (bez JavaScriptu) nie ukrywa niczego i nie pokazuje „Nic nie znaleźliśmy”", () => {
    const html = renderToString(<Page />);
    expect(html).not.toMatch(/\shidden(=|\s|>)/);
    expect(html).toContain("Jak złożyć pierwszą ofertę");
    expect(html).toContain("Jak zacząć: uzupełnij profil firmy");
    expect(html).toContain("Czy mogę poprawić ofertę?");
    expect(html).toContain("Jak zmienić hasło?");
    expect(html).not.toContain("Nic nie znaleźliśmy");
  });

  it("AC-5: na starcie wszystko jest widoczne, nic nie jest ukryte", () => {
    render(<Page />);
    expect(screen.getByRole("link", { name: /pierwszą ofertę/ })).toBeVisible();
    expect(screen.getByRole("link", { name: /profil firmy/ })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Poradniki krok po kroku" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Najczęstsze pytania" })).toBeVisible();
    expect(screen.getByText("Czy mogę poprawić ofertę?")).toBeVisible();
    expect(screen.getByText("Jak zmienić hasło?")).toBeVisible();
    expect(screen.queryByText("Nic nie znaleźliśmy")).not.toBeInTheDocument();
  });

  it("AC-3, AC-4: „oferte” zostawia pasujące poradnik i pytanie (rozwinięte), reszta znika", () => {
    render(<Page />);
    fireEvent.change(box(), { target: { value: "oferte" } });

    expect(screen.getByRole("link", { name: /pierwszą ofertę/ })).toBeVisible();
    expect(screen.queryByRole("link", { name: /profil firmy/ })).toBeNull();
    expect(screen.getByText("Czy mogę poprawić ofertę?")).toBeVisible();
    expect(screen.queryByText("Jak zmienić hasło?")).not.toBeInTheDocument();
    // Pasujące pytanie jest rozwinięte: odpowiedź widoczna bez klikania.
    expect(screen.getByText("Tak, do terminu ofert.")).toBeVisible();
  });

  it("licznik wyników trafia do regionu aria-live", () => {
    render(<Page />);
    fireEvent.change(box(), { target: { value: "oferte" } });
    const live = document.querySelector("[aria-live='polite']");
    expect(live).not.toBeNull();
    expect(live?.textContent).toMatch(/2/);
  });

  it("AC-4: nagłówek sekcji bez wyniku znika, gdy pasuje tylko druga sekcja", () => {
    render(<Page />);
    fireEvent.change(box(), { target: { value: "haslo" } });
    expect(screen.queryByRole("heading", { name: "Poradniki krok po kroku" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Najczęstsze pytania" })).toBeVisible();
  });

  it("AC-4: brak dopasowania pokazuje „Nic nie znaleźliśmy” z linkiem do #report, bloki pomocy zostają", () => {
    render(<Page />);
    fireEvent.change(box(), { target: { value: "xyzxyz" } });

    expect(screen.getByText("Nic nie znaleźliśmy")).toBeVisible();
    expect(screen.getByRole("link", { name: "Zgłoś problem" })).toHaveAttribute("href", "#report");
    expect(screen.queryByRole("heading", { name: "Poradniki krok po kroku" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Coś nie działa?" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Zgłoś problem" })).toBeVisible();
  });

  it("AC-4: Escape w polu i przycisk „Wyczyść” przywracają pełny widok", () => {
    render(<Page />);
    fireEvent.change(box(), { target: { value: "xyzxyz" } });
    fireEvent.keyDown(box(), { key: "Escape" });
    expect(box()).toHaveValue("");
    expect(screen.getByRole("link", { name: /profil firmy/ })).toBeVisible();
    expect(screen.getByText("Jak zmienić hasło?")).toBeVisible();

    fireEvent.change(box(), { target: { value: "haslo" } });
    fireEvent.click(screen.getByRole("button", { name: "Wyczyść" }));
    expect(box()).toHaveValue("");
    expect(screen.getByRole("link", { name: /pierwszą ofertę/ })).toBeVisible();
  });

  it("tekst wpisany zanim strona się załadowała zostaje w polu i od razu filtruje", async () => {
    // Symulacja: HTML z serwera, użytkownik wpisuje w jeszcze nieożywione pole, potem React się podłącza.
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = renderToString(<Page />);
    const typed = container.querySelector("input[type='search']") as HTMLInputElement;
    typed.value = "haslo";

    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      await act(async () => {
        root = hydrateRoot(container, <Page />);
      });
      const input = container.querySelector("input[type='search']") as HTMLInputElement;
      expect(input.value).toBe("haslo");
      const isHidden = (text: string) =>
        Array.from(container.querySelectorAll("a, p, button, span")).find((node) => node.textContent?.includes(text))?.closest("[hidden]") !== null;
      expect(isHidden("Jak zacząć: uzupełnij profil firmy")).toBe(true);
      expect(isHidden("Jak zmienić hasło?")).toBe(false);
    } finally {
      await act(async () => root?.unmount());
      container.remove();
    }
  });

  it("pole wyszukiwania jest powiązane z licznikiem wyników przez aria-describedby", () => {
    render(<Page />);
    const live = document.querySelector("[aria-live='polite']")!;
    expect(box()).toHaveAttribute("aria-describedby", live.id);
  });

  it("kilka słów: każde musi wystąpić", () => {
    render(<Page />);
    fireEvent.change(box(), { target: { value: "zloz wariant" } });
    expect(screen.getByRole("link", { name: /pierwszą ofertę/ })).toBeVisible();
    expect(screen.queryByRole("link", { name: /profil firmy/ })).toBeNull();

    fireEvent.change(box(), { target: { value: "zloz certyfikaty" } });
    expect(screen.getByText("Nic nie znaleźliśmy")).toBeVisible();
  });
});
