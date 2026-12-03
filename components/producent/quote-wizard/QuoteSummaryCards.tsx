"use client";

import type { ReactNode } from "react";
import { AlertCircle, Pencil } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button, Text } from "@/components/ui";
import { QUOTE_LOGISTICS_ITEMS } from "@/lib/project-quote-specs";
import { missingFieldsForStep, type QuoteWizardStep } from "@/lib/quote-draft";
import { parseEuroAmount, parsePlainNumber, type QuoteFormFieldKey } from "@/lib/quote-form-validation";
import type { QuoteFormController } from "./quote-fields";

type SummaryStep = Exclude<QuoteWizardStep, 5>;

// Spec 0095 AC-5: krok 5 pokazuje cztery karty (Cena, Zakres, Logistyka, Warunki) z wpisanymi
// wartościami w czytelnej formie. Braki są oznaczone w karcie, „Edytuj” przenosi do jej kroku.
// Wartość, której nie da się odczytać (np. kwota z literą), stoi tak, jak ją wpisano.
export function QuoteSummaryCards({
  form,
  onEdit,
}: {
  form: QuoteFormController;
  onEdit: (step: SummaryStep, focusKey?: QuoteFormFieldKey) => void;
}) {
  const t = useTranslations("QuoteWizard");
  const tForm = useTranslations("QuoteForm");
  const locale = useLocale();
  const { values } = form;

  const money = new Intl.NumberFormat(locale, { style: "currency", currency: "EUR", maximumFractionDigits: 2 });
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "long" });

  function amount(raw: string): string | null {
    if (!raw.trim()) return null;
    const parsed = parseEuroAmount(raw);
    return parsed.ok && parsed.value !== undefined ? money.format(parsed.value) : raw;
  }

  function date(raw: string): string | null {
    if (!raw) return null;
    const parsed = new Date(`${raw}T00:00:00`);
    return Number.isNaN(parsed.getTime()) ? raw : dateFormat.format(parsed);
  }

  function text(raw: string): string | null {
    return raw.trim() ? raw.trim() : null;
  }

  const vat = parsePlainNumber(values.vatRatePercent);
  const vatText = !values.vatRatePercent.trim() ? null : vat.ok && vat.value !== undefined ? `${vat.value}%` : values.vatRatePercent;
  const weeks = parsePlainNumber(values.proposedLeadTimeWeeks);
  const weeksText = !values.proposedLeadTimeWeeks.trim()
    ? null
    : weeks.ok && weeks.value !== undefined
      ? t("weeksValue", { count: weeks.value })
      : values.proposedLeadTimeWeeks;
  const windowFrom = date(values.deliveryWindowFrom);
  const windowTo = date(values.deliveryWindowTo);
  const windowText =
    windowFrom && windowTo
      ? t("windowValue", { from: windowFrom, to: windowTo })
      : windowFrom
        ? t("windowFromValue", { from: windowFrom })
        : windowTo
          ? t("windowToValue", { to: windowTo })
          : null;

  function logisticsText(item: (typeof QUOTE_LOGISTICS_ITEMS)[number]): string {
    const row = values.logistics[item];
    if (row.mode === "tbd") return tForm("logisticsModeTbd");
    const min = amount(row.amountEur);
    if (row.mode === "amount") return min ?? t("notProvided");
    const max = amount(row.maxAmountEur);
    return t("rangeValue", { min: min ?? "?", max: max ?? "?" });
  }

  const cards: { step: SummaryStep; rows: { label: string; value: string | null; multiline?: boolean }[] }[] = [
    {
      step: 1,
      rows: [
        ...(form.requireVariant ? [{ label: tForm("variantLabel"), value: text(values.variantLabel) }] : []),
        { label: tForm("priceTaxModeLabel"), value: tForm(values.priceTaxMode === "net" ? "priceTaxModeNet" : "priceTaxModeGross") },
        { label: tForm("totalPriceLabel"), value: amount(values.totalPriceEur) },
        { label: tForm("unitPriceLabel"), value: amount(values.unitPriceEur) },
        { label: tForm("vatRateLabel"), value: vatText },
      ],
    },
    {
      step: 2,
      rows: [
        { label: tForm("scopeIncludedLabel"), value: text(values.scopeIncluded), multiline: true },
        { label: tForm("scopeExcludedLabel"), value: text(values.scopeExcluded), multiline: true },
      ],
    },
    {
      step: 3,
      rows: QUOTE_LOGISTICS_ITEMS.map((item) => ({
        label: tForm(`logisticsItem.${item}`),
        value: [logisticsText(item), text(values.logistics[item].note)].filter(Boolean).join(". "),
      })),
    },
    {
      step: 4,
      rows: [
        { label: tForm("validUntilLabel"), value: date(values.validUntil) },
        { label: tForm("leadTimeLabel"), value: weeksText },
        { label: t("deliveryWindowLabel"), value: windowText },
        { label: tForm("paymentPlanLabel"), value: text(values.paymentPlan), multiline: true },
        { label: tForm("warrantyLabel"), value: text(values.warrantyNote) },
      ],
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-brand-3 2xl:grid-cols-2">
      {cards.map((card) => {
        const missing = missingFieldsForStep(form.errors, card.step);
        return (
          <SummaryCard
            key={card.step}
            title={t(`steps.${card.step}`)}
            missingCount={missing.length}
            editLabel={t("editStep", { step: t(`steps.${card.step}`) })}
            onEdit={() => onEdit(card.step)}
          >
            <dl className="flex flex-col gap-brand-2">
              {card.rows.map((row) => (
                <div key={row.label} className="grid grid-cols-1 gap-x-brand-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                  <dt className="text-label font-medium text-brand-technical-graphite">{row.label}</dt>
                  <dd
                    className={`text-body ${row.value ? "text-brand-foundation-navy" : "text-brand-technical-graphite"} ${
                      row.multiline ? "whitespace-pre-line" : ""
                    } break-words`}
                  >
                    {row.value ?? t("notProvided")}
                  </dd>
                </div>
              ))}
            </dl>
            {missing.length > 0 && (
              <ul className="flex flex-col gap-brand-1 border-t border-brand-steel pt-brand-2">
                {missing.map((key) => (
                  <li key={key}>
                    <button
                      type="button"
                      onClick={() => onEdit(card.step, key)}
                      className="focus-ring flex items-start gap-brand-1 rounded-data text-left text-body text-brand-foundation-navy underline-offset-2 hover:underline"
                    >
                      <AlertCircle className="mt-0.5 size-4 shrink-0 text-status-conditional" aria-hidden="true" />
                      {`${form.fieldLabel(key)}: ${tForm(`errors.${form.errors[key]!}`)}`}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </SummaryCard>
        );
      })}
    </div>
  );
}

function SummaryCard({
  title,
  missingCount,
  editLabel,
  onEdit,
  children,
}: {
  title: string;
  missingCount: number;
  editLabel: string;
  onEdit: () => void;
  children: ReactNode;
}) {
  const t = useTranslations("QuoteWizard");
  return (
    <section
      aria-label={title}
      className={`flex flex-col gap-brand-3 rounded-card border p-brand-3 ${missingCount > 0 ? "border-status-conditional/60" : "border-brand-steel"}`}
    >
      <div className="flex items-center justify-between gap-brand-2">
        <div className="flex items-center gap-brand-2">
          <h3 className="font-display text-body-l font-semibold text-brand-foundation-navy">{title}</h3>
          <Text as="span" variant="label" className={missingCount > 0 ? "text-status-conditional" : "text-status-approved"}>
            {missingCount > 0 ? t("missingCount", { count: missingCount }) : t("stepReady")}
          </Text>
        </div>
        <Button type="button" variant="secondary" size="sm" onClick={onEdit} aria-label={editLabel}>
          <Pencil className="size-4" aria-hidden="true" />
          {t("edit")}
        </Button>
      </div>
      {children}
    </section>
  );
}
