import { ListChecks } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ChecklistItem } from "@/lib/request-brief";
import { useBriefFormatters } from "./RequestBrief";

type Loose = (key: string, values?: Record<string, string | number>) => string;

// Spec 0093 AC-22, AC-23: lista „Na co odpowiedzieć w ofercie”, tylko u producenta. Pozycje
// liczy `buildAnswerChecklist`; tu tylko gotowe zdania w języku strony. Pusta lista jest ukryta.
export function AnswerChecklist({ items }: { items: readonly ChecklistItem[] }) {
  const t = useTranslations("RequestBrief") as unknown as Loose;
  const format = useBriefFormatters();
  if (items.length === 0) return null;

  const sentence = (item: ChecklistItem): string => {
    switch (item.type) {
      case "change":
        return t("answer.change", { param: format.param(item.row), investor: format.investor(item.row), model: format.model(item.row) ?? "" });
      case "requirement":
        return t("answer.requirement", { param: format.param(item.row), investor: format.investor(item.row) });
      case "offer":
        return t(`answer.${item.item}`);
      case "access":
        return t(item.access === "difficult" ? "answer.accessDifficult" : "answer.accessUnknown");
      case "utilitiesUnknown":
        return t("answer.utilitiesUnknown");
    }
  };

  return (
    <section aria-labelledby="answer-checklist-heading" className="flex flex-col gap-brand-2 rounded-card border border-brand-steel p-brand-3">
      <h2 id="answer-checklist-heading" className="flex items-center gap-brand-2 font-display text-body-l font-semibold text-brand-foundation-navy">
        <ListChecks className="size-4 shrink-0" aria-hidden="true" />
        {t("answerHeading")}
      </h2>
      <ol className="flex list-decimal flex-col gap-brand-2 pl-brand-4 text-body">
        {items.map((item, index) => (
          <li key={index}>{sentence(item)}</li>
        ))}
      </ol>
    </section>
  );
}
