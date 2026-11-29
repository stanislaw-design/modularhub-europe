import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { briefRows, buildAnswerChecklist, parseRequestBrief, type RequestBriefSource } from "@/lib/request-brief";
import { AnswerChecklist } from "./AnswerChecklist";
import { RequestBrief } from "./RequestBrief";

// Spec 0093 AC-18 do AC-23, AC-26: widok zapytania u producenta i w adminie.
const NOW = Date.parse("2026-12-05T12:00:00Z");

function source(overrides: Partial<RequestBriefSource> = {}): RequestBriefSource {
  return {
    isPlatformOwned: false,
    title: null,
    unitCount: 5,
    families: ["spa-modulowe"],
    spaSubcategory: "sauna",
    containerSubcategory: null,
    projectType: "holiday-park",
    countryName: "Holandia",
    locationDetail: "Zeeland",
    deadlineAt: new Date("2026-12-10T12:00:00Z"),
    startWindowFrom: null,
    startWindowTo: null,
    deliveryWindowFrom: "2027-04-01",
    deliveryWindowTo: "2027-06-30",
    intendedUse: "year_round",
    intendedUseMonths: null,
    floorAreaM2Min: null,
    floorAreaM2Max: null,
    completionStandard: null,
    positionSpecs: { v: 1, kind: "sauna", investor: { seats: 8, heater: "wood", antechamber: "yes" }, model: { seats: 6, heater: "wood" } },
    siteScope: { offerIncludes: ["transport"], access: "difficult", utilities: "unknown" },
    positionNote: "Piec od strony wejścia.",
    extrasNote: "Teren przy jeziorze.",
    inspiration: { name: "Relax 550", imageUrl: null, product: null },
    ...overrides,
  };
}

const brief = (overrides: Partial<RequestBriefSource> = {}) => parseRequestBrief(source(overrides)).brief;

describe("RequestBrief", () => {
  it("shows the title, match tag and the four facts", () => {
    render(<RequestBrief brief={brief()} now={NOW} inspirationHref={null} showMatch />);
    expect(screen.getByRole("heading", { level: 1, name: "5 saun · Park wypoczynkowy · Holandia" })).toBeInTheDocument();
    expect(screen.getByText("pasuje do profilu")).toBeInTheDocument();
    const stats = screen.getByLabelText("Najważniejsze dane");
    expect(within(stats).getByText("Holandia, Zeeland")).toBeInTheDocument();
    expect(within(stats).getByText("zostało 5 dni")).toBeInTheDocument();
  });

  it("renders the model and investor table with change and requirement marks", () => {
    render(<RequestBrief brief={brief()} now={NOW} inspirationHref={null} />);
    const table = screen.getByRole("table");
    const seats = within(table).getByRole("row", { name: /Liczba miejsc/ });
    expect(within(seats).getByText("6")).toBeInTheDocument();
    expect(within(seats).getByText("8")).toBeInTheDocument();
    expect(within(seats).getByText("zmiana")).toBeInTheDocument();
    const heater = within(table).getByRole("row", { name: /Piec/ });
    expect(within(heater).queryByText("zmiana")).not.toBeInTheDocument();
    const antechamber = within(table).getByRole("row", { name: /Przedsionek/ });
    expect(within(antechamber).getByText("wymaganie")).toBeInTheDocument();
    expect(within(antechamber).getByText("brak")).toBeInTheDocument();
    expect(screen.getByText("Tego modelu nie ma już w katalogu.")).toBeInTheDocument();
  });

  it("shows the site scope cards and the notes as quotes", () => {
    render(<RequestBrief brief={brief()} now={NOW} inspirationHref={null} />);
    expect(screen.getByRole("heading", { name: "Zakres i warunki na miejscu" })).toBeInTheDocument();
    expect(screen.getByText("Dojazd utrudniony")).toBeInTheDocument();
    // Media „nie wiem”: każde z trzech mediów ma znak „?” i tekst dla czytnika.
    expect(screen.getAllByText(": nie wiem", { exact: false, selector: "span" })).toHaveLength(3);
    expect(screen.getByText(": tak", { exact: false, selector: "span" }).parentElement?.textContent).toBe("Transport: tak");
    expect(screen.getByText("Piec od strony wejścia.")).toBeInTheDocument();
    expect(screen.getByText("Teren przy jeziorze.")).toBeInTheDocument();
  });

  it("old request: no family table without area and standard, no site section", () => {
    render(
      <RequestBrief
        brief={brief({ families: ["dom", "spa-modulowe"], spaSubcategory: null, positionSpecs: null, siteScope: null, inspiration: null })}
        now={Date.parse("2026-12-11T12:00:00Z")}
        inspirationHref={null}
      />,
    );
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Zakres i warunki na miejscu" })).not.toBeInTheDocument();
    expect(screen.getByText("Własny projekt inwestora")).toBeInTheDocument();
    expect(screen.getByText("termin minął")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "5 obiektów · Park wypoczynkowy · Holandia" })).toBeInTheDocument();
  });

  it("old house request keeps area and standard in the table", () => {
    render(
      <RequestBrief
        brief={brief({ families: ["dom"], spaSubcategory: null, positionSpecs: null, floorAreaM2Min: 50, floorAreaM2Max: 80, completionStandard: "pod-klucz" })}
        now={NOW}
        inspirationHref={null}
      />,
    );
    const table = screen.getByRole("table");
    expect(within(table).getByText("od 50 do 80 m²")).toBeInTheDocument();
    expect(within(table).getByText("Pod klucz")).toBeInTheDocument();
  });

  it("broken position_specs: the page still renders, without the table", () => {
    render(
      <RequestBrief brief={brief({ positionSpecs: { v: 1, kind: "sauna", investor: { seats: "many" } } })} now={NOW} inspirationHref={null} />,
    );
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });

  it("puts the aside before the content in the DOM (above it on phones)", () => {
    render(<RequestBrief brief={brief()} now={NOW} inspirationHref={null} aside={<p>oferta</p>} />);
    const aside = screen.getByText("oferta").closest("aside") as HTMLElement;
    const quote = screen.getByRole("heading", { name: "Co wycenić" });
    expect(aside.compareDocumentPosition(quote) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("AnswerChecklist (AC-23)", () => {
  it("writes one sentence per item", () => {
    const data = brief();
    render(<AnswerChecklist items={buildAnswerChecklist(briefRows(data), data.site)} />);
    const items = screen.getAllByRole("listitem").map((item) => item.textContent);
    expect(items).toEqual([
      "Liczba miejsc: inwestor chce 8 zamiast 6. Podaj cenę tej zmiany.",
      "Przedsionek: inwestor wymaga tak. Potwierdź, że to spełniasz, i podaj cenę.",
      "Podaj cenę transportu do miejsca inwestycji.",
      "Dojazd jest utrudniony. Napisz, jak dostarczysz i ustawisz moduły.",
      "Inwestor nie wie, jakie media są na terenie. Napisz, czego obiekt potrzebuje.",
    ]);
  });

  it("is hidden when empty", () => {
    const { container } = render(<AnswerChecklist items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
