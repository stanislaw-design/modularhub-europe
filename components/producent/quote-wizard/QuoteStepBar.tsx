"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { QUOTE_WIZARD_STEPS, quoteStepStatus, type QuoteWizardStep } from "@/lib/quote-draft";
import type { QuoteFormErrors } from "@/lib/quote-form-validation";

// Spec 0095 AC-3: poziomy pasek pięciu kroków. Każdy krok jest bieżący, gotowy (✓) albo ma
// „brakuje N” w kolorze informacyjnym (bursztyn, nie błąd). Pod paskiem licznik „Wymagane: X z Y”.
// Na telefonie pasek zwija się do „Krok 2 z 5 · Zakres” z pięcioma kropkami w kolorach stanów.
export function QuoteStepBar({
  step,
  errors,
  requiredDone,
  requiredTotal,
  onSelect,
}: {
  step: QuoteWizardStep;
  errors: QuoteFormErrors;
  requiredDone: number;
  requiredTotal: number;
  onSelect: (step: QuoteWizardStep) => void;
}) {
  const t = useTranslations("QuoteWizard");
  const statuses = QUOTE_WIZARD_STEPS.map((item) => ({ item, ...quoteStepStatus(errors, item) }));

  function stateText(state: "ready" | "missing", missing: number): string {
    return state === "ready" ? t("stepReady") : t("missingCount", { count: missing });
  }

  return (
    <nav aria-label={t("stepsLabel")} className="flex flex-col gap-brand-2">
      {/* Komputer i tablet: pełny pasek. */}
      <ol className="hidden grid-cols-5 gap-brand-2 sm:grid">
        {statuses.map(({ item, state, missing }) => {
          const current = item === step;
          const tone = current
            ? "border-brand-foundation-navy bg-brand-foundation-navy/5"
            : state === "ready"
              ? "border-status-approved/50"
              : "border-status-conditional/60";
          return (
            <li key={item} className="min-w-0">
              <button
                type="button"
                onClick={() => onSelect(item)}
                aria-current={current ? "step" : undefined}
                aria-label={`${item}. ${t(`steps.${item}`)}, ${current ? `${t("stepCurrent")}, ` : ""}${stateText(state, missing)}`}
                className={`focus-ring flex h-full w-full flex-col items-start gap-brand-1 rounded-data border-2 px-brand-2 py-brand-2 text-left transition-colors hover:border-brand-foundation-navy ${tone}`}
              >
                <span className="flex w-full items-center gap-brand-2">
                  <StepBadge item={item} state={state} current={current} />
                  <span
                    className={`min-w-0 truncate text-body ${current ? "font-semibold text-brand-foundation-navy" : "text-brand-technical-graphite"}`}
                  >
                    {t(`steps.${item}`)}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={`text-label font-medium ${state === "ready" ? "text-status-approved" : "text-status-conditional"}`}
                >
                  {state === "ready" ? (item === 5 ? t("readyToSend") : t("stepReady")) : t("missingCount", { count: missing })}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {/* Telefon: „Krok 2 z 5 · Zakres” i pięć kropek, każda klikalna. */}
      <div className="flex items-center justify-between gap-brand-2 sm:hidden">
        <span className="font-sans text-body font-semibold text-brand-foundation-navy">
          {t("stepOfTitle", { current: step, total: QUOTE_WIZARD_STEPS.length, title: t(`steps.${step}`) })}
        </span>
        <ol className="flex items-center">
          {statuses.map(({ item, state, missing }) => {
            const current = item === step;
            const dot = current ? "bg-brand-foundation-navy ring-2 ring-brand-foundation-navy/30" : state === "ready" ? "bg-status-approved" : "bg-status-conditional";
            return (
              <li key={item}>
                <button
                  type="button"
                  onClick={() => onSelect(item)}
                  aria-current={current ? "step" : undefined}
                  aria-label={`${item}. ${t(`steps.${item}`)}, ${stateText(state, missing)}`}
                  className="focus-ring flex size-8 items-center justify-center rounded-full"
                >
                  <span aria-hidden="true" className={`block size-2.5 rounded-full ${dot}`} />
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <p className="font-sans text-label font-medium text-brand-technical-graphite" aria-live="polite">
        {t("requiredCounter", { done: requiredDone, total: requiredTotal })}
      </p>
    </nav>
  );
}

function StepBadge({ item, state, current }: { item: QuoteWizardStep; state: "ready" | "missing"; current: boolean }) {
  const base = "flex size-6 shrink-0 items-center justify-center rounded-full text-label font-semibold";
  if (state === "ready" && !current) {
    return (
      <span aria-hidden="true" className={`${base} bg-status-approved text-white`}>
        <Check className="size-3.5" strokeWidth={3} />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`${base} ${current ? "bg-brand-foundation-navy text-brand-warm-white" : "border-2 border-status-conditional text-status-conditional"}`}
    >
      {item}
    </span>
  );
}
