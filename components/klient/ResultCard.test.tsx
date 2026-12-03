import userEvent from "@testing-library/user-event";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Project } from "@/lib/data/types";
import { createMockProject } from "@/test/fixtures/project";
import { ResultCard } from "./ResultCard";

const project: Project = createMockProject({ featured: true });

describe("ResultCard", () => {
  // Spec 0090 AC-11: zdjęcie, nazwa modelu, rodzina i metraż.
  it("shows the photo, model name, family and floor area (spec 0090 AC-11)", () => {
    const { container } = render(<ResultCard project={project} locale="pl" />);
    expect(screen.getByRole("heading", { name: "Modulor Family 90" })).toBeInTheDocument();
    expect(screen.getByText("Dom · 90 m²")).toBeInTheDocument();
    expect(container.querySelector("img")).toHaveAttribute("src", expect.stringContaining("modulor-family-90"));
  });

  it("shows no producer, country, price, favorite heart or compare checkbox (spec 0090 AC-11)", () => {
    const { container } = render(<ResultCard project={project} locale="pl" />);
    expect(screen.queryByText(/Modulor Systems/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Polska/)).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/€|EUR|Wycena indywidualna/);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    // Spec 0092 AC-2: jedyny przycisk na karcie to „Dodaj” do zapytania.
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["Dodaj"]);
  });

  it("adds the model to the request without leaving the page and removes it on the second click (spec 0092 AC-2)", async () => {
    const user = userEvent.setup();
    localStorage.clear();
    render(<ResultCard project={project} locale="pl" />);
    const add = screen.getByRole("button", { name: `Dodaj ${project.name} do zapytania` });
    expect(add).toHaveAttribute("aria-pressed", "false");
    await user.click(add);
    const added = screen.getByRole("button", { name: `Usuń ${project.name} z zapytania` });
    expect(added).toHaveAttribute("aria-pressed", "true");
    expect(added).toHaveTextContent("W zapytaniu");
    expect(localStorage.getItem("mh.requestCart.v1")).toContain(project.id);
    await user.click(added);
    expect(screen.getByRole("button", { name: `Dodaj ${project.name} do zapytania` })).toHaveAttribute("aria-pressed", "false");
  });

  it("shows no amount for a price-on-request product either (spec 0090 AC-22)", () => {
    const { container } = render(<ResultCard project={createMockProject({ priceOnRequest: true })} locale="pl" />);
    expect(container.textContent).not.toMatch(/€|Wycena indywidualna/);
  });

  it("shows seats instead of floor area for a sauna, and only the family when neither is known", () => {
    const sauna = createMockProject({
      family: "spa-modulowe",
      spaSubcategory: "sauna",
      floorAreaM2: null,
      saunaTechnicalSpecs: { seatingCapacity: 4 } as Project["saunaTechnicalSpecs"],
    });
    const { unmount } = render(<ResultCard project={sauna} locale="pl" />);
    expect(screen.getByText("Sauna · 4 miejsca")).toBeInTheDocument();
    unmount();

    render(<ResultCard project={createMockProject({ family: "outdoor-kitchen", floorAreaM2: null })} locale="pl" />);
    expect(screen.getByText("Kuchnia ogrodowa")).toBeInTheDocument();
  });

  it("links to the product page by id, or by slug when it has one (spec 0020 AC-2, spec 0058 AC-6)", () => {
    const { unmount } = render(<ResultCard project={project} locale="pl" />);
    expect(screen.getByRole("link")).toHaveAttribute("href", `/pl/project/${project.id}`);
    unmount();

    render(<ResultCard project={createMockProject({ slug: "pomerania-40" })} locale="pl" />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/pl/project/pomerania-40");
  });

  it("never shows a compliance badge (spec 0082 AC-5)", () => {
    render(<ResultCard project={project} locale="pl" />);
    expect(screen.queryByText("Wymaga dodatkowych dokumentów")).not.toBeInTheDocument();
  });
});
