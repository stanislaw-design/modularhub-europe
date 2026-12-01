"use client";

import { type ChangeEvent, useRef, useState, useTransition } from "react";
import { Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { ProjectQuotePdfUploadStep } from "@/components/producent/ProjectQuotePdfUploadStep";
import { Button, Card, Heading, Label, Stack, Text } from "@/components/ui";
import type { QuoteFormInitialValues } from "@/lib/platform-quote-variants";
import { submitProjectQuote } from "@/lib/project-quote-actions";
import { emptyQuoteFormValues } from "@/lib/quote-draft";
import {
  QuoteLogisticsFields,
  QuoteMissingList,
  QuotePriceFields,
  QuoteScopeFields,
  QuoteTermsFields,
  QuoteVariantField,
  quoteValuesToSubmitFields,
  useQuoteFormController,
} from "./quote-wizard/quote-fields";
import { uploadQuotePdf } from "./upload-quote-pdf";

// Dokładnie jedno z dwojga: zapytanie wolne z tablicy albo zapytanie o produkt producenta (AC-21).
// Spec 0077: `requireVariant` włącza obowiązkowe pole nazwy wariantu (projekt własny ModularHub),
// `initialValues` wypełnia formularz danymi istniejącego wariantu przy poprawianiu.
export type QuoteFormProps = {
  isRevision: boolean;
  onSubmitted?: () => void;
  requireVariant?: boolean;
  initialValues?: QuoteFormInitialValues;
} & (
  | { projectRequestId: string; bulkProductInquiryId?: undefined }
  | { bulkProductInquiryId: string; projectRequestId?: undefined }
);

// Formularz oferty w oknie (spec 0070 AC-11): cena, zakres, logistyka, warunki i opcjonalny PDF.
// Pola i walidacja są wspólne z kreatorem krok po kroku (quote-wizard/quote-fields.tsx). PDF
// (spec 0063 AC-11) jest wgrywany dopiero po tym, jak submitProjectQuote zwróci quoteId; gdy
// samo wgranie się nie powiedzie, oferta zostaje zapisana, a ProjectQuotePdfUploadStep pozwala
// ponowić. Zastępowany przez kreator (spec 0095), usuwany razem z QuoteFormModal.
export function QuoteForm({
  projectRequestId,
  bulkProductInquiryId,
  isRevision,
  onSubmitted,
  requireVariant = false,
  initialValues,
}: QuoteFormProps) {
  const t = useTranslations("QuoteForm");
  const tPdf = useTranslations("ProjectQuotePdfUploadStep");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();
  const form = useQuoteFormController({
    initialValues: initialValues ?? emptyQuoteFormValues(),
    requireVariant,
    disabled: isPending,
  });
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [quoteId, setQuoteId] = useState<string | null>(null);
  const [uploadedFilename, setUploadedFilename] = useState<string | null>(null);
  const canSubmit = form.missingFields.length === 0;

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    setFile(files && files.length > 0 ? files[0]! : null);
  }

  function handleSubmit() {
    if (!canSubmit) return;
    setError(null);
    setPdfError(null);
    startTransition(async () => {
      const result = await submitProjectQuote({
        ...(projectRequestId ? { projectRequestId } : { bulkProductInquiryId }),
        ...quoteValuesToSubmitFields(form.values, requireVariant),
      });
      if (!result.ok) {
        setError(result.error ?? t("genericError"));
        return;
      }
      setQuoteId(result.quoteId ?? null);

      if (result.quoteId && file) {
        const uploadResult = await uploadQuotePdf(result.quoteId, file);
        if (!uploadResult.ok) {
          setPdfError(tPdf(`errors.${uploadResult.errorCode}`));
        } else {
          setUploadedFilename(file.name);
        }
      }

      setSubmitted(true);
      onSubmitted?.();
    });
  }

  if (submitted) {
    return (
      <Card as="div" padding="md">
        <Stack gap={3} align="start">
          <Text className="font-medium text-status-approved">{t("submittedMessage")}</Text>
          {pdfError && (
            <p className="font-sans text-body text-status-blocked" role="alert">
              {pdfError}
            </p>
          )}
          {quoteId && <ProjectQuotePdfUploadStep quoteId={quoteId} initialFilename={uploadedFilename} />}
        </Stack>
      </Card>
    );
  }

  return (
    <Card as="div" padding="md">
      <Stack gap={4}>
        <Stack gap={1}>
          <Heading level="h3">{t("heading")}</Heading>
          <Text tone="muted">{isRevision ? t("revisionIntro") : t("intro")}</Text>
        </Stack>

        <QuoteVariantField form={form} />
        <QuotePriceFields form={form} />
        <QuoteScopeFields form={form} />
        <QuoteLogisticsFields form={form} />
        <QuoteTermsFields form={form} withNotes />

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
              disabled={isPending}
            />
            <Button type="button" variant="secondary" size="sm" disabled={isPending} onClick={() => fileInputRef.current?.click()}>
              <Upload className="size-4" aria-hidden="true" />
              {file ? tPdf("replaceFile") : tPdf("chooseFile")}
            </Button>
            <Text as="span" variant="label" tone="muted" className="min-w-0 flex-1 truncate">
              {file ? file.name : tPdf("hint")}
            </Text>
          </div>
        </Stack>

        <QuoteMissingList form={form} fields={form.missingFields} heading={t("missingHeading")} />
        {error && (
          <p className="font-sans text-body text-status-blocked" role="alert">
            {error}
          </p>
        )}
        <Button type="button" onClick={handleSubmit} disabled={isPending || !canSubmit} className="w-full">
          {isPending ? t("submitting") : isRevision ? t("submitRevision") : t("submitQuote")}
        </Button>
      </Stack>
    </Card>
  );
}
