import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PRODUCER_VISIBLE_STATUSES } from "@/lib/project-request-statuses";
import {
  draftPayloadToFormValues,
  emptyQuoteFormValues,
  formValuesToDraftPayload,
  missingFieldsForStep,
  parseQuoteWizardStep,
  QUOTE_FIELD_STEP,
  quoteVariantKey,
} from "@/lib/quote-draft";
import { QUOTE_FORM_FIELD_ORDER, validateQuoteDraft } from "@/lib/quote-form-validation";

describe("spec 0095: szkic wyceny", () => {
  it("każdy klucz walidacji ma krok 1 do 4 (AC-2)", () => {
    for (const key of QUOTE_FORM_FIELD_ORDER) {
      expect([1, 2, 3, 4]).toContain(QUOTE_FIELD_STEP[key]);
    }
    expect(Object.keys(QUOTE_FIELD_STEP).sort()).toEqual([...QUOTE_FORM_FIELD_ORDER].sort());
  });

  it("pusty formularz: braki w krokach 1, 2 i 4, krok 3 gotowy (logistyka domyślnie do wyceny)", () => {
    const values = emptyQuoteFormValues();
    const errors = validateQuoteDraft({ requireVariant: false, ...values });
    expect(missingFieldsForStep(errors, 1)).toEqual(["totalPrice"]);
    expect(missingFieldsForStep(errors, 2)).toEqual(["scopeIncluded"]);
    expect(missingFieldsForStep(errors, 3)).toEqual([]);
    expect(missingFieldsForStep(errors, 4)).toEqual(["validUntil"]);
    expect(missingFieldsForStep(errors, 5)).toEqual([]);
  });

  it("klucz wariantu jak indeks ofert: lower(btrim(...)), pusty dla braku nazwy (AC-9)", () => {
    expect(quoteVariantKey(null)).toBe("");
    expect(quoteVariantKey("")).toBe("");
    expect(quoteVariantKey("  Pod Klucz  ")).toBe("pod klucz");
    // btrim zdejmuje tylko spacje, nie tabulatory.
    expect(quoteVariantKey("\tStan surowy")).toBe("\tstan surowy");
  });

  it("szkic zachowuje wartości dokładnie tak, jak je wpisano, także niepoprawne (AC-7)", () => {
    const values = { ...emptyQuoteFormValues(), totalPriceEur: "12 000 zł", validUntil: "jutro" };
    values.logistics = { ...values.logistics, crane: { mode: "range", amountEur: "100", maxAmountEur: "50", note: "" } };
    const roundTrip = draftPayloadToFormValues(JSON.parse(JSON.stringify(formValuesToDraftPayload(values, false))));
    expect(roundTrip).toEqual(values);
  });

  it("nazwa wariantu trafia do szkicu tylko dla nowego wariantu", () => {
    const values = { ...emptyQuoteFormValues(), variantLabel: "Pod klucz" };
    expect(formValuesToDraftPayload(values, true).variantLabel).toBe("Pod klucz");
    expect(formValuesToDraftPayload(values, false).variantLabel).toBeUndefined();
  });

  it("uszkodzony szkic daje pusty formularz, nie wyjątek", () => {
    expect(draftPayloadToFormValues({ totalPriceEur: 5 })).toEqual(emptyQuoteFormValues());
    expect(draftPayloadToFormValues(null)).toEqual(emptyQuoteFormValues());
  });

  it("?step przyjmuje tylko 1..5", () => {
    expect(parseQuoteWizardStep("3")).toBe(3);
    expect(parseQuoteWizardStep("0")).toBeNull();
    expect(parseQuoteWizardStep("6")).toBeNull();
    expect(parseQuoteWizardStep(undefined)).toBeNull();
  });

  it("lista statusów w triggerach 0084 to PRODUCER_VISIBLE_STATUSES (AC-14)", () => {
    const migration = readFileSync(path.join(process.cwd(), "drizzle/0084_quote_draft_and_pdf_only.sql"), "utf8");
    const lists = [...migration.matchAll(/NEW\."status" NOT IN \(([^)]*)\)/g)].map((match) =>
      match[1]!.split(",").map((value) => value.trim().replace(/'/g, "")),
    );
    expect(lists).toHaveLength(2);
    for (const list of lists) expect(list).toEqual([...PRODUCER_VISIBLE_STATUSES]);
  });
});
