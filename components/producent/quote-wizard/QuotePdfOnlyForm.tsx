"use client";

import { type ChangeEvent, type FormEvent, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import type { PdfOnlyQuoteResult } from "@/components/producent/upload-quote-pdf";
import { Button, Card, InfoTip, Input, Label, Stack, Text, Textarea } from "@/components/ui";

const MAX_PDF_BYTES = 20 * 1024 * 1024;

export interface PdfOnlyOffer {
  notes?: string;
  variantLabel?: string;
}

type PdfError = Extract<PdfOnlyQuoteResult, { ok: false }>["errorCode"];

// Spec 0095 AC-23: oferta „sam PDF” na jednym ekranie (plik, notatka, przy projekcie własnym nazwa
// wariantu). Jedno kliknięcie wgrywa plik i wysyła ofertę. Nie ma tu szkicu ani autozapisu.
export function QuotePdfOnlyForm({
  requireVariant,
  variantReadOnly,
  initialVariantLabel,
  hasDraft,
  onBack,
  onSend,
}: {
  requireVariant: boolean;
  variantReadOnly: boolean;
  initialVariantLabel: string;
  hasDraft: boolean;
  onBack: () => void;
  onSend: (file: File, offer: PdfOnlyOffer, onProgress: (fraction: number) => void) => Promise<PdfOnlyQuoteResult>;
}) {
  const t = useTranslations("QuoteWizard");
  const tPdf = useTranslations("ProjectQuotePdfUploadStep");
  const tTips = useTranslations("QuoteTips");
  const tForm = useTranslations("QuoteForm");
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [notes, setNotes] = useState("");
  const [variantLabel, setVariantLabel] = useState(initialVariantLabel);
  const [error, setError] = useState<PdfError | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const sending = progress !== null;

  function errorText(code: PdfError): string {
    switch (code) {
      case "closed":
        return t("stoppedClosed");
      case "locked":
        return t("stoppedLocked");
      case "no_access":
        return t("stoppedNoAccess");
      case "variant_required":
        return t("variantRequired");
      case "variant_limit":
        return t("variantLimit");
      case "upload_failed":
      case "generic":
        return t("pdfUploadFailed");
      default:
        return tPdf(`errors.${code}`);
    }
  }

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0];
    event.target.value = "";
    if (!next) return;
    const problem: PdfError | null = !next.name.toLowerCase().endsWith(".pdf")
      ? "invalid_type"
      : next.size > MAX_PDF_BYTES
        ? "too_large"
        : null;
    setError(problem);
    setFile(problem ? null : next);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!file || sending) return;
    if (requireVariant && !variantLabel.trim()) {
      setError("variant_required");
      document.getElementById("quote-pdf-only-variant")?.focus();
      return;
    }
    setError(null);
    setProgress(0);
    const result = await onSend(
      file,
      { notes: notes.trim() || undefined, ...(requireVariant ? { variantLabel: variantLabel.trim() } : {}) },
      setProgress,
    );
    // Po sukcesie kreator pokazuje własny ekran „wysłana”.
    if (!result.ok) {
      setError(result.errorCode);
      setProgress(null);
    }
  }

  return (
    <Card as="section" padding="md" aria-labelledby="quote-pdf-only-heading">
      <form onSubmit={(event) => void handleSubmit(event)} noValidate>
        <Stack gap={4}>
          <h2 id="quote-pdf-only-heading" className="font-display text-h2 font-semibold text-brand-foundation-navy">
            {t("pdfHeading")}
          </h2>
          {requireVariant && (
            <Stack gap={1} className="w-full">
              <div className="flex items-center gap-brand-1">
                <Label htmlFor="quote-pdf-only-variant" required={!variantReadOnly}>
                  {tForm("variantLabel")}
                </Label>
                <InfoTip field={tForm("variantLabel")} text={tTips("variant")} fieldId="quote-pdf-only-variant" className="-my-1 shrink-0" />
              </div>
              <Input
                id="quote-pdf-only-variant"
                maxLength={60}
                required
                readOnly={variantReadOnly}
                disabled={sending}
                invalid={error === "variant_required"}
                value={variantLabel}
                onChange={(event) => setVariantLabel(event.target.value)}
              />
              <Text as="span" variant="label" tone="muted">
                {tForm("variantHint")}
              </Text>
            </Stack>
          )}
          <Stack gap={1} className="w-full">
            <div className="flex items-center gap-brand-1">
              <Label htmlFor="quote-pdf-only-file" required>
                {t("pdfFileLabel")}
              </Label>
              <InfoTip field={t("pdfFileLabel")} text={tTips("pdf")} fieldId="quote-pdf-only-file-row" className="-my-1 shrink-0" />
            </div>
            <div id="quote-pdf-only-file-row" className="flex flex-wrap items-center gap-brand-2">
              <input
                ref={inputRef}
                id="quote-pdf-only-file"
                type="file"
                accept="application/pdf"
                onChange={handleFile}
                className="sr-only"
                disabled={sending}
              />
              <Button type="button" variant="secondary" disabled={sending} onClick={() => inputRef.current?.click()}>
                <Upload className="size-4" aria-hidden="true" />
                {file ? tPdf("replaceFile") : tPdf("chooseFile")}
              </Button>
              <Text as="span" variant="label" tone="muted" className="min-w-0 flex-1 truncate">
                {file ? file.name : tPdf("hint")}
              </Text>
            </div>
          </Stack>
          <Stack gap={1} className="w-full">
            <Label htmlFor="quote-pdf-only-notes">{t("pdfNotesLabel")}</Label>
            <Textarea
              id="quote-pdf-only-notes"
              maxLength={5000}
              disabled={sending}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </Stack>
          {hasDraft && <Text tone="muted">{t("pdfDraftWarning")}</Text>}
          {error && (
            <p role="alert" className="font-sans text-body text-status-blocked">
              {errorText(error)}
            </p>
          )}
          {sending && (
            <progress className="h-2 w-full accent-brand-passage-blue" max={1} value={progress} aria-label={tPdf("uploading")} />
          )}
          <div className="flex flex-wrap items-center gap-brand-2">
            <Button type="button" variant="secondary" disabled={sending} onClick={onBack}>
              {t("pdfBack")}
            </Button>
            <Button type="submit" className="ml-auto" disabled={!file || sending}>
              {sending ? t("pdfSending", { percent: Math.round(progress * 100) }) : t("pdfSend")}
            </Button>
          </div>
        </Stack>
      </form>
    </Card>
  );
}
