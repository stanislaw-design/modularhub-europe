import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { type ChecklistTask, ProducerProfileChecklist } from "./ProducerProfileChecklist";

const tasks: ChecklistTask[] = [
  { key: "company", label: "Uzupełnij dane firmy", done: true, href: "/pl/producer/panel/settings" },
  { key: "capacity", label: "Zatwierdź moce produkcyjne", done: false, href: "/pl/producer/panel/capacity" },
];

describe("ProducerProfileChecklist", () => {
  it("pokazuje niezrobione zadanie jako link, a zrobione jako zwykły tekst", () => {
    render(<ProducerProfileChecklist heading="Dokończ profil" progressLabel="1 z 2" tasks={tasks} />);
    expect(screen.getByRole("link", { name: "Zatwierdź moce produkcyjne" })).toHaveAttribute("href", "/pl/producer/panel/capacity");
    expect(screen.queryByRole("link", { name: "Uzupełnij dane firmy" })).not.toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Dokończ profil" })).toHaveAttribute("aria-valuenow", "1");
  });

  // Spec 0091 AC-18
  it("AC-18: pod listą jest link do poradnika, gdy podano guide", () => {
    render(
      <ProducerProfileChecklist
        heading="Dokończ profil"
        progressLabel="1 z 2"
        tasks={tasks}
        guide={{ href: "/pl/producer/panel/help/getting-started?src=dashboard", label: "Poradnik: jak uzupełnić profil" }}
      />,
    );
    expect(screen.getByRole("link", { name: "Poradnik: jak uzupełnić profil" })).toHaveAttribute(
      "href",
      "/pl/producer/panel/help/getting-started?src=dashboard",
    );
  });

  it("bez guide nie ma linku do poradnika", () => {
    render(<ProducerProfileChecklist heading="Dokończ profil" progressLabel="1 z 2" tasks={tasks} />);
    expect(screen.queryByRole("link", { name: /Poradnik/ })).not.toBeInTheDocument();
  });

  it("gdy wszystko zrobione, karta (i link do poradnika) się nie renderuje", () => {
    const { container } = render(
      <ProducerProfileChecklist
        heading="Dokończ profil"
        progressLabel="2 z 2"
        tasks={tasks.map((task) => ({ ...task, done: true }))}
        guide={{ href: "/x", label: "Poradnik: jak uzupełnić profil" }}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
