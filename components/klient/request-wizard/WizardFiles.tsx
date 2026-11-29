"use client";

import { AlertTriangle, FileText, Trash2, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import type { InquiryAttachmentLabels } from "@/components/inquiry-attachments/labels";
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_CAPTION_MAX_LENGTH,
  ATTACHMENT_LABELS,
  ATTACHMENT_MAX_ACTIVE_FILES,
  ATTACHMENT_MAX_FILE_BYTES,
  formatAttachmentSize,
  type AttachmentLabel,
} from "@/lib/inquiry-attachment-specs";

export interface WizardFile {
  key: string;
  file: File;
  label: AttachmentLabel | "";
  caption: string;
}

interface WizardFilesProps {
  idPrefix: string;
  files: WizardFile[];
  onChange: (files: WizardFile[]) => void;
  // Nazwy plików wybranych przed odświeżeniem strony (same pliki nie przeżywają odświeżenia).
  missingNames: string[];
  onDismissMissing: () => void;
  labels: InquiryAttachmentLabels;
}

let fileCounter = 0;

// Spec 0092 AC-10: pliki pozycji albo wspólne, każdy z opcjonalną etykietą i dopiskiem do 200
// znaków, najwyżej 10. Do wysłania żyją tylko w pamięci strony; wgrywanie idzie po wysyłce (0085).
export function WizardFiles({ idPrefix, files, onChange, missingNames, onDismissMissing, labels }: WizardFilesProps) {
  const t = useTranslations("RequestWizard");
  const inputRef = useRef<HTMLInputElement>(null);
  const full = files.length >= ATTACHMENT_MAX_ACTIVE_FILES;
  const stillMissing = missingNames.filter((name) => !files.some((item) => item.file.name === name));

  function add(list: FileList | null) {
    if (!list) return;
    const room = ATTACHMENT_MAX_ACTIVE_FILES - files.length;
    const picked = Array.from(list)
      .slice(0, Math.max(0, room))
      .map((file) => ({ key: `f-${++fileCounter}`, file, label: "" as const, caption: "" }));
    onChange([...files, ...picked]);
    if (inputRef.current) inputRef.current.value = "";
  }

  function update(key: string, patch: Partial<WizardFile>) {
    onChange(files.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  return (
    <div className="flex flex-col gap-brand-2">
      {stillMissing.length > 0 && (
        <div className="flex items-start gap-brand-2 rounded-data bg-brand-v5-amber/15 px-brand-3 py-brand-2 text-data text-brand-v5-ink">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="flex-1">
            {t("filesReaddHint", { names: stillMissing.join(", ") })}{" "}
            <button type="button" onClick={onDismissMissing} className="focus-ring rounded-data font-semibold underline underline-offset-2">
              {t("filesReaddDismiss")}
            </button>
          </p>
        </div>
      )}

      {files.length > 0 && (
        <ul className="flex flex-col divide-y divide-brand-v5-line rounded-v5-card border border-brand-v5-line">
          {files.map((item) => {
            const tooLarge = item.file.size > ATTACHMENT_MAX_FILE_BYTES;
            return (
              <li key={item.key} className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-start gap-brand-2 p-brand-2 sm:p-brand-3">
                <span className="flex size-9 items-center justify-center rounded-data bg-brand-v5-line/50 text-brand-v5-muted">
                  <FileText className="size-4" aria-hidden="true" />
                </span>
                <div className="flex min-w-0 flex-col gap-brand-1">
                  <div>
                    <p className="text-body font-semibold break-words text-brand-v5-ink">{item.file.name}</p>
                    <p className={`text-data tabular-nums ${tooLarge ? "font-semibold text-status-blocked" : "text-brand-v5-muted"}`}>
                      {tooLarge ? labels.errors.too_large : formatAttachmentSize(item.file.size)}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-brand-1 sm:grid-cols-[10rem_minmax(0,1fr)]">
                    <select
                      aria-label={t("fileLabelAria", { name: item.file.name })}
                      value={item.label}
                      onChange={(event) => update(item.key, { label: event.target.value as AttachmentLabel | "" })}
                      className="focus-ring h-10 rounded-data border border-brand-v5-line bg-brand-v5-surface px-brand-2 text-data text-brand-v5-ink"
                    >
                      <option value="">{t("fileLabelNone")}</option>
                      {ATTACHMENT_LABELS.map((value) => (
                        <option key={value} value={value}>
                          {labels.fileLabel[value]}
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label={t("fileCaptionAria", { name: item.file.name })}
                      value={item.caption}
                      maxLength={ATTACHMENT_CAPTION_MAX_LENGTH}
                      placeholder={t("fileCaptionPlaceholder")}
                      onChange={(event) => update(item.key, { caption: event.target.value })}
                      className="focus-ring h-10 min-w-0 rounded-data border border-brand-v5-line bg-brand-v5-surface px-brand-2 text-data text-brand-v5-ink placeholder:text-brand-v5-muted/70"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onChange(files.filter((other) => other.key !== item.key))}
                  aria-label={t("fileRemoveAria", { name: item.file.name })}
                  className="focus-ring flex size-9 items-center justify-center rounded-data text-brand-v5-muted hover:bg-brand-v5-line/50 hover:text-brand-v5-ink"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <input
        ref={inputRef}
        id={`${idPrefix}-files`}
        type="file"
        multiple
        accept={ATTACHMENT_ACCEPT}
        className="peer sr-only"
        disabled={full}
        onChange={(event) => add(event.target.files)}
      />
      <label
        htmlFor={`${idPrefix}-files`}
        className={`flex items-center gap-brand-2 rounded-v5-card border-[1.5px] border-dashed border-brand-v5-line p-brand-3 transition-colors ${
          full ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-brand-v5-ink"
        } peer-focus-visible:border-solid peer-focus-visible:border-brand-v5-ink peer-focus-visible:bg-brand-v5-line/30`}
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-v5-line/50 text-brand-v5-ink">
          <Upload className="size-5" aria-hidden="true" />
        </span>
        <span className="flex flex-col">
          <span className="text-body font-semibold text-brand-v5-ink">{full ? t("filesFull") : t("filesAdd")}</span>
          <span className="text-data text-brand-v5-muted tabular-nums">
            {t("filesHint", { count: files.length, max: ATTACHMENT_MAX_ACTIVE_FILES })}
          </span>
        </span>
      </label>
    </div>
  );
}
