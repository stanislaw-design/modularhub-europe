import userEvent from "@testing-library/user-event";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import messages from "@/messages/pl.json";
import { buildInquiryAttachmentLabels } from "@/components/inquiry-attachments/labels";
import type { ProductFamily } from "@/lib/data/types";
import { EMPTY_GENERAL, emptyPosition, type GeneralDraft, type PositionDraft } from "@/lib/request-cart";
import { PositionCard } from "./PositionCard";

const labels = buildInquiryAttachmentLabels((key) => (messages.InquiryAttachments as Record<string, unknown>)[key]);
const general: GeneralDraft = { ...EMPTY_GENERAL, startFrom: "2027-Q2", startTo: "2027-Q4" };
const format = (id: string) => {
  const [year, q] = id.split("-Q");
  return `${["I", "II", "III", "IV"][Number(q) - 1]} kw. ${year}`;
};

function renderCard(position: PositionDraft, onChange = vi.fn(), inherited: GeneralDraft | null = general, family: ProductFamily = "dom") {
  render(
    <ul>
      <PositionCard
        position={position}
        index={0}
        item={{ key: "k", productId: "p", path: "/pl/project/x", family, name: "Pomerania 40" }}
        unpublished={false}
        showErrors={false}
        canDuplicate
        inherited={inherited}
        quarters={["2027-Q1", "2027-Q2", "2027-Q3", "2027-Q4"]}
        formatQuarter={format}
        files={[]}
        missingFileNames={[]}
        attachmentLabels={labels}
        onChange={onChange}
        onFilesChange={vi.fn()}
        onDismissMissing={vi.fn()}
        onDuplicate={vi.fn()}
        onRemove={vi.fn()}
      />
    </ul>,
  );
  return onChange;
}

const sizeRow = () => screen.getByRole("button", { name: /Metraż i standard/ });

describe("PositionCard rows", () => {
  it("shows the position's own area and standard and the inherited windows", () => {
    renderCard({ ...emptyPosition("k"), unitCount: 10, areaMin: "35", areaMax: "35" });
    const size = within(sizeRow());
    expect(size.getByText("35 m²")).toBeInTheDocument();
    expect(size.getByText("nie podano")).toBeInTheDocument();
    // Metraż i standard niczego nie dziedziczą (spec 0093 AC-1).
    expect(size.queryByText("jak w informacjach ogólnych")).not.toBeInTheDocument();
    const windows = within(screen.getByRole("button", { name: /Terminy/ }));
    expect(windows.getByText("II kw. 2027 do IV kw. 2027")).toBeInTheDocument();
    expect(windows.getByText("jak w informacjach ogólnych")).toBeInTheDocument();
    expect(sizeRow()).toHaveAttribute("aria-expanded", "false");
  });

  it("offers the three standard tiles with descriptions and sets the standard on the position", async () => {
    const user = userEvent.setup();
    const onChange = renderCard({ ...emptyPosition("k"), unitCount: 10 });
    await user.click(sizeRow());
    expect(sizeRow()).toHaveAttribute("aria-expanded", "true");
    const tile = screen.getByRole("button", { name: /^Pod klucz/ });
    expect(tile).toHaveTextContent(messages.RequestWizard.standard["pod-klucz"].description);
    await user.click(tile);
    expect(onChange).toHaveBeenCalledWith({ completionStandard: "pod-klucz" });
  });

  it("clears the standard when the chosen tile is clicked again", async () => {
    const user = userEvent.setup();
    const onChange = renderCard({ ...emptyPosition("k"), unitCount: 10, completionStandard: "pod-klucz" });
    await user.click(sizeRow());
    await user.click(screen.getByRole("button", { name: /^Pod klucz/ }));
    expect(onChange).toHaveBeenCalledWith({ completionStandard: null });
  });

  it("gives a container the area without a standard (0093 AC-2)", async () => {
    const user = userEvent.setup();
    renderCard({ ...emptyPosition("k"), unitCount: 2 }, vi.fn(), general, "kontenery-modulowe");
    expect(screen.queryByRole("button", { name: /Metraż i standard/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Metraż/ }));
    expect(screen.queryByRole("button", { name: /^Pod klucz/ })).not.toBeInTheDocument();
  });

  it.each(["spa-modulowe", "outdoor-kitchen", "outdoor-tv"] as const)("gives %s neither area nor standard (0093 AC-2)", (family) => {
    renderCard({ ...emptyPosition("k"), unitCount: 2 }, vi.fn(), general, family);
    expect(screen.queryByRole("button", { name: /^Metraż/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Pod klucz/ })).not.toBeInTheDocument();
  });

  it("in an investment (group) shows that windows come from the investment", () => {
    renderCard({ ...emptyPosition("k"), unitCount: 10 }, vi.fn(), null);
    expect(within(screen.getByRole("button", { name: /Terminy/ })).getByText("jak w inwestycji")).toBeInTheDocument();
  });
});
