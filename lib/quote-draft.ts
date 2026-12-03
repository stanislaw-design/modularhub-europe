import { z } from "zod";
import type { QuoteFormInitialValues, QuoteLogisticsDraftValues } from "@/lib/platform-quote-variants";
import { QUOTE_LOGISTICS_ITEMS, QUOTE_LOGISTICS_MODES, type QuoteLogisticsItem } from "@/lib/project-quote-specs";
import { QUOTE_FORM_FIELD_ORDER, type QuoteFormErrors, type QuoteFormFieldKey } from "@/lib/quote-form-validation";

// Spec 0095: szkic wyceny producenta (tabela project_quote_draft). Moduł bez dostępu do bazy, więc
// korzysta z niego i kreator w przeglądarce, i akcje serwera.

export const QUOTE_WIZARD_STEPS = [1, 2, 3, 4, 5] as const;
export type QuoteWizardStep = (typeof QUOTE_WIZARD_STEPS)[number];

export function isQuoteWizardStep(value: unknown): value is QuoteWizardStep {
  return typeof value === "number" && (QUOTE_WIZARD_STEPS as readonly number[]).includes(value);
}

export function parseQuoteWizardStep(raw: string | null | undefined): QuoteWizardStep | null {
  const value = Number(raw);
  return isQuoteWizardStep(value) ? value : null;
}

// AC-2: każdy klucz walidacji ma swój krok (1 Cena, 2 Zakres, 3 Logistyka, 4 Warunki). Krok 5 to
// podsumowanie i nie ma własnych pól wymaganych.
export const QUOTE_FIELD_STEP: Record<QuoteFormFieldKey, Exclude<QuoteWizardStep, 5>> = {
  variantLabel: 1,
  totalPrice: 1,
  unitPrice: 1,
  vatRate: 1,
  scopeIncluded: 2,
  "logistics.transport.amount": 3,
  "logistics.transport.max": 3,
  "logistics.assembly.amount": 3,
  "logistics.assembly.max": 3,
  "logistics.crane.amount": 3,
  "logistics.crane.max": 3,
  validUntil: 4,
  leadTime: 4,
  deliveryWindowTo: 4,
};

// Braki (pola z błędem) danego kroku, w kolejności formularza. Źródłem prawdy jest validateQuoteDraft.
export function missingFieldsForStep(errors: QuoteFormErrors, step: QuoteWizardStep): QuoteFormFieldKey[] {
  return QUOTE_FORM_FIELD_ORDER.filter((key) => errors[key] && QUOTE_FIELD_STEP[key] === step);
}

// AC-3: pola wymagane przy obecnych wartościach (nazwa wariantu tylko z `requireVariant`, kwoty
// logistyki tylko w trybie kwota albo widełki). Licznik „Wymagane: X z Y” liczy je w tej kolejności.
export function requiredQuoteFields(
  values: Pick<QuoteFormInitialValues, "logistics">,
  requireVariant: boolean,
): QuoteFormFieldKey[] {
  return QUOTE_FORM_FIELD_ORDER.filter((key) => {
    if (key === "variantLabel") return requireVariant;
    if (key === "totalPrice" || key === "scopeIncluded" || key === "validUntil") return true;
    if (key.startsWith("logistics.")) {
      const [, item, part] = key.split(".") as [string, QuoteLogisticsItem, "amount" | "max"];
      const mode = values.logistics[item].mode;
      return part === "amount" ? mode !== "tbd" : mode === "range";
    }
    return false;
  });
}

export type QuoteStepState = "ready" | "missing";

// AC-3: stan kroku w pasku. Krok 5 jest gotowy, gdy cała oferta nie ma braków.
export function quoteStepStatus(errors: QuoteFormErrors, step: QuoteWizardStep): { state: QuoteStepState; missing: number } {
  const missing = step === 5 ? QUOTE_FORM_FIELD_ORDER.filter((key) => errors[key]).length : missingFieldsForStep(errors, step).length;
  return { state: missing === 0 ? "ready" : "missing", missing };
}

// AC-9: ten sam klucz co indeks project_quote_active_per_request_producer,
// coalesce(lower(btrim(variant_label)), ''). btrim usuwa tylko spacje, stąd wyrażenie zamiast trim().
export function quoteVariantKey(variantLabel: string | null | undefined): string {
  if (!variantLabel) return "";
  return variantLabel.replace(/^ +| +$/g, "").toLowerCase();
}

// AC-1: adres kreatora dla wariantu projektu własnego; null to nowy wariant (`?variant=new`).
// Wariant nazwany dosłownie "new" dostaje wielką literę, żeby nie udawał nowego; klucz zostaje ten sam.
export function quoteWizardVariantHref(requestHref: string, variant: string | null): string {
  const value = variant === null ? "new" : variant === "new" ? "New" : variant;
  return `${requestHref}/quote?variant=${encodeURIComponent(value)}`;
}

