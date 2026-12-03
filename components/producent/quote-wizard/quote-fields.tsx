"use client";

import { type ComponentProps, type ReactNode, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { InfoTip, Input, Label, Radio, Stack, Text, Textarea } from "@/components/ui";
import type { QuoteFormInitialValues, QuoteLogisticsDraftValues } from "@/lib/platform-quote-variants";
import {
  QUOTE_LOGISTICS_ITEMS,
  QUOTE_LOGISTICS_MODES,
  type QuoteLogisticsItem,
  type QuoteLogisticsItemInput,
  type QuoteLogisticsMode,
} from "@/lib/project-quote-specs";
import type { SubmitProjectQuoteInput } from "@/lib/project-quote-actions";
import {
  parseEuroAmount,
  parsePlainNumber,
  QUOTE_FORM_FIELD_ORDER,
  type QuoteFormErrorCode,
  type QuoteFormFieldKey,
  validateQuoteDraft,
} from "@/lib/quote-form-validation";

// Pola oferty w jednym, wspólnym formacie (spec 0070 AC-11), wspólne dla formularza w oknie
// (QuoteForm) i kreatora krok po kroku (spec 0095, QuoteWizard). Stan to napisy, tak jak je
// wpisano, bo szkic zapisuje także niepoprawne wartości (spec 0095 AC-7). Kwoty w euro są
// w polach tekstowych (parseEuroAmount przyjmuje "1 202 900", "1.202.900", "61 250,50"), bo pole
// liczbowe przeglądarki po cichu zerowało wpis z literą albo kropką tysięcy.

export type QuoteFormValues = QuoteFormInitialValues;
type ScalarField = Exclude<keyof QuoteFormValues, "logistics" | "priceTaxMode">;

// Id elementu w DOM dla każdego klucza walidacji: lista braków ustawia w nim kursor.
export function quoteFieldElementId(key: QuoteFormFieldKey): string {
  if (key.startsWith("logistics.")) {
    const [, item, part] = key.split(".");
    return `quote-logistics-${item}-${part}`;
  }
  const ids: Record<string, string> = {
    variantLabel: "quote-variant-label",
    totalPrice: "quote-total-price",
    unitPrice: "quote-unit-price",
    vatRate: "quote-vat-rate",
    scopeIncluded: "quote-scope-included",
    validUntil: "quote-valid-until",
    leadTime: "quote-lead-time",
    deliveryWindowTo: "quote-delivery-to",
  };
  return ids[key]!;
}

function amountValue(raw: string): number | undefined {
  const parsed = parseEuroAmount(raw);
  return parsed.ok ? parsed.value : undefined;
}

function plainNumberValue(raw: string): number | undefined {
  const parsed = parsePlainNumber(raw);
  return parsed.ok ? parsed.value : undefined;
}

function optionalText(value: string): string | undefined {
  return value.trim() ? value.trim() : undefined;
}

function toLogisticsInput(draft: QuoteLogisticsDraftValues): QuoteLogisticsItemInput {
  return {
    mode: draft.mode,
    amountEur: draft.mode === "tbd" ? undefined : amountValue(draft.amountEur),
    maxAmountEur: draft.mode === "range" ? amountValue(draft.maxAmountEur) : undefined,
    note: optionalText(draft.note),
  };
}

// Dane do submitProjectQuote z napisów formularza (bez celu: zapytania i flag szkicu).
export function quoteValuesToSubmitFields(
  values: QuoteFormValues,
  requireVariant: boolean,
): Omit<SubmitProjectQuoteInput, "projectRequestId" | "bulkProductInquiryId"> {
  return {
    ...(requireVariant ? { variantLabel: values.variantLabel.trim() } : {}),
    priceTaxMode: values.priceTaxMode,
    vatRatePercent: plainNumberValue(values.vatRatePercent),
    totalPriceEur: amountValue(values.totalPriceEur) ?? 0,
    unitPriceEur: amountValue(values.unitPriceEur),
    scopeIncluded: values.scopeIncluded.trim(),
    scopeExcluded: optionalText(values.scopeExcluded),
    logistics: {
      transport: toLogisticsInput(values.logistics.transport),
      assembly: toLogisticsInput(values.logistics.assembly),
      crane: toLogisticsInput(values.logistics.crane),
    },
    paymentPlan: optionalText(values.paymentPlan),
    validUntil: values.validUntil,
    warrantyNote: optionalText(values.warrantyNote),
    proposedLeadTimeWeeks: plainNumberValue(values.proposedLeadTimeWeeks),
    deliveryWindowFrom: values.deliveryWindowFrom || undefined,
    deliveryWindowTo: values.deliveryWindowTo || undefined,
    notes: optionalText(values.notes),
  };
}

export interface QuoteFormController {
  values: QuoteFormValues;
  requireVariant: boolean;
  disabled: boolean;
  setField: (field: ScalarField, value: string) => void;
  setPriceTaxMode: (mode: QuoteFormValues["priceTaxMode"]) => void;
  setLogistics: (item: QuoteLogisticsItem, patch: Partial<QuoteLogisticsDraftValues>) => void;
  replaceValues: (values: QuoteFormValues) => void;
  errors: ReturnType<typeof validateQuoteDraft>;
  missingFields: QuoteFormFieldKey[];
  markTouched: (key: QuoteFormFieldKey) => void;
  fieldLabel: (key: QuoteFormFieldKey) => string;
  focusField: (key: QuoteFormFieldKey) => void;
  validationProps: (key: QuoteFormFieldKey) => FieldValidationProps;
  fieldError: (key: QuoteFormFieldKey) => ReactNode;
  amountReadAs: (raw: string) => ReactNode;
}

interface FieldValidationProps {
  invalid: boolean;
  "aria-describedby": string | undefined;
  onBlur: () => void;
}

// Stan i walidacja formularza oferty. `onChange` dostaje każdą nową wartość (autozapis szkicu).
export function useQuoteFormController({
  initialValues,
  requireVariant,
  disabled,
  onChange,
}: {
  initialValues: QuoteFormValues;
  requireVariant: boolean;
  disabled: boolean;
  onChange?: (values: QuoteFormValues) => void;
}): QuoteFormController {
  const t = useTranslations("QuoteForm");
  const locale = useLocale();
  const [values, setValues] = useState<QuoteFormValues>(initialValues);
  const [touched, setTouched] = useState<ReadonlySet<QuoteFormFieldKey>>(new Set());

  // Zmiany pochodzą z pojedynczych zdarzeń pola, więc `values` z ostatniego renderu jest aktualne.
  function update(next: (current: QuoteFormValues) => QuoteFormValues) {
    const updated = next(values);
    setValues(updated);
    onChange?.(updated);
  }

  const errors = useMemo(
    () =>
      validateQuoteDraft({
        requireVariant,
        variantLabel: values.variantLabel,
        totalPriceEur: values.totalPriceEur,
        unitPriceEur: values.unitPriceEur,
        vatRatePercent: values.vatRatePercent,
        scopeIncluded: values.scopeIncluded,
        logistics: values.logistics,
        validUntil: values.validUntil,
        proposedLeadTimeWeeks: values.proposedLeadTimeWeeks,
        deliveryWindowFrom: values.deliveryWindowFrom,
        deliveryWindowTo: values.deliveryWindowTo,
      }),
    [requireVariant, values],
  );
  const missingFields = QUOTE_FORM_FIELD_ORDER.filter((key) => errors[key]);
  const amountFormatter = useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }), [locale]);

  function markTouched(key: QuoteFormFieldKey) {
    setTouched((current) => (current.has(key) ? current : new Set(current).add(key)));
  }

  // Brak w polu obowiązkowym robi się czerwony dopiero po wyjściu z pola (żeby pusty formularz
  // nie był cały czerwony od startu); zły format od razu.
  function visibleError(key: QuoteFormFieldKey): QuoteFormErrorCode | undefined {
    const code = errors[key];
    if (!code) return undefined;
    return code === "required" && !touched.has(key) ? undefined : code;
  }

  function fieldLabel(key: QuoteFormFieldKey): string {
    if (key.startsWith("logistics.")) {
      const [, item, part] = key.split(".") as [string, QuoteLogisticsItem, "amount" | "max"];
      const mode = values.logistics[item].mode;
      const partLabel = part === "max" ? t("logisticsAmountTo") : mode === "range" ? t("logisticsAmountFrom") : t("logisticsAmount");
      return `${t(`logisticsItem.${item}`)}, ${partLabel}`;
    }
    const labels: Record<string, string> = {
      variantLabel: t("variantLabel"),
      totalPrice: t("totalPriceLabel"),
      unitPrice: t("unitPriceLabel"),
      vatRate: t("vatRateLabel"),
      scopeIncluded: t("scopeIncludedLabel"),
      validUntil: t("validUntilLabel"),
      leadTime: t("leadTimeLabel"),
      deliveryWindowTo: t("deliveryWindowToLabel"),
    };
    return labels[key]!;
  }

  function focusField(key: QuoteFormFieldKey) {
    markTouched(key);
    document.getElementById(quoteFieldElementId(key))?.focus();
  }

  function validationProps(key: QuoteFormFieldKey): FieldValidationProps {
    const code = visibleError(key);
    return {
      invalid: Boolean(code),
      "aria-describedby": code ? `${quoteFieldElementId(key)}-error` : undefined,
      onBlur: () => markTouched(key),
    };
  }

  function fieldError(key: QuoteFormFieldKey): ReactNode {
    const code = visibleError(key);
    if (!code) return null;
    return (
      <p id={`${quoteFieldElementId(key)}-error`} className="font-sans text-label text-status-blocked">
        {t(`errors.${code}`)}
      </p>
    );
  }

  // Podgląd, jak odczytaliśmy kwotę z separatorami ("1.202.900" -> 1 202 900).
  function amountReadAs(raw: string): ReactNode {
    if (!/[\s.,]/.test(raw.trim())) return null;
    const parsed = parseEuroAmount(raw);
    if (!parsed.ok || parsed.value === undefined) return null;
    return (
      <Text as="span" variant="label" tone="muted">
        {t("amountReadAs", { amount: amountFormatter.format(parsed.value) })}
      </Text>
    );
  }

  return {
    values,
    requireVariant,
    disabled,
    setField: (field, value) => update((current) => ({ ...current, [field]: value })),
    setPriceTaxMode: (mode) => update((current) => ({ ...current, priceTaxMode: mode })),
    setLogistics: (item, patch) =>
      update((current) => ({ ...current, logistics: { ...current.logistics, [item]: { ...current.logistics[item], ...patch } } })),
    replaceValues: (next) => setValues(next),
    errors,
    missingFields,
    markTouched,
    fieldLabel,
    focusField,
    validationProps,
    fieldError,
    amountReadAs,
  };
}

