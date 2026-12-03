import userEvent from "@testing-library/user-event";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import messages from "@/messages/pl.json";
import { buildInquiryAttachmentLabels } from "@/components/inquiry-attachments/labels";
import type { InspirationModel } from "@/lib/request-cart-actions";
import { EMPTY_GENERAL, emptyPosition, type CartItem, type GeneralDraft, type PositionDraft } from "@/lib/request-cart";
import { PositionCard, type PositionCopyTarget } from "./PositionCard";
import { positionContext } from "./wizard-model";

const labels = buildInquiryAttachmentLabels((key) => (messages.InquiryAttachments as Record<string, unknown>)[key]);
const general: GeneralDraft = { ...EMPTY_GENERAL, startFrom: "2027-Q2", startTo: "2027-Q4" };
const format = (id: string) => {
  const [year, q] = id.split("-Q");
  return `${["I", "II", "III", "IV"][Number(q) - 1]} kw. ${year}`;
};

const models = new Map<string, InspirationModel>([
  ["house", { productId: "house", family: "dom", subcategory: null, kind: "dom", model: { floorAreaM2: 35 } }],
  ["sauna", { productId: "sauna", family: "spa-modulowe", subcategory: "sauna", kind: "sauna", model: { seats: 6, heater: "electric" } }],
  ["container", { productId: "container", family: "kontenery-modulowe", subcategory: null, kind: null, model: null }],
  ["kitchen", { productId: "kitchen", family: "outdoor-kitchen", subcategory: null, kind: "kuchnia", model: null }],
  ["tv", { productId: "tv", family: "outdoor-tv", subcategory: null, kind: null, model: null }],
]);

const items: Record<string, CartItem> = {
  house: { key: "house", productId: "house", family: "dom", name: "Pomerania 40" },
  sauna: { key: "sauna", productId: "sauna", family: "spa-modulowe", name: "Relax 550" },
  container: { key: "container", productId: "container", family: "kontenery-modulowe", name: "Kontener" },
  kitchen: { key: "kitchen", productId: "kitchen", family: "outdoor-kitchen", name: "Box" },
  tv: { key: "tv", productId: "tv", family: "outdoor-tv", name: "Ekran" },
};

interface Options {
  item?: keyof typeof items | null;
  inherited?: GeneralDraft | null;
  copyTargets?: PositionCopyTarget[];
}

function renderCard(position: PositionDraft, { item = "house", inherited = general, copyTargets = [] }: Options = {}) {
  const onChange = vi.fn();
  const onCopyRow = vi.fn();
  const onCopyPosition = vi.fn();
  const cartItem = item ? items[item] : undefined;
  render(
    <ul>
      <PositionCard
        position={position}
        index={0}
        item={cartItem}
        context={positionContext(position, cartItem, models)}
        unpublished={false}
        showErrors={false}
        canDuplicate
        inherited={inherited}
        quarters={["2027-Q1", "2027-Q2", "2027-Q3", "2027-Q4"]}
        formatQuarter={format}
        files={[]}
        missingFileNames={[]}
        attachmentLabels={labels}
        copyTargets={copyTargets}
        onChange={onChange}
        onCopyRow={onCopyRow}
        onCopyPosition={onCopyPosition}
        onFilesChange={vi.fn()}
        onDismissMissing={vi.fn()}
        onDuplicate={vi.fn()}
        onRemove={vi.fn()}
      />
    </ul>,
  );
  return { onChange, onCopyRow, onCopyPosition };
}

const row = (name: RegExp) => screen.getByRole("button", { name });