// AC-11: szkic wobec aktywnej oferty dla swojego klucza. "changed": od rozpoczęcia szkicu pojawiła
// się inna wersja. "withdrawn": szkic startował z oferty, która nie jest już aktywna.
export type QuoteDraftBaseState = "current" | "changed" | "withdrawn";

export function quoteDraftBaseState(draftBaseQuoteId: string | null, activeQuoteId: string | null): QuoteDraftBaseState {
  if (activeQuoteId === null) return draftBaseQuoteId === null ? "current" : "withdrawn";
  return draftBaseQuoteId === activeQuoteId ? "current" : "changed";
}

export const QUOTE_DRAFT_MAX_BYTES = 64 * 1024;

const draftText = (max: number) => z.string().max(max).optional();

const draftLogisticsItemSchema = z.object({
  mode: z.enum(QUOTE_LOGISTICS_MODES),
  amountEur: draftText(60),
  maxAmountEur: draftText(60),
  note: draftText(500),
});

// AC-7: szkic zapisuje wartości dokładnie tak, jak je wpisano (także niepoprawne), więc tylko
// typy i limity długości, bez walidacji formatu. Te same limity co pola formularza.
export const quoteDraftPayloadSchema = z.object({
  variantLabel: draftText(60),
  priceTaxMode: z.enum(["net", "gross"]).optional(),
  vatRatePercent: draftText(60),
  totalPriceEur: draftText(60),
  unitPriceEur: draftText(60),
  scopeIncluded: draftText(5000),
  scopeExcluded: draftText(5000),
  logistics: z
    .object({
      transport: draftLogisticsItemSchema.optional(),
      assembly: draftLogisticsItemSchema.optional(),
      crane: draftLogisticsItemSchema.optional(),
    })
    .optional(),
  paymentPlan: draftText(5000),
  validUntil: draftText(60),
  warrantyNote: draftText(500),
  proposedLeadTimeWeeks: draftText(60),
  deliveryWindowFrom: draftText(60),
  deliveryWindowTo: draftText(60),
  notes: draftText(5000),
});

export type QuoteDraftPayload = z.infer<typeof quoteDraftPayloadSchema>;

const EMPTY_LOGISTICS: QuoteLogisticsDraftValues = { mode: "tbd", amountEur: "", maxAmountEur: "", note: "" };

export function emptyQuoteFormValues(): QuoteFormInitialValues {
  return {
    variantLabel: "",
    priceTaxMode: "net",
    vatRatePercent: "",
    totalPriceEur: "",
    unitPriceEur: "",
    scopeIncluded: "",
    scopeExcluded: "",
    logistics: { transport: EMPTY_LOGISTICS, assembly: EMPTY_LOGISTICS, crane: EMPTY_LOGISTICS },
    paymentPlan: "",
    validUntil: "",
    warrantyNote: "",
    proposedLeadTimeWeeks: "",
    deliveryWindowFrom: "",
    deliveryWindowTo: "",
    notes: "",
  };
}

// Odczyt szkicu: brakujące albo uszkodzone pola dostają wartość pustą, nigdy wyjątek.
export function draftPayloadToFormValues(payload: unknown): QuoteFormInitialValues {
  const empty = emptyQuoteFormValues();
  const parsed = quoteDraftPayloadSchema.safeParse(payload);
  if (!parsed.success) return empty;
  const data = parsed.data;
  const logistics = Object.fromEntries(
    QUOTE_LOGISTICS_ITEMS.map((item) => {
      const value = data.logistics?.[item];
      return [
        item,
        value
          ? { mode: value.mode, amountEur: value.amountEur ?? "", maxAmountEur: value.maxAmountEur ?? "", note: value.note ?? "" }
          : EMPTY_LOGISTICS,
      ];
    }),
  ) as Record<QuoteLogisticsItem, QuoteLogisticsDraftValues>;
  return {
    variantLabel: data.variantLabel ?? "",
    priceTaxMode: data.priceTaxMode ?? empty.priceTaxMode,
    vatRatePercent: data.vatRatePercent ?? "",
    totalPriceEur: data.totalPriceEur ?? "",
    unitPriceEur: data.unitPriceEur ?? "",
    scopeIncluded: data.scopeIncluded ?? "",
    scopeExcluded: data.scopeExcluded ?? "",
    logistics,
    paymentPlan: data.paymentPlan ?? "",
    validUntil: data.validUntil ?? "",
    warrantyNote: data.warrantyNote ?? "",
    proposedLeadTimeWeeks: data.proposedLeadTimeWeeks ?? "",
    deliveryWindowFrom: data.deliveryWindowFrom ?? "",
    deliveryWindowTo: data.deliveryWindowTo ?? "",
    notes: data.notes ?? "",
  };
}

// Zapis szkicu: stan formularza to te same napisy. `variantLabel` tylko dla nowego wariantu
// (przy poprawce nazwa wynika z klucza szkicu i jest tylko do odczytu).
export function formValuesToDraftPayload(values: QuoteFormInitialValues, includeVariantLabel: boolean): QuoteDraftPayload {
  const { variantLabel, ...rest } = values;
  return includeVariantLabel ? { variantLabel, ...rest } : rest;
}