const legendClass = "mb-brand-2 font-display text-body-l font-semibold text-brand-foundation-navy";

// Nazwa wariantu (spec 0077): edytowalna dla nowego wariantu, tylko do odczytu przy poprawce
// (spec 0095 AC-2), bo zmiana nazwy tworzyłaby nowy wariant obok starego.
export function QuoteVariantField({ form, readOnly = false }: { form: QuoteFormController; readOnly?: boolean }) {
  const t = useTranslations("QuoteForm");
  const tTips = useTranslations("QuoteTips");
  if (!form.requireVariant) return null;
  return (
    <Stack gap={1} className="w-full">
      <TipRow field={t("variantLabel")} tip={tTips("variant")} fieldId="quote-variant-label">
        <Label htmlFor="quote-variant-label" required={!readOnly}>
          {t("variantLabel")}
        </Label>
      </TipRow>
      <Input
        id="quote-variant-label"
        maxLength={60}
        required
        readOnly={readOnly}
        disabled={form.disabled}
        value={form.values.variantLabel}
        onChange={(event) => form.setField("variantLabel", event.target.value)}
        {...form.validationProps("variantLabel")}
      />
      {form.fieldError("variantLabel")}
      <Text as="span" variant="label" tone="muted">
        {t("variantHint")}
      </Text>
    </Stack>
  );
}

