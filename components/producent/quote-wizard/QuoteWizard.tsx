"use client";

import { type ChangeEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { ProjectQuotePdfUploadStep } from "@/components/producent/ProjectQuotePdfUploadStep";
import { uploadQuotePdf } from "@/components/producent/upload-quote-pdf";
import { Button, Card, Heading, Label, Stack, Text } from "@/components/ui";
import type { QuoteFormInitialValues } from "@/lib/platform-quote-variants";
import { submitProjectQuote } from "@/lib/project-quote-actions";
import { formValuesToDraftPayload, missingFieldsForStep, QUOTE_FIELD_STEP, QUOTE_WIZARD_STEPS, type QuoteWizardStep } from "@/lib/quote-draft";
import { saveQuoteDraft, type SaveQuoteDraftErrorCode } from "@/lib/quote-draft-actions";
import type { QuoteFormFieldKey } from "@/lib/quote-form-validation";
import {
  QuoteLogisticsFields,
  QuoteMissingList,
  QuoteNotesField,
  QuotePriceFields,
  QuoteScopeFields,
  QuoteTermsFields,
  QuoteVariantField,
  quoteValuesToSubmitFields,
  type QuoteFormValues,
  useQuoteFormController,
} from "./quote-fields";

const AUTOSAVE_DELAY_MS = 3000;
const RETRY_DELAY_MS = 10_000;

type SaveState =
  | { kind: "idle" }
  | { kind: "dirty" }
  | { kind: "saving" }
  | { kind: "saved"; at: Date }
  | { kind: "failed" }
  | { kind: "stopped"; reason: Exclude<SaveQuoteDraftErrorCode, "error" | "invalid"> | "invalid" };

export type QuoteWizardProps = {
  link: { projectRequestId: string } | { bulkProductInquiryId: string };
  // Spec 0095 AC-9: '' dla zapytań klientów, zapytań o produkt i nowego wariantu.
  variantKey: string;
  requireVariant: boolean;
  variantReadOnly: boolean;
  isRevision: boolean;
  initialValues: QuoteFormInitialValues;
  initialStep: QuoteWizardStep;
  draftRevision: number | null;
  backHref: string;
};

// Spec 0095: kreator wyceny w pięciu krokach z autozapisem szkicu na serwerze. Szkic powstaje przy
// pierwszej zmianie pola (AC-7), zapisuje się 3 sekundy po ostatniej zmianie, przy zmianie kroku
// i przyciskiem „Zapisz i dokończ później”. Nawigacja między krokami jest swobodna (AC-4), blokada
// dotyczy tylko wysyłki. Walidacja to ta sama validateQuoteDraft co w formularzu w oknie.
export function QuoteWizard({
  link,
  variantKey,
  requireVariant,
  variantReadOnly,
  isRevision,
  initialValues,
  initialStep,
  draftRevision,
  backHref,
}: QuoteWizardProps) {
  const t = useTranslations("QuoteWizard");
  const tForm = useTranslations("QuoteForm");
  const tPdf = useTranslations("ProjectQuotePdfUploadStep");
  const router = useRouter();

  const [step, setStep] = useState<QuoteWizardStep>(initialStep);
  const [saveState, setSaveState] = useState<SaveState>({ kind: "idle" });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [submitted, setSubmitted] = useState<{ quoteId: string; filename: string | null; pdfError: string | null } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Stan autozapisu w refach, bo timery i ponowienia działają poza cyklem renderu.
  const revisionRef = useRef<number | null>(draftRevision);
  const valuesRef = useRef<QuoteFormValues>(initialValues);
  const stepRef = useRef<QuoteWizardStep>(initialStep);
  const dirtyRef = useRef(false);
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  const stoppedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Ponowienie i timer wołają najnowszą wersję flush przez ref (flush nie może wołać sam siebie).
  const flushRef = useRef<() => Promise<boolean>>(async () => false);
  const retryRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (retryRef.current) clearTimeout(retryRef.current);
    timerRef.current = null;
    retryRef.current = null;
  }, []);

  // Zapisuje bieżący stan. Zwraca true, gdy szkic jest zapisany (albo nie było czego zapisać).
  const flush = useCallback(async (): Promise<boolean> => {
    if (stoppedRef.current) return false;
    if (inFlightRef.current) {
      await inFlightRef.current;
      if (!dirtyRef.current) return true;
    }
    if (!dirtyRef.current) return true;
    clearTimers();
    const run = (async () => {
      dirtyRef.current = false;
      setSaveState({ kind: "saving" });
      let result: Awaited<ReturnType<typeof saveQuoteDraft>>;
      try {
        result = await saveQuoteDraft({
          ...link,
          variantKey,
          payload: formValuesToDraftPayload(valuesRef.current, requireVariant && !variantReadOnly),
          lastStep: stepRef.current,
          ...(revisionRef.current === null ? {} : { knownRevision: revisionRef.current }),
        });
      } catch {
        result = { ok: false, errorCode: "error" };
      }
      if (stoppedRef.current) return false;
      if (result.ok) {
        revisionRef.current = result.revision;
        setSaveState(dirtyRef.current ? { kind: "dirty" } : { kind: "saved", at: new Date() });
        return true;
      }
      if (result.errorCode === "error") {
        dirtyRef.current = true;
        setSaveState({ kind: "failed" });
        retryRef.current = setTimeout(() => void flushRef.current(), RETRY_DELAY_MS);
        return false;
      }
      stoppedRef.current = true;
      setSaveState({ kind: "stopped", reason: result.errorCode });
      return false;
    })();
    inFlightRef.current = run;
    try {
      return await run;
    } finally {
      inFlightRef.current = null;
    }
  }, [clearTimers, link, requireVariant, variantKey, variantReadOnly]);

  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  const form = useQuoteFormController({
    initialValues,
    requireVariant,
    disabled: submitting || saveState.kind === "stopped",
    onChange: (values) => {
      valuesRef.current = values;
      if (stoppedRef.current) return;
      dirtyRef.current = true;
      setSaveState({ kind: "dirty" });
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => void flushRef.current(), AUTOSAVE_DELAY_MS);
    },
  });

  // AC-20: ostrzeżenie przeglądarki przy wyjściu z niezapisaną zmianą.
  useEffect(() => {
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (!stoppedRef.current && dirtyRef.current) event.preventDefault();
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      clearTimers();
    };
  }, [clearTimers]);

  function goToStep(next: QuoteWizardStep, focusKey?: QuoteFormFieldKey) {
    setStep(next);
    stepRef.current = next;
    const url = new URL(window.location.href);
    url.searchParams.set("step", String(next));
    window.history.replaceState(null, "", url);
    // AC-7: zapis przy każdej zmianie kroku (zapamiętuje też ostatni krok), tylko gdy szkic już jest.
    if (dirtyRef.current || revisionRef.current !== null) {
      dirtyRef.current = true;
      void flush();
    }
    requestAnimationFrame(() => {
      if (focusKey) form.focusField(focusKey);
      else document.getElementById("quote-wizard-step-heading")?.focus();
    });
  }

  async function saveAndLeave() {
    const ok = await flush();
    if (ok) router.push(`${backHref}?draft=saved`);
  }

  async function handleSubmit() {
    if (form.missingFields.length > 0 || submitting) return;
    setSubmitError(null);
    setSubmitting(true);
    // AC-7: wysłanie najpierw anuluje oczekujące i ponawiane zapisy.
    clearTimers();
    stoppedRef.current = true;
    if (inFlightRef.current) await inFlightRef.current;
    const result = await submitProjectQuote({
      ...link,
      ...quoteValuesToSubmitFields(valuesRef.current, requireVariant),
      fromDraft: true,
      draftVariantKey: variantKey,
    });
    if (!result.ok || !result.quoteId) {
      stoppedRef.current = false;
      setSubmitting(false);
      setSubmitError(result.error ?? tForm("genericError"));
      return;
    }
    dirtyRef.current = false;
    let pdfError: string | null = null;
    let filename: string | null = null;
    if (file) {
      const upload = await uploadQuotePdf(result.quoteId, file);
      if (upload.ok) filename = file.name;
      else pdfError = tPdf(`errors.${upload.errorCode}`);
    }
    setSubmitted({ quoteId: result.quoteId, filename, pdfError });
    setSubmitting(false);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    setFile(files && files.length > 0 ? files[0]! : null);
  }

  if (submitted) {
    return (
      <Card as="div" padding="md">
        <Stack gap={3} align="start">
          <Heading level="h2">{t("submittedHeading")}</Heading>
          <Text>{t("submittedBody")}</Text>
          {submitted.pdfError && (
            <p className="font-sans text-body text-status-blocked" role="alert">
              {submitted.pdfError}
            </p>
          )}
          <ProjectQuotePdfUploadStep quoteId={submitted.quoteId} initialFilename={submitted.filename} />
          <Link href={backHref} className="focus-ring rounded-data font-medium text-brand-passage-blue hover:underline">
            {t("backToRequest")}
          </Link>
        </Stack>
      </Card>
    );
  }

  const stepMissing = step === 5 ? [] : missingFieldsForStep(form.errors, step);
  const stepTitle = t(`steps.${step}`);

  return (
    <Stack gap={4}>
      <nav aria-label={t("stepsLabel")}>
        <ol className="flex flex-wrap gap-brand-2">
          {QUOTE_WIZARD_STEPS.map((item) => {
            const missing = item === 5 ? 0 : missingFieldsForStep(form.errors, item).length;
            const current = item === step;
            return (
              <li key={item}>
                <button
                  type="button"
                  onClick={() => goToStep(item)}
                  aria-current={current ? "step" : undefined}
                  className={`focus-ring flex items-center gap-brand-1 rounded-data border px-brand-2 py-brand-1 text-body ${
                    current ? "border-brand-foundation-navy font-semibold text-brand-foundation-navy" : "border-brand-steel text-brand-technical-graphite"
                  }`}
                >
                  <span>{`${item}. ${t(`steps.${item}`)}`}</span>
                  {item !== 5 && (
                    <span className={missing === 0 ? "text-status-approved" : "text-status-conditional"}>
                      {missing === 0 ? `✓` : t("missingCount", { count: missing })}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
        <Text variant="label" tone="muted" className="mt-brand-1">
          {t("stepOf", { current: step, total: QUOTE_WIZARD_STEPS.length })}
        </Text>
      </nav>

      {saveState.kind === "stopped" && <StoppedNotice reason={saveState.reason} />}

      <Card as="section" padding="md" aria-labelledby="quote-wizard-step-heading">
        <Stack gap={4}>
          <h2 id="quote-wizard-step-heading" tabIndex={-1} className="font-display text-h2 font-semibold text-brand-foundation-navy outline-none">
            {stepTitle}
          </h2>
          {step === 1 && isRevision && <Text tone="muted">{tForm("revisionIntro")}</Text>}
          {stepMissing.length > 0 && (
            <QuoteMissingList form={form} fields={stepMissing} heading={t("missingInStep")} />
          )}
          {step === 1 && (
            <>
              <QuoteVariantField form={form} readOnly={variantReadOnly} />
              <QuotePriceFields form={form} legend={false} />
            </>
          )}
          {step === 2 && <QuoteScopeFields form={form} legend={false} />}
          {step === 3 && <QuoteLogisticsFields form={form} legend={false} />}
          {step === 4 && <QuoteTermsFields form={form} legend={false} />}
          {step === 5 && (
            <>
              <QuoteNotesField form={form} />
              <Stack gap={1} className="w-full">
                <Label htmlFor="quote-pdf-file">{tPdf("label")}</Label>
                <div className="flex items-center gap-brand-2">
                  <input
                    ref={fileInputRef}
                    id="quote-pdf-file"
                    type="file"
                    accept="application/pdf"
                    onChange={handleFileChange}
                    className="sr-only"
                    disabled={submitting}
                  />
                  <Button type="button" variant="secondary" size="sm" disabled={submitting} onClick={() => fileInputRef.current?.click()}>
                    <Upload className="size-4" aria-hidden="true" />
                    {file ? tPdf("replaceFile") : tPdf("chooseFile")}
                  </Button>
                  <Text as="span" variant="label" tone="muted" className="min-w-0 flex-1 truncate">
                    {file ? file.name : tPdf("hint")}
                  </Text>
                </div>
                <Text as="span" variant="label" tone="muted">
                  {t("pdfNotInDraft")}
                </Text>
              </Stack>
              <QuoteMissingList
                form={form}
                fields={form.missingFields}
                heading={t("missingBeforeSubmit")}
                onSelect={(key) => goToStep(QUOTE_FIELD_STEP[key], key)}
              />
              {submitError && (
                <p className="font-sans text-body text-status-blocked" role="alert">
                  {submitError}
                </p>
              )}
            </>
          )}
        </Stack>
      </Card>

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-brand-2 border-t border-brand-steel bg-background py-brand-3">
        <Button type="button" variant="secondary" onClick={() => void saveAndLeave()} disabled={submitting || saveState.kind === "stopped"}>
          {t("saveLater")}
        </Button>
        <SaveIndicator state={saveState} />
        <div className="ml-auto flex gap-brand-2">
          {step > 1 && (
            <Button type="button" variant="secondary" onClick={() => goToStep((step - 1) as QuoteWizardStep)} disabled={submitting}>
              {t("back")}
            </Button>
          )}
          {step < 5 ? (
            <Button type="button" onClick={() => goToStep((step + 1) as QuoteWizardStep)}>
              {t("next")}
            </Button>
          ) : (
            <Button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={submitting || form.missingFields.length > 0 || saveState.kind === "stopped"}
            >
              {submitting ? tForm("submitting") : t("submit")}
            </Button>
          )}
        </div>
      </div>
    </Stack>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  const t = useTranslations("QuoteWizard");
  const time = state.kind === "saved" ? state.at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
  const text =
    state.kind === "saving"
      ? t("saving")
      : state.kind === "saved"
        ? t("savedAt", { time })
        : state.kind === "failed"
          ? t("saveFailed")
          : "";
  return (
    <span role="status" aria-live="polite" className="text-label font-medium uppercase tracking-[0.1em] text-brand-technical-graphite">
      {text}
    </span>
  );
}

function StoppedNotice({ reason }: { reason: Extract<SaveState, { kind: "stopped" }>["reason"] }) {
  const t = useTranslations("QuoteWizard");
  const router = useRouter();
  const text: Record<typeof reason, string> = {
    closed: t("stoppedClosed"),
    locked: t("stoppedLocked"),
    no_access: t("stoppedNoAccess"),
    conflict: t("stoppedConflict"),
    gone: t("stoppedGone"),
    invalid: t("stoppedInvalid"),
  };
  return (
    <div role="alert" className="flex flex-wrap items-center gap-brand-2 rounded-card border border-status-conditional/50 bg-status-conditional/5 p-brand-3">
      <Text className="font-medium">{text[reason]}</Text>
      {reason === "conflict" && (
        <Button type="button" variant="secondary" size="sm" onClick={() => window.location.reload()}>
          {t("reloadLatest")}
        </Button>
      )}
      {reason !== "conflict" && (
        <Button type="button" variant="secondary" size="sm" onClick={() => router.refresh()}>
          {t("refresh")}
        </Button>
      )}
    </div>
  );
}
