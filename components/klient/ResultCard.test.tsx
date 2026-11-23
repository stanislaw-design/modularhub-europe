import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Project } from "@/lib/data/types";
import { createMockProject } from "@/test/fixtures/project";
import { ResultCard } from "./ResultCard";

const project: Project = createMockProject({ featured: true });

describe("ResultCard", () => {
  it("shows the comparable project, scope, technology and delivery facts (AC-7)", () => {
    render(<ResultCard project={project} countryName="Polska" locale="pl" />);
    expect(screen.getByText("Modulor Family 90")).toBeInTheDocument();
    expect(screen.getByText(/Modulor Systems Sp\. z o\.o\..*Polska/)).toBeInTheDocument();
    expect(screen.getByText(/90 m² użytkowe.*4 pokoje.*1 kond/)).toBeInTheDocument();
    expect(screen.getByText("Standard deweloperski")).toBeInTheDocument();
    expect(screen.queryByText(/Prefabrykowany szkielet drewniany/)).not.toBeInTheDocument();
    expect(screen.getByText(/12.*16 tyg. produkcji.*3.*5 dni montażu/)).toBeInTheDocument();
  });

  it("links to the project details page for a catalog project (spec 0020 AC-2)", () => {
    render(<ResultCard project={project} countryName="Polska" locale="pl" />);
    expect(screen.getByRole("link")).toHaveAttribute("href", `/pl/project/${project.id}`);
  });

  // spec 0058 AC-6: resolveProductHref is called with project.slug, so a
  // product that already has one links through it, not the raw id.
  it("links through the slug when the product has one (spec 0058 AC-6)", () => {
    const slugProject: Project = createMockProject({ slug: "pomerania-40" });
    render(<ResultCard project={slugProject} countryName="Polska" locale="pl" />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/pl/project/pomerania-40");
  });

  it("never shows a compliance badge (spec 0082 AC-5)", () => {
    render(<ResultCard project={project} countryName="Polska" locale="pl" />);
    expect(screen.queryByText("Wymaga dodatkowych dokumentów")).not.toBeInTheDocument();
  });

  it("shows a floor-plan link only when a product_floor_plan document exists (spec 0044 AC-3)", () => {
    render(<ResultCard project={project} countryName="Polska" locale="pl" />);
    expect(screen.queryByText("Rzut dostępny")).not.toBeInTheDocument();

    const withPlan = createMockProject({ documents: [{ url: "/plan.png", purpose: "product_floor_plan" }] });
    render(<ResultCard project={withPlan} countryName="Polska" locale="pl" />);
    const link = screen.getByRole("link", { name: `Zobacz rzut projektu ${withPlan.name}` });
    expect(link).toHaveAttribute("href", `/pl/project/${withPlan.id}?zakladka=rzut`);
  });

  it("ignores floor plans that belong to a layout version: the card shows the base version (spec 0069 AC-5)", () => {
    const onlyVersionPlan = createMockProject({
      documents: [{ url: "/v2.png", purpose: "product_floor_plan", productOptionId: "o-v2", floorLevel: "parter" }],
    });
    render(<ResultCard project={onlyVersionPlan} countryName="Polska" locale="pl" />);
    expect(screen.queryByText("Rzut dostępny")).not.toBeInTheDocument();
  });

  it("preserves the country param on the floor-plan link (spec 0044 AC-3)", () => {
    const withPlan = createMockProject({ documents: [{ url: "/plan.png", purpose: "product_floor_plan" }] });
    render(<ResultCard project={withPlan} countryName="Polska" locale="pl" countryCode="DE" />);
    expect(screen.getByRole("link", { name: `Zobacz rzut projektu ${withPlan.name}` })).toHaveAttribute(
      "href",
      `/pl/project/${withPlan.id}?country=DE&zakladka=rzut`
    );
  });


  // Spec 0090 AC-22: karta nie pokazuje kwoty ani "wyceny indywidualnej", serca ani pól wyboru.
  it("shows no amount, no favorite heart and no checkbox (spec 0090 AC-22)", () => {
    const { container } = render(<ResultCard project={project} countryName="Polska" locale="pl" countryCode="DE" />);
    expect(container.textContent).not.toMatch(/€|EUR/);
    expect(screen.queryByText("Wycena indywidualna")).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows no amount for a price-on-request product either (spec 0090 AC-22)", () => {
    const { container } = render(<ResultCard project={createMockProject({ priceOnRequest: true })} countryName="Polska" locale="pl" />);
    expect(container.textContent).not.toMatch(/€|Wycena indywidualna/);
  });
});