export function QuotePriceFields({ form, legend = true }: { form: QuoteFormController; legend?: boolean }) {
  const t = useTranslations("QuoteForm");
  const tTips = useTranslations("QuoteTips");
  const { values } = form;
  return (
    <fieldset className="flex flex-col gap-brand-3" disabled={form.disabled}>
      {legend ? <legend className={legendClass}>{t("priceSection")}</legend> : <legend className="sr-only">{t("priceSection")}</legend>}
      <Text tone="muted">{t("priceHint")}</Text>
      <div
        id="quote-price-tax-mode"
        role="radiogroup"
        aria-label={t("priceTaxModeLabel")}
        className="flex flex-wrap items-center gap-x-brand-4 gap-y-brand-2"
      >
        <TipRow field={t("priceTaxModeLabel")} tip={tTips("priceTaxMode")} fieldId="quote-price-tax-mode">
          <Text as="span" variant="label" tone="muted">
            {t("priceTaxModeLabel")}
          </Text>
        </TipRow>
        {(["net", "gross"] as const).map((mode) => (
          <label key={mode} className="flex items-center gap-brand-2 text-body">
            <Radio name="quote-price-tax-mode" value={mode} checked={values.priceTaxMode === mode} onChange={() => form.setPriceTaxMode(mode)} />
            {t(mode === "net" ? "priceTaxModeNet" : "priceTaxModeGross")}
          </label>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-brand-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <Stack gap={1}>
          <TipRow field={t("totalPriceLabel")} tip={tTips("price")} fieldId="quote-total-price">
            <Label htmlFor="quote-total-price" required>
              {t("totalPriceLabel")}
            </Label>
          </TipRow>
          <EuroInput
            id="quote-total-price"
            required
            placeholder={t("totalPricePlaceholder")}
            value={values.totalPriceEur}
            onChange={(event) => form.setField("totalPriceEur", event.target.value)}
            {...form.validationProps("totalPrice")}
          />
          {form.fieldError("totalPrice") ?? form.amountReadAs(values.totalPriceEur)}
        </Stack>
        <Stack gap={1}>
          <Label htmlFor="quote-unit-price">{t("unitPriceLabel")}</Label>
          <EuroInput
            id="quote-unit-price"
            value={values.unitPriceEur}
            onChange={(event) => form.setField("unitPriceEur", event.target.value)}
            {...form.validationProps("unitPrice")}
          />
          {form.fieldError("unitPrice") ?? form.amountReadAs(values.unitPriceEur)}
        </Stack>
        <Stack gap={1}>
          <TipRow field={t("vatRateLabel")} tip={tTips("vat")} fieldId="quote-vat-rate">
            <Label htmlFor="quote-vat-rate">{t("vatRateLabel")}</Label>
          </TipRow>
          <Input
            id="quote-vat-rate"
            inputMode="decimal"
            autoComplete="off"
            value={values.vatRatePercent}
            onChange={(event) => form.setField("vatRatePercent", event.target.value)}
            {...form.validationProps("vatRate")}
          />
          {form.fieldError("vatRate")}
        </Stack>
      </div>
    </fieldset>
  );
}

export function QuoteScopeFields({ form, legend = true }: { form: QuoteFormController; legend?: boolean }) {
  const t = useTranslations("QuoteForm");
  const tTips = useTranslations("QuoteTips");
  return (
    <fieldset className="flex flex-col gap-brand-3" disabled={form.disabled}>
      {legend ? <legend className={legendClass}>{t("scopeSection")}</legend> : <legend className="sr-only">{t("scopeSection")}</legend>}
      <Stack gap={1} className="w-full">
        <TipRow field={t("scopeIncludedLabel")} tip={tTips("scopeIncluded")} fieldId="quote-scope-included">
          <Label htmlFor="quote-scope-included" required>
            {t("scopeIncludedLabel")}
          </Label>
        </TipRow>
        <Textarea
          id="quote-scope-included"
          required
          maxLength={5000}
          value={form.values.scopeIncluded}
          onChange={(event) => form.setField("scopeIncluded", event.target.value)}
          {...form.validationProps("scopeIncluded")}
        />
        {form.fieldError("scopeIncluded")}
      </Stack>
      <Stack gap={1} className="w-full">
        <Label htmlFor="quote-scope-excluded">{t("scopeExcludedLabel")}</Label>
        <Textarea
          id="quote-scope-excluded"
          maxLength={5000}
          value={form.values.scopeExcluded}
          onChange={(event) => form.setField("scopeExcluded", event.target.value)}
        />
      </Stack>
    </fieldset>
  );
}

export function QuoteLogisticsFields({ form, legend = true }: { form: QuoteFormController; legend?: boolean }) {
  const t = useTranslations("QuoteForm");
  const tTips = useTranslations("QuoteTips");
  return (
    <fieldset className="flex flex-col gap-brand-3" disabled={form.disabled}>
      {legend ? <legend className={legendClass}>{t("logisticsSection")}</legend> : <legend className="sr-only">{t("logisticsSection")}</legend>}
      <div id="quote-logistics-hint">
        <TipRow field={t("logisticsSection")} tip={tTips("logistics")} fieldId="quote-logistics-hint">
          <Text tone="muted">{t("logisticsHint")}</Text>
        </TipRow>
      </div>
      {QUOTE_LOGISTICS_ITEMS.map((item) => (
        <LogisticsRow key={item} item={item} form={form} />
      ))}
    </fieldset>
  );
}

// Warunki. `withNotes`: formularz w oknie trzyma notatkę w tej sekcji, kreator w kroku 5.
export function QuoteTermsFields({
  form,
  legend = true,
  withNotes = false,
}: {
  form: QuoteFormController;
  legend?: boolean;
  withNotes?: boolean;
}) {
  const t = useTranslations("QuoteForm");
  const tTips = useTranslations("QuoteTips");
  const { values } = form;
  return (
    <fieldset className="flex flex-col gap-brand-3" disabled={form.disabled}>
      {legend ? <legend className={legendClass}>{t("termsSection")}</legend> : <legend className="sr-only">{t("termsSection")}</legend>}
      <div className="grid grid-cols-1 gap-brand-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <Stack gap={1}>
          <TipRow field={t("validUntilLabel")} tip={tTips("validUntil")} fieldId="quote-valid-until">
            <Label htmlFor="quote-valid-until" required>
              {t("validUntilLabel")}
            </Label>
          </TipRow>
          <Input
            id="quote-valid-until"
            type="date"
            required
            value={values.validUntil}
            onChange={(event) => form.setField("validUntil", event.target.value)}
            {...form.validationProps("validUntil")}
          />
          {form.fieldError("validUntil")}
        </Stack>
        <Stack gap={1}>
          <TipRow field={t("leadTimeLabel")} tip={tTips("leadTime")} fieldId="quote-lead-time">
            <Label htmlFor="quote-lead-time">{t("leadTimeLabel")}</Label>
          </TipRow>
          <Input
            id="quote-lead-time"
            inputMode="numeric"
            autoComplete="off"
            value={values.proposedLeadTimeWeeks}
            onChange={(event) => form.setField("proposedLeadTimeWeeks", event.target.value)}
            {...form.validationProps("leadTime")}
          />
          {form.fieldError("leadTime")}
        </Stack>
        <Stack gap={1}>
          <Label htmlFor="quote-delivery-from">{t("deliveryWindowFromLabel")}</Label>
          <Input
            id="quote-delivery-from"
            type="date"
            value={values.deliveryWindowFrom}
            onChange={(event) => form.setField("deliveryWindowFrom", event.target.value)}
          />
        </Stack>
        <Stack gap={1}>
          <Label htmlFor="quote-delivery-to">{t("deliveryWindowToLabel")}</Label>
          <Input
            id="quote-delivery-to"
            type="date"
            value={values.deliveryWindowTo}
            onChange={(event) => form.setField("deliveryWindowTo", event.target.value)}
            {...form.validationProps("deliveryWindowTo")}
          />
          {form.fieldError("deliveryWindowTo")}
        </Stack>
      </div>
      <Stack gap={1} className="w-full">
        <Label htmlFor="quote-payment-plan">{t("paymentPlanLabel")}</Label>
        <Textarea
          id="quote-payment-plan"
          maxLength={5000}
          value={values.paymentPlan}
          onChange={(event) => form.setField("paymentPlan", event.target.value)}
        />
      </Stack>
      <Stack gap={1} className="w-full">
        <Label htmlFor="quote-warranty">{t("warrantyLabel")}</Label>
        <Input
          id="quote-warranty"
          maxLength={500}
          value={values.warrantyNote}
          onChange={(event) => form.setField("warrantyNote", event.target.value)}
        />
      </Stack>
      {withNotes && <QuoteNotesField form={form} />}
    </fieldset>
  );
}

export function QuoteNotesField({ form }: { form: QuoteFormController }) {
  const t = useTranslations("QuoteForm");
  return (
    <Stack gap={1} className="w-full">
      <Label htmlFor="quote-notes">{t("notesLabel")}</Label>
      <Textarea
        id="quote-notes"
        maxLength={5000}
        disabled={form.disabled}
        value={form.values.notes}
        onChange={(event) => form.setField("notes", event.target.value)}
      />
    </Stack>
  );
}

// Pełna lista braków z linkami do pól (nad przyciskiem wysyłki).
export function QuoteMissingList({
  form,
  fields,
  heading,
  onSelect,
  tone = "error",
}: {
  form: QuoteFormController;
  fields: readonly QuoteFormFieldKey[];
  heading: string;
  onSelect?: (key: QuoteFormFieldKey) => void;
  // Kreator (spec 0095 AC-3): braki są informacją (bursztyn), czerwony tylko przy samym polu.
  tone?: "error" | "info";
}) {
  const t = useTranslations("QuoteForm");
  if (fields.length === 0) return null;
  const boxClass = tone === "info" ? "border-status-conditional/50 bg-status-conditional/5" : "border-status-blocked/40 bg-status-blocked/5";
  const itemClass = tone === "info" ? "text-brand-foundation-navy" : "text-status-blocked";
  return (
    <div role="region" aria-label={heading} className={`flex flex-col gap-brand-2 rounded-card border p-brand-3 ${boxClass}`}>
      <Text as="p" className="font-medium text-brand-foundation-navy">
        {heading}
      </Text>
      <ul className="flex list-disc flex-col gap-brand-1 pl-brand-4">
        {fields.map((key) => (
          <li key={key} className={`text-body ${itemClass}`}>
            <button
              type="button"
              onClick={() => (onSelect ? onSelect(key) : form.focusField(key))}
              className="focus-ring rounded-data text-left underline-offset-2 hover:underline"
            >
              {`${form.fieldLabel(key)}: ${t(`errors.${form.errors[key]!}`)}`}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Etykieta pola z dymkiem ⓘ obok (spec 0095 AC-19). Ujemny margines trzyma wysokość wiersza,
// więc pola w sąsiednich kolumnach zostają w jednej linii.
function TipRow({ children, field, tip, fieldId }: { children: ReactNode; field: string; tip: string; fieldId: string }) {
  return (
    <div className="flex items-center gap-brand-1">
      {children}
      <InfoTip field={field} text={tip} fieldId={fieldId} className="-my-1 shrink-0" />
    </div>
  );
}

type EuroInputProps = Omit<ComponentProps<typeof Input>, "type" | "inputMode">;

// Pole kwoty w euro: zwykłe pole tekstowe z dopiskiem "EUR" po prawej stronie.
function EuroInput({ className, ...props }: EuroInputProps) {
  return (
    <div className="relative">
      <Input type="text" inputMode="decimal" autoComplete="off" className={`pr-12 ${className ?? ""}`} {...props} />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-brand-2 flex items-center text-label font-medium text-brand-technical-graphite"
      >
        EUR
      </span>
    </div>
  );
}

function LogisticsRow({ item, form }: { item: QuoteLogisticsItem; form: QuoteFormController }) {
  const t = useTranslations("QuoteForm");
  const draft = form.values.logistics[item];
  const itemLabel = t(`logisticsItem.${item}`);
  const modeLabels: Record<QuoteLogisticsMode, string> = {
    amount: t("logisticsModeAmount"),
    range: t("logisticsModeRange"),
    tbd: t("logisticsModeTbd"),
  };

  return (
    <div role="group" aria-label={itemLabel} className="flex flex-col gap-brand-2 rounded-card border border-brand-steel p-brand-3">
      <Text as="span" className="font-medium">
        {itemLabel}
      </Text>
      <div className="flex flex-wrap gap-x-brand-4 gap-y-brand-2">
        {QUOTE_LOGISTICS_MODES.map((mode) => (
          <label key={mode} className="flex items-center gap-brand-2 text-body">
            <Radio
              name={`quote-logistics-${item}`}
              value={mode}
              checked={draft.mode === mode}
              onChange={() => form.setLogistics(item, { mode })}
              aria-label={`${itemLabel}: ${modeLabels[mode]}`}
            />
            {modeLabels[mode]}
          </label>
        ))}
      </div>
      {draft.mode !== "tbd" && (
        <div className="grid grid-cols-1 gap-brand-3 sm:grid-cols-2">
          <Stack gap={1}>
            <Label htmlFor={`quote-logistics-${item}-amount`}>
              {draft.mode === "range" ? t("logisticsAmountFrom") : t("logisticsAmount")}
            </Label>
            <EuroInput
              id={`quote-logistics-${item}-amount`}
              value={draft.amountEur}
              onChange={(event) => form.setLogistics(item, { amountEur: event.target.value })}
              {...form.validationProps(`logistics.${item}.amount`)}
            />
            {form.fieldError(`logistics.${item}.amount`)}
          </Stack>
          {draft.mode === "range" && (
            <Stack gap={1}>
              <Label htmlFor={`quote-logistics-${item}-max`}>{t("logisticsAmountTo")}</Label>
              <EuroInput
                id={`quote-logistics-${item}-max`}
                value={draft.maxAmountEur}
                onChange={(event) => form.setLogistics(item, { maxAmountEur: event.target.value })}
                {...form.validationProps(`logistics.${item}.max`)}
              />
              {form.fieldError(`logistics.${item}.max`)}
            </Stack>
          )}
        </div>
      )}
      <Stack gap={1}>
        <Label htmlFor={`quote-logistics-${item}-note`}>{t("logisticsNote")}</Label>
        <Input
          id={`quote-logistics-${item}-note`}
          maxLength={500}
          value={draft.note}
          onChange={(event) => form.setLogistics(item, { note: event.target.value })}
        />
      </Stack>
    </div>
  );
}