describe("PositionCard rows (spec 0093 AC-9, AC-10)", () => {
  it("shows the house area with its origin, the standard without preference and the inherited windows", () => {
    renderCard({ ...emptyPosition("house"), unitCount: 10, areaMin: "35", areaMax: "35" });
    const area = within(row(/^Metraż/));
    expect(area.getByText("35 m²")).toBeInTheDocument();
    expect(area.getByText("z modelu")).toBeInTheDocument();
    expect(within(row(/^Standard wykończenia/)).getByText("bez preferencji")).toBeInTheDocument();
    const windows = within(row(/^Terminy/));
    expect(windows.getByText("II kw. 2027 do IV kw. 2027")).toBeInTheDocument();
    expect(windows.getByText("jak w informacjach ogólnych")).toBeInTheDocument();
  });

  it("marks an area different from the model as changed by the investor", () => {
    renderCard({ ...emptyPosition("house"), unitCount: 10, areaMin: "70", areaMax: "80" });
    expect(within(row(/^Metraż/)).getByText("zmienione przez Ciebie")).toBeInTheDocument();
  });

  it("offers the three standard tiles and sets or clears the standard", async () => {
    const user = userEvent.setup();
    const { onChange } = renderCard({ ...emptyPosition("house"), unitCount: 10, completionStandard: "deweloperski" });
    await user.click(row(/^Standard wykończenia/));
    const tile = screen.getByRole("button", { name: /^Pod klucz/ });
    expect(tile).toHaveTextContent(messages.RequestWizard.standard["pod-klucz"].description);
    await user.click(tile);
    expect(onChange).toHaveBeenCalledWith({ completionStandard: "pod-klucz", specKind: "dom" });
    await user.click(screen.getByRole("button", { name: /^Deweloperski/ }));
    expect(onChange).toHaveBeenCalledWith({ completionStandard: null, specKind: "dom" });
  });

  it("gives a container without subcategory only the area (0093 AC-2, AC-7)", () => {
    renderCard({ ...emptyPosition("container"), unitCount: 2 }, { item: "container" });
    expect(row(/^Metraż/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Standard wykończenia/ })).not.toBeInTheDocument();
  });

  it("gives a sauna its own rows, from the model, and no area or standard", async () => {
    const user = userEvent.setup();
    const { onChange } = renderCard({ ...emptyPosition("sauna"), unitCount: 2, specs: { seats: 6, heater: "electric" } }, { item: "sauna" });
    expect(screen.queryByRole("button", { name: /^Metraż/ })).not.toBeInTheDocument();
    const seats = within(row(/^Liczba miejsc/));
    expect(seats.getByText("6")).toBeInTheDocument();
    expect(seats.getByText("z modelu")).toBeInTheDocument();
    expect(within(row(/^Przedsionek/)).getByText("bez preferencji")).toBeInTheDocument();
    await user.click(row(/^Przedsionek/));
    await user.click(screen.getByRole("button", { name: "tak" }));
    expect(onChange).toHaveBeenCalledWith({ specs: { seats: 6, heater: "electric", antechamber: "yes" }, specKind: "sauna" });
  });

  it("gives a kitchen its rows and outdoor-tv none", () => {
    renderCard({ ...emptyPosition("kitchen"), unitCount: 1 }, { item: "kitchen" });
    expect(row(/^Wyposażenie/)).toBeInTheDocument();
    expect(row(/^Długość zabudowy/)).toBeInTheDocument();
  });

  it("outdoor-tv has no family rows", () => {
    renderCard({ ...emptyPosition("tv"), unitCount: 1 }, { item: "tv" });
    expect(screen.queryByRole("button", { name: /^Metraż/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Liczba miejsc/ })).not.toBeInTheDocument();
  });

  it("shows subcategory tiles on an own spa project and resets values on a pick (AC-7)", async () => {
    const user = userEvent.setup();
    const { onChange } = renderCard({ ...emptyPosition(null), ownFamily: "spa-modulowe", unitCount: 1 }, { item: null });
    const group = screen.getByRole("group", { name: /Rodzaj obiektu/ });
    expect(within(group).queryByRole("button", { name: /Wellness/ })).not.toBeInTheDocument();
    await user.click(within(group).getByRole("button", { name: "Jacuzzi" }));
    expect(onChange).toHaveBeenCalledWith({ subcategory: "jacuzzi", specs: {} });
  });

  it("in an investment (group) shows that windows come from the investment", () => {
    renderCard({ ...emptyPosition("house"), unitCount: 10 }, { inherited: null });
    expect(within(row(/^Terminy/)).getByText("jak w inwestycji")).toBeInTheDocument();
  });
});

describe("PositionCard copying (spec 0093 AC-13, AC-14)", () => {
  const targets: PositionCopyTarget[] = [
    { id: "p2", label: "Pozycja 2: Relax 550", sameKind: true },
    { id: "p3", label: "Pozycja 3: Pomerania 40", sameKind: false },
  ];

  it("copies a family row only to positions of the same kind", async () => {
    const user = userEvent.setup();
    const { onCopyRow } = renderCard({ ...emptyPosition("sauna"), unitCount: 2, specs: { seats: 8 } }, { item: "sauna", copyTargets: targets });
    await user.click(row(/^Liczba miejsc/));
    await user.click(screen.getAllByRole("button", { name: "Kopiuj" })[0]);
    const other = screen.getByRole("checkbox", { name: /Pozycja 3/ });
    expect(other).toBeDisabled();
    expect(screen.getByText("inna rodzina")).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: /Pozycja 2/ }));
    await user.click(screen.getAllByRole("button", { name: "Kopiuj" }).at(-1)!);
    expect(onCopyRow).toHaveBeenCalledWith("seats", ["p2"]);
  });

  it("copies the whole position; another kind gets only the dates", async () => {
    const user = userEvent.setup();
    const { onCopyPosition } = renderCard({ ...emptyPosition("sauna"), unitCount: 2 }, { item: "sauna", copyTargets: targets });
    await user.click(screen.getByRole("button", { name: "Kopiuj całą pozycję do…" }));
    expect(screen.getByText("inna rodzina, skopiujemy tylko terminy")).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: /Pozycja 3/ }));
    await user.click(screen.getByRole("button", { name: "Kopiuj" }));
    expect(onCopyPosition).toHaveBeenCalledWith(["p3"]);
  });

  it("has no copy buttons when there is no other position", () => {
    renderCard({ ...emptyPosition("sauna"), unitCount: 2 }, { item: "sauna" });
    expect(screen.queryByRole("button", { name: "Kopiuj całą pozycję do…" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Kopiuj" })).not.toBeInTheDocument();
  });
});
