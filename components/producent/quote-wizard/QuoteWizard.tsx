"use client";

import { type ChangeEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { ProjectQuotePdfUploadStep } from "@/components/producent/ProjectQuotePdfUploadStep";
import { sendPdfOnlyQuote, uploadQuotePdf } from "@/components/producent/upload-quote-pdf";
import { Button, Card, Heading, InfoTip, Label, Stack, Text } from "@/components/ui";
import type { QuoteFormInitialValues } from "@/lib/platform-quote-variants";
import { submitProjectQuote } from "@/lib/project-quote-actions";
import {
  formValuesToDraftPayload,
  missingFieldsForStep,
  QUOTE_FIELD_STEP,
  requiredQuoteFields,
  type QuoteDraftBaseState,
  type QuoteWizardStep,
} from "@/lib/quote-draft";
import {
  discardQuoteDraft,
  rebaseQuoteDraft,
  saveQuoteDraft,
  trackQuoteWizardEvent,
  type SaveQuoteDraftErrorCode,
} from "@/lib/quote-draft-actions";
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
import { DiscardDraftDialog } from "./DiscardDraftDialog";
import { QuotePdfOnlyForm, type PdfOnlyOffer } from "./QuotePdfOnlyForm";
import { QuoteStartChoice } from "./QuoteStartChoice";
import { QuoteStepBar } from "./QuoteStepBar";
import { QuoteSummaryCards } from "./QuoteSummaryCards";

const AUTOSAVE_DELAY_MS = 3000;
const RETRY_DELAY_MS = 10_000;

type SaveState =
  | { kind: "idle" }
  | { kind: "dirty" }
  | { kind: "saving" }
  | { kind: "saved"; at: Date }
  | { kind: "failed" }
  | { kind: "stopped"; reason: StopReason };

type StopReason = Exclude<SaveQuoteDraftErrorCode, "error">;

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
  // AC-11: czy oferta dla klucza szkicu zmieniła się od jego rozpoczęcia.
  draftBase: QuoteDraftBaseState;
  // AC-22: zacząć od wyboru „sam PDF” albo formularz.
  startWithChoice: boolean;
  // AC-27: plik aktualnej oferty pdf_only, który może przejść do wersji z formularza.
  basePdf: { quoteId: string; filename: string } | null;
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
  draftBase,
  startWithChoice,
  basePdf,
  backHref,
}: QuoteWizardProps) {
  const t = useTranslations("QuoteWizard");
  const tForm = useTranslations("QuoteForm");
  const tPdf = useTranslations("ProjectQuotePdfUploadStep");
  const tTips = useTranslations("QuoteTips");
  const router = useRouter();

  const [mode, setMode] = useState<"choice" | "pdf" | "form">(startWithChoice ? "choice" : "form");
  const [keepPdf, setKeepPdf] = useState(true);
  const [step, setStep] = useState<QuoteWizardStep>(initialStep);
  const [saveState, setSaveState] = useState<SaveState>({ kind: "idle" });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [submitted, setSubmitted] = useState<{ quoteId: string; filename: string | null; pdfError: string | null } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [baseState, setBaseState] = useState<QuoteDraftBaseState>(draftBase);
  const [rebasing, setRebasing] = useState(false);
  const [rebaseFailed, setRebaseFailed] = useState(false);
  const [hasDraft, setHasDraft] = useState(draftRevision !== null);
  const [discard, setDiscard] = useState({ open: false, busy: false, failed: false });

  // Stan autozapisu w refach, bo timery i ponowienia działają poza cyklem renderu.
  const revisionRef = useRef<number | null>(draftRevision);
  const valuesRef = useRef<QuoteFormValues>(initialValues);
  const stepRef = useRef<QuoteWizardStep>(initialStep);
  const dirtyRef = useRef(false);
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  // Zapis wstrzymany: po odmowie serwera, w czasie wysyłki albo odrzucania i dopóki producent nie
  // rozstrzygnie zmiany oferty (AC-11).
  const stoppedRef = useRef(draftBase !== "current");
  // Świadome wyjście (potwierdzone albo po udanej akcji): bez drugiego ostrzeżenia (AC-20).
  const leavingRef = useRef(false);
  const mountedRef = useRef(true);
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

  // AC-15, AC-21: koniec zapisywania, formularz tylko do odczytu. Przy konflikcie i uszkodzonym
  // szkicu wpisane dane istnieją tylko w tym oknie, więc wyjście dalej ostrzega (AC-20). Przy
  // pozostałych powodach nie ma dokąd ich zapisać.
  const stop = useCallback(
    (reason: StopReason) => {
      stoppedRef.current = true;
      dirtyRef.current = reason === "conflict" || reason === "invalid";
      clearTimers();
      setSaveState({ kind: "stopped", reason });
    },
    [clearTimers],
  );

  // Zapisuje bieżący stan. Zwraca true, gdy szkic jest zapisany (albo nie było czego zapisać).
  const flush = useCallback(async (): Promise<boolean> => {
    if (stoppedRef.current) return false;
    // Pętla, bo po jednym zapisie mógł już ruszyć następny; dwa równoległe dałyby fałszywy konflikt.
    while (inFlightRef.current) await inFlightRef.current;
    if (stoppedRef.current) return false;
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
      // Numer wersji zapamiętany nawet, gdy w trakcie zapisu ruszyło odrzucanie szkicu.
      if (result.ok) revisionRef.current = result.revision;
      if (stoppedRef.current) return false;
      if (result.ok) {
        setHasDraft(true);
        setSaveState(dirtyRef.current ? { kind: "dirty" } : { kind: "saved", at: new Date() });
        return true;
      }
      if (result.errorCode === "error") {
        dirtyRef.current = true;
        setSaveState({ kind: "failed" });
        if (mountedRef.current) retryRef.current = setTimeout(() => void flushRef.current(), RETRY_DELAY_MS);
        return false;
      }
      stop(result.errorCode);
      return false;
    })();
    inFlightRef.current = run;
    try {
      return await run;
    } finally {
      inFlightRef.current = null;
    }
  }, [clearTimers, link, requireVariant, stop, variantKey, variantReadOnly]);

  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  const form = useQuoteFormController({
    initialValues,
    requireVariant,
    disabled: submitting || discard.busy || saveState.kind === "stopped" || baseState !== "current",
    onChange: (values) => {
      valuesRef.current = values;
      leavingRef.current = false;
      if (stoppedRef.current) return;
      dirtyRef.current = true;
      setSaveState({ kind: "dirty" });
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => void flushRef.current(), AUTOSAVE_DELAY_MS);
    },
  });

  // AC-20: ostrzeżenie przy wyjściu z niezapisaną albo nieudanie zapisaną zmianą. Zamknięcie karty
  // i odświeżenie obsługuje beforeunload. Linki w panelu przechodzą bez przeładowania strony, więc
  // łapiemy ich kliknięcie wcześniej niż router (faza przechwytywania na dokumencie).
  const leaveConfirmText = t("leaveConfirm");
  useEffect(() => {
    mountedRef.current = true;
    const hasUnsavedWork = () => !leavingRef.current && (dirtyRef.current || inFlightRef.current !== null);
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (hasUnsavedWork()) event.preventDefault();
    }
    function onLinkClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute("download")) return;
      if (anchor.target && anchor.target !== "_self") return;
      const url = new URL(anchor.href, window.location.href);
      // Obcy adres przeładowuje stronę, więc ostrzeże beforeunload.
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      if (!hasUnsavedWork()) return;
      if (window.confirm(leaveConfirmText)) {
        leavingRef.current = true;
        return;
      }
      event.preventDefault();
      event.stopPropagation();
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onLinkClick, true);
    return () => {
      mountedRef.current = false;
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onLinkClick, true);
      clearTimers();
    };
  }, [clearTimers, leaveConfirmText]);

  // AC-28: otwarcie bez szkicu raz, każdy pokazany krok formularza osobno.
  const source = "projectRequestId" in link ? "project_request" : "bulk_product_inquiry";
  const startTrackedRef = useRef(false);
  useEffect(() => {
    if (startTrackedRef.current || draftRevision !== null) return;
    startTrackedRef.current = true;
    void trackQuoteWizardEvent({ source, isRevision }).catch(() => {});
  }, [draftRevision, isRevision, source]);
  const viewedStepRef = useRef<QuoteWizardStep | null>(null);
  useEffect(() => {
    if (mode !== "form") {
      viewedStepRef.current = null;
      return;
    }
    if (viewedStepRef.current === step) return;
    viewedStepRef.current = step;
    void trackQuoteWizardEvent({ source, isRevision, step }).catch(() => {});
  }, [isRevision, mode, source, step]);

  // AC-22: powrót do ekranu wyboru zapisuje szkic i zostawia go.
  async function backToChoice() {
    if (dirtyRef.current && !(await flush())) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("step");
    window.history.replaceState(null, "", url);
    setMode("choice");
  }

  // AC-23: wysyłka samego PDF. Autozapis stoi na czas wysyłki, bo oferta usuwa szkic o tym samym
  // kluczu i spóźniony zapis nie może go gonić.
  async function sendPdf(file: File, offer: PdfOnlyOffer, onProgress: (fraction: number) => void) {
    const wasStopped = stoppedRef.current;
    stoppedRef.current = true;
    clearTimers();
    while (inFlightRef.current) await inFlightRef.current;
    const result = await sendPdfOnlyQuote(link, file, { ...offer, draftVariantKey: variantKey }, onProgress);
    if (!result.ok) {
      stoppedRef.current = wasStopped;
      if (!wasStopped && dirtyRef.current) void flush();
      return result;
    }
    dirtyRef.current = false;
    leavingRef.current = true;
    setSubmitted({ quoteId: result.quoteId, filename: file.name, pdfError: null });
    return result;
  }

  function goToStep(next: QuoteWizardStep, focusKey?: QuoteFormFieldKey) {
    setStep(next);
    stepRef.current = next;
    const url = new URL(window.location.href);
    url.searchParams.set("step", String(next));
    window.history.replaceState(null, "", url);
    // AC-7: zapis przy każdej zmianie kroku (zapamiętuje też ostatni krok), tylko gdy szkic już jest.
    if (!stoppedRef.current && (dirtyRef.current || revisionRef.current !== null)) {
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
    // Bez żadnej zmiany szkic nie powstaje (AC-7), więc nie ma czego potwierdzać.
    if (ok) router.push(revisionRef.current === null ? backHref : `${backHref}?draft=saved`);
  }

  async function handleSubmit() {
    if (form.missingFields.length > 0 || submitting || stoppedRef.current) return;
    setSubmitError(null);
    setSubmitting(true);
    // AC-7: wysłanie najpierw anuluje oczekujące i ponawiane zapisy.
    clearTimers();
    // AC-21: ostatni zapis przed wysyłką wykrywa szkic zmieniony, wysłany albo odrzucony w innym
    // oknie, zanim ta karta po cichu zastąpiłaby nowszą ofertę.
    if (dirtyRef.current || revisionRef.current !== null || inFlightRef.current) {
      dirtyRef.current = true;
      if (!(await flush())) {
        setSubmitting(false);
        if (!stoppedRef.current) setSubmitError(t("submitNotSaved"));
        return;
      }
    }
    clearTimers();
    stoppedRef.current = true;
    // AC-27: bez nowego pliku PDF poprzedniej wersji przechodzi do nowej jako kopia.
    const keptPdf = !file && keepPdf ? basePdf : null;
    let result: Awaited<ReturnType<typeof submitProjectQuote>>;
    try {
      result = await submitProjectQuote({
        ...link,
        ...quoteValuesToSubmitFields(valuesRef.current, requireVariant),
        fromDraft: true,
        draftVariantKey: variantKey,
        ...(keptPdf ? { keepPdfFromQuoteId: keptPdf.quoteId } : {}),
      });
    } catch {
      result = { ok: false };
    }
    if (!result.ok || !result.quoteId) {
      stoppedRef.current = false;
      setSubmitting(false);
      setSubmitError(result.error ?? tForm("genericError"));
      // AC-15: gdy powodem jest zamknięcie albo blokada, ponowny zapis szkicu przełączy kreator.
      if (revisionRef.current !== null) {
        dirtyRef.current = true;
        void flush();
      }
      return;
    }
    dirtyRef.current = false;
    let pdfError: string | null = null;
    let filename: string | null = keptPdf?.filename ?? null;
    if (file) {
      const upload = await uploadQuotePdf(result.quoteId, file);
      if (upload.ok) filename = file.name;
      else pdfError = tPdf(`errors.${upload.errorCode}`);
    }
    setSubmitted({ quoteId: result.quoteId, filename, pdfError });
    setSubmitting(false);
  }

  // AC-11: "continue" zostawia wpisane dane i odblokowuje formularz, "restart" nadpisuje szkic
  // aktualną ofertą i wczytuje stronę od nowa.
  async function rebase(mode: "continue" | "restart") {
    if (revisionRef.current === null || rebasing) return;
    setRebasing(true);
    setRebaseFailed(false);
    let result: Awaited<ReturnType<typeof rebaseQuoteDraft>>;
    try {
      result = await rebaseQuoteDraft({ ...link, variantKey, mode, knownRevision: revisionRef.current });
    } catch {
      result = { ok: false, errorCode: "error" };
    }
    if (result.ok && mode === "restart") {
      leavingRef.current = true;
      const url = new URL(window.location.href);
      url.searchParams.delete("step");
      window.location.assign(url);
      return;
    }
    setRebasing(false);
    if (result.ok) {
      revisionRef.current = result.revision;
      stoppedRef.current = false;
      setBaseState("current");
      return;
    }
    if (result.errorCode === "error") setRebaseFailed(true);
    else if (result.errorCode === "no_active_version") setBaseState("withdrawn");
    else {
      setBaseState("current");
      stop(result.errorCode);
    }
  }

  // AC-13: najpierw anulowanie zapisów w przeglądarce, żeby spóźniony autozapis nie gonił usunięcia.
  async function confirmDiscard() {
    const wasStopped = stoppedRef.current;
    setDiscard({ open: true, busy: true, failed: false });
    stoppedRef.current = true;
    clearTimers();
    while (inFlightRef.current) await inFlightRef.current;
    let ok = false;
    try {
      ok = (await discardQuoteDraft({ ...link, variantKey })).ok;
    } catch {
      ok = false;
    }
    if (ok) {
      leavingRef.current = true;
      router.push(`${backHref}?draft=discarded`);
      return;
    }
    stoppedRef.current = wasStopped;
    setDiscard({ open: true, busy: false, failed: true });
    // Zapis mógł zostać przerwany w pół drogi, więc szkic zapisujemy od razu jeszcze raz.
    if (!wasStopped && (dirtyRef.current || revisionRef.current !== null)) {
      dirtyRef.current = true;
      void flush();
    }
  }

  function reloadPage() {
    leavingRef.current = true;
    window.location.reload();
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
  const requiredFields = requiredQuoteFields(form.values, requireVariant);
  const readOnly = saveState.kind === "stopped" || baseState !== "current";
  const openDiscard = () => setDiscard({ open: true, busy: false, failed: false });
  const pdfName = file?.name ?? (keepPdf ? basePdf?.filename : undefined) ?? null;

  if (mode === "choice") {
    return (
      <QuoteStartChoice
        onPdf={() => setMode("pdf")}
        onForm={() => {
          setMode("form");
          goToStep(stepRef.current);
        }}
      />
    );
  }
  if (mode === "pdf") {
    return (
      <QuotePdfOnlyForm
        requireVariant={requireVariant}
        variantReadOnly={variantReadOnly}
        initialVariantLabel={form.values.variantLabel}
        hasDraft={hasDraft}
        onBack={() => setMode("choice")}
        onSend={sendPdf}
      />
    );
  }

  return (
    <Stack gap={4}>
      <QuoteStepBar
        step={step}
        errors={form.errors}
        requiredDone={requiredFields.filter((key) => !form.errors[key]).length}
        requiredTotal={requiredFields.length}
        onSelect={(next) => goToStep(next)}
      />

      {saveState.kind === "stopped" && <StoppedNotice reason={saveState.reason} onReload={reloadPage} />}

      {saveState.kind !== "stopped" && baseState === "changed" && (
        <Notice text={t("baseChanged")} hint={t("baseChangedHint")}>
          <Button type="button" size="sm" disabled={rebasing} onClick={() => void rebase("continue")}>
            {t("continueDraft")}
          </Button>
          <Button type="button" variant="secondary" size="sm" disabled={rebasing} onClick={() => void rebase("restart")}>
            {t("restartDraft")}
          </Button>
          {rebaseFailed && (
            <p role="alert" className="font-sans text-body text-status-blocked">
              {t("rebaseFailed")}
            </p>
          )}
        </Notice>
      )}
      {saveState.kind !== "stopped" && baseState === "withdrawn" && (
        <Notice text={t("baseWithdrawn")}>
          <Button type="button" size="sm" onClick={openDiscard}>
            {t("discard")}
          </Button>
        </Notice>
      )}

      <Card as="section" padding="md" aria-labelledby="quote-wizard-step-heading">
        <Stack gap={4}>
          <h2 id="quote-wizard-step-heading" tabIndex={-1} className="font-display text-h2 font-semibold text-brand-foundation-navy outline-none">
            {stepTitle}
          </h2>
          {step === 1 && isRevision && <Text tone="muted">{tForm("revisionIntro")}</Text>}
          {stepMissing.length > 0 && (
            <QuoteMissingList form={form} fields={stepMissing} heading={t("missingInStep")} tone="info" />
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
              <QuoteSummaryCards form={form} onEdit={(target, key) => goToStep(target, key)} />
              <QuoteNotesField form={form} />
              <Stack gap={1} className="w-full">
                <div className="flex items-center gap-brand-1">
                  <Label htmlFor="quote-pdf-file">{tPdf("label")}</Label>
                  <InfoTip field={tPdf("label")} text={tTips("pdf")} fieldId="quote-pdf-file-row" className="-my-1 shrink-0" />
                </div>
                <div id="quote-pdf-file-row" className="flex flex-wrap items-center gap-brand-2">
                  <input
                    ref={fileInputRef}
                    id="quote-pdf-file"
                    type="file"
                    accept="application/pdf"
                    onChange={handleFileChange}
                    className="sr-only"
                    disabled={submitting || readOnly}
                  />
                  <Button type="button" variant="secondary" size="sm" disabled={submitting || readOnly} onClick={() => fileInputRef.current?.click()}>
                    <Upload className="size-4" aria-hidden="true" />
                    {pdfName ? tPdf("replaceFile") : tPdf("chooseFile")}
                  </Button>
                  <Text as="span" variant="label" tone="muted" className="min-w-0 flex-1 truncate">
                    {pdfName ?? tPdf("hint")}
                  </Text>
                  {pdfName && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={submitting || readOnly}
                      onClick={() => {
                        setFile(null);
                        setKeepPdf(false);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                    >
                      {t("removeFile")}
                    </Button>
                  )}
                  {basePdf && (file || !keepPdf) && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={submitting || readOnly}
                      onClick={() => {
                        setFile(null);
                        setKeepPdf(true);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                    >
                      {t("restoreFile")}
                    </Button>
                  )}
                </div>
                {basePdf && keepPdf && !file && (
                  <Text as="span" variant="label" tone="muted">
                    {t("currentPdfKept")}
                  </Text>
                )}
                <Text as="span" variant="label" tone="muted">
                  {t("pdfNotInDraft")}
                </Text>
              </Stack>
              <QuoteMissingList
                form={form}
                fields={form.missingFields}
                heading={t("missingBeforeSubmit")}
                tone="info"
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

      {hasDraft && saveState.kind !== "stopped" && baseState !== "withdrawn" && (
        <button
          type="button"
          onClick={openDiscard}
          disabled={submitting}
          className="focus-ring w-fit rounded-data text-body text-brand-technical-graphite underline underline-offset-4 hover:text-brand-foundation-navy disabled:opacity-50"
        >
          {t("discard")}
        </button>
      )}

      <DiscardDraftDialog
        open={discard.open}
        busy={discard.busy}
        error={discard.failed ? t("discardFailed") : null}
        onCancel={() => setDiscard({ open: false, busy: false, failed: false })}
        onConfirm={() => void confirmDiscard()}
      />

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-brand-2 border-t border-brand-steel bg-background py-brand-3">
        <Button type="button" variant="secondary" onClick={() => void saveAndLeave()} disabled={submitting || readOnly}>
          {t("saveLater")}
        </Button>
        <SaveIndicator state={saveState} />
        {step === 1 && !readOnly && (
          <button
            type="button"
            onClick={() => void backToChoice()}
            disabled={submitting}
            className="focus-ring rounded-data text-body text-brand-passage-blue underline underline-offset-4 disabled:opacity-50"
          >
            {t("preferPdf")}
          </button>
        )}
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
              disabled={submitting || form.missingFields.length > 0 || readOnly}
              // Nieaktywny przycisk wysyłki ma być wyraźnie szary, nie przygaszony pomarańczowy.
              className="disabled:bg-brand-steel disabled:text-brand-technical-graphite disabled:opacity-100"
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

function StoppedNotice({ reason, onReload }: { reason: StopReason; onReload: () => void }) {
  const t = useTranslations("QuoteWizard");
  const text: Record<StopReason, string> = {
    closed: t("stoppedClosed"),
    locked: t("stoppedLocked"),
    no_access: t("stoppedNoAccess"),
    conflict: t("stoppedConflict"),
    gone: t("stoppedGone"),
    invalid: t("stoppedInvalid"),
  };
  // Pełne przeładowanie, bo odświeżenie samych danych zostawiłoby kreator w trybie tylko do odczytu.
  return (
    <Notice text={text[reason]}>
      <Button type="button" variant="secondary" size="sm" onClick={onReload}>
        {reason === "conflict" ? t("reloadLatest") : t("refresh")}
      </Button>
    </Notice>
  );
}

function Notice({ text, hint, children }: { text: string; hint?: string; children: ReactNode }) {
  return (
    <div role="alert" className="flex flex-col gap-brand-2 rounded-card border border-status-conditional/50 bg-status-conditional/5 p-brand-3">
      <Text className="font-medium">{text}</Text>
      {hint && <Text tone="muted">{hint}</Text>}
      <div className="flex flex-wrap items-center gap-brand-2">{children}</div>
    </div>
  );
}
