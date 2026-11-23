"use client";

import { CheckCircle2, ImagePlus, Loader2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { type FormEvent, useId, useRef, useState, useTransition } from "react";
import { Button, Input, Label, Select, Textarea } from "@/components/ui";
import { clearRecentErrorId, getRecentErrorId } from "@/lib/observability/errors";
import { declaredMimeType, putFileToSignedUrl } from "@/lib/storage/direct-upload-client";
import {
  confirmSupportAttachment,
  createSupportTicket,
  requestSupportAttachmentUpload,
} from "@/lib/support-ticket-actions";
import {
  CATEGORIES_BY_ACTOR,
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  SCREENSHOT_MAX_BYTES,
  SCREENSHOT_MAX_COUNT,
  SCREENSHOT_MIME_TYPES,
  type SupportActorKind,
  type SupportCategory,
} from "@/lib/support-ticket-specs";

interface SupportTicketFormProps {
  actorKind: SupportActorKind;
  locale: string;
  phone: string;
  // Sanityzowana ścieżka z parametru `from` (i tak oczyszczana ponownie na serwerze).
  from?: string;
  errorId?: string;
  surface?: "v3" | "v5";
}

type FieldKey = "category" | "description" | "email";
type FieldErrorCode = "required" | "invalid" | "too_short" | "too_long";

interface Screenshot {
  id: string;
  file: File;
  status: "waiting" | "uploading" | "done" | "failed";
}

interface Submitted {
  ticketId: string;
  reference: string;
}

// Formularz „Zgłoś problem” (spec 0087 AC-17 do AC-21). Ten sam komponent w panelu producenta,
// panelu inwestora i na publicznej /help (gość: e mail, tylko kategorie login/other, bez zrzutów).
// Kontekst (strona, identyfikator błędu, przeglądarka, rola) dokleja serwer i ten komponent sam.
export function SupportTicketForm({ actorKind, locale, phone, from, errorId, surface = "v3" }: SupportTicketFormProps) {
  const t = useTranslations("SupportTicketForm");
  const categoriesT = useTranslations("SupportCategories");
  const formId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState<SupportCategory | null>(null);
  const [description, setDescription] = useState("");
  const [email, setEmail] = useState("");
  // Pułapka czytana prosto z pola przy wysłaniu (bez stanu React): bot, który wpisuje wartość
  // bez zdarzeń klawiatury, i tak zostanie złapany.
  const websiteRef = useRef<HTMLInputElement>(null);
  const [screenshots, setScreenshots] = useState<Screenshot[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, FieldErrorCode>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<Submitted | null>(null);
  const [isPending, startTransition] = useTransition();

  const allowsScreenshots = actorKind !== "guest";
  const categoryOptions = CATEGORIES_BY_ACTOR[actorKind].map((value) => ({ value, label: categoriesT(value) }));

  function fieldErrorText(field: FieldKey, code: FieldErrorCode | undefined): string | null {
    if (!code) return null;
    if (field === "description" && code === "too_short") return t("errors.descriptionTooShort", { min: DESCRIPTION_MIN });
    if (field === "description" && code === "too_long") return t("errors.descriptionTooLong", { max: DESCRIPTION_MAX });
    if (field === "email" && code === "invalid") return t("errors.emailInvalid");
    if (field === "category") return t("errors.categoryRequired");
    if (field === "email") return t("errors.emailRequired");
    return t("errors.descriptionRequired");
  }

  function addFiles(list: FileList | null) {
    setFileError(null);
    if (!list) return;
    const next = [...screenshots];
    for (const file of Array.from(list)) {
      if (next.length >= SCREENSHOT_MAX_COUNT) {
        setFileError(t("errors.tooManyScreenshots", { max: SCREENSHOT_MAX_COUNT }));
        break;
      }
      if (!(SCREENSHOT_MIME_TYPES as readonly string[]).includes(declaredMimeType(file))) {
        setFileError(t("errors.screenshotType"));
        continue;
      }
      if (file.size > SCREENSHOT_MAX_BYTES) {
        setFileError(t("errors.screenshotTooLarge"));
        continue;
      }
      next.push({ id: `${file.name}-${file.size}-${file.lastModified}`, file, status: "waiting" });
    }
    setScreenshots(next);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function uploadOne(ticketId: string, shot: Screenshot): Promise<boolean> {
    const mimeType = declaredMimeType(shot.file);
    const request = await requestSupportAttachmentUpload(ticketId, {
      fileName: shot.file.name,
      mimeType,
      size: shot.file.size,
    });
    if (!request.ok) return false;
    const put = await putFileToSignedUrl(request.uploadUrl, shot.file, request.mimeType);
    if (!put.ok) return false;
    const confirmed = await confirmSupportAttachment(request.intentId);
    return confirmed.ok;
  }

  async function uploadPending(ticketId: string, list: Screenshot[]) {
    for (const shot of list) {
      if (shot.status === "done") continue;
      setScreenshots((current) => current.map((s) => (s.id === shot.id ? { ...s, status: "uploading" } : s)));
      const ok = await uploadOne(ticketId, shot);
      setScreenshots((current) => current.map((s) => (s.id === shot.id ? { ...s, status: ok ? "done" : "failed" } : s)));
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);
    startTransition(async () => {
      const result = await createSupportTicket({
        category: category ?? "",
        description,
        from,
        // Z adresu albo ostatni świeży błąd tej karty (AC-18); pamięć modułu istnieje tylko w przeglądarce.
        errorId: errorId ?? getRecentErrorId(),
        email: actorKind === "guest" ? email : undefined,
        website: websiteRef.current?.value ?? "",
        locale,
        plannedScreenshots: screenshots.length,
      });
      if (!result.ok) {
        if (result.errorCode === "invalid") setFieldErrors(result.fieldErrors ?? {});
        else if (result.errorCode === "rate_limited") setFormError(t("errors.rateLimited", { phone }));
        else setFormError(t("errors.generic", { phone }));
        return;
      }
      clearRecentErrorId();
      setSubmitted({ ticketId: result.ticketId, reference: result.reference });
      if (allowsScreenshots && screenshots.length > 0) await uploadPending(result.ticketId, screenshots);
    });
  }

  function retryUploads() {
    if (!submitted) return;
    startTransition(async () => {
      await uploadPending(submitted.ticketId, screenshots);
    });
  }

  const ink = surface === "v5" ? "text-brand-v5-ink" : "text-brand-foundation-navy";
  const muted = surface === "v5" ? "text-brand-v5-muted" : "text-brand-technical-graphite";
  const line = surface === "v5" ? "border-brand-v5-line" : "border-brand-steel";

  if (submitted) {
    const failed = screenshots.filter((s) => s.status === "failed").length;
    const uploading = screenshots.some((s) => s.status === "uploading" || s.status === "waiting");
    return (
      <div role="status" className="flex flex-col gap-brand-2">
        <p className={`flex items-center gap-2 text-body font-semibold ${ink}`}>
          <CheckCircle2 className="size-5 shrink-0 text-status-approved" aria-hidden="true" />
          {t("success.heading", { reference: submitted.reference })}
        </p>
        <p className={`text-body ${muted}`}>{t("success.body", { phone })}</p>
        {uploading && (
          <p className={`flex items-center gap-2 text-data ${muted}`}>
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            {t("success.uploading")}
          </p>
        )}
        {!uploading && failed > 0 && (
          <div className="flex flex-col items-start gap-brand-1">
            <p role="alert" className="text-data text-status-blocked">
              {t("success.screenshotFailed", { count: failed })}
            </p>
            <Button type="button" variant="secondary" surface={surface} onClick={retryUploads} disabled={isPending}>
              {t("success.retryUpload")}
            </Button>
          </div>
        )}
      </div>
    );
  }

  const describedError = (field: FieldKey) => (fieldErrors[field] ? `${formId}-${field}-error` : undefined);

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-brand-3">
      <p className={`text-data ${muted}`}>{t("contextNote")}</p>

      {/* Pułapka na boty: niewidoczna dla ludzi i czytników ekranu. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={`${formId}-website`}>Website</label>
        <input
          id={`${formId}-website`}
          name="website"
          tabIndex={-1}
          autoComplete="off"
          ref={websiteRef}
          defaultValue=""
        />
      </div>

      {actorKind === "guest" && (
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${formId}-email`} required surface={surface}>
            {t("emailLabel")}
          </Label>
          <Input
            id={`${formId}-email`}
            type="email"
            autoComplete="email"
            surface={surface}
            value={email}
            invalid={Boolean(fieldErrors.email)}
            aria-describedby={describedError("email")}
            onChange={(e) => setEmail(e.target.value)}
          />
          {fieldErrors.email && (
            <p id={`${formId}-email-error`} role="alert" className="text-data text-status-blocked">
              {fieldErrorText("email", fieldErrors.email)}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-col gap-1">
        <span id={`${formId}-category-label`} className={`text-label font-medium uppercase tracking-[0.1em] ${muted}`}>
          {t("categoryLabel")}
          <span className="text-status-blocked" aria-hidden="true">
            {" "}
            *
          </span>
        </span>
        <Select
          aria-labelledby={`${formId}-category-label`}
          value={category}
          onChange={setCategory}
          placeholder={t("categoryPlaceholder")}
          invalid={Boolean(fieldErrors.category)}
          surface={surface}
          options={categoryOptions}
        />
        {fieldErrors.category && (
          <p role="alert" className="text-data text-status-blocked">
            {fieldErrorText("category", fieldErrors.category)}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <Label htmlFor={`${formId}-description`} required surface={surface}>
          {t("descriptionLabel")}
        </Label>
        <Textarea
          id={`${formId}-description`}
          rows={6}
          maxLength={DESCRIPTION_MAX}
          surface={surface}
          value={description}
          invalid={Boolean(fieldErrors.description)}
          aria-describedby={[`${formId}-description-hint`, describedError("description")].filter(Boolean).join(" ")}
          onChange={(e) => setDescription(e.target.value)}
        />
        <p id={`${formId}-description-hint`} className={`text-data ${muted}`}>
          {t("descriptionHint")}
        </p>
        {fieldErrors.description && (
          <p id={`${formId}-description-error`} role="alert" className="text-data text-status-blocked">
            {fieldErrorText("description", fieldErrors.description)}
          </p>
        )}
      </div>

      {allowsScreenshots && (
        <div className="flex flex-col gap-1">
          <span className={`text-label font-medium uppercase tracking-[0.1em] ${muted}`}>{t("screenshotsLabel")}</span>
          <p className={`text-data ${muted}`}>{t("screenshotsHint", { max: SCREENSHOT_MAX_COUNT })}</p>
          {screenshots.length > 0 && (
            <ul className="flex flex-col gap-1">
              {screenshots.map((shot) => (
                <li key={shot.id} className={`flex items-center justify-between gap-2 rounded-data border ${line} px-brand-2 py-1`}>
                  <span className={`truncate text-data ${ink}`}>{shot.file.name}</span>
                  <button
                    type="button"
                    onClick={() => setScreenshots((current) => current.filter((s) => s.id !== shot.id))}
                    aria-label={t("removeScreenshot", { name: shot.file.name })}
                    className={`focus-ring flex size-8 shrink-0 items-center justify-center rounded-data ${muted} hover:opacity-70`}
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {screenshots.length < SCREENSHOT_MAX_COUNT && (
            <label
              className={`focus-within:ring-2 flex w-fit cursor-pointer items-center gap-2 rounded-data border border-dashed ${line} px-brand-2 py-brand-1 text-data font-medium ${ink} hover:opacity-80`}
            >
              <ImagePlus className="size-4" aria-hidden="true" />
              {t("addScreenshot")}
              <input
                ref={fileInputRef}
                type="file"
                accept={SCREENSHOT_MIME_TYPES.join(",")}
                multiple
                className="sr-only"
                onChange={(e) => addFiles(e.target.files)}
              />
            </label>
          )}
          {fileError && (
            <p role="alert" className="text-data text-status-blocked">
              {fileError}
            </p>
          )}
        </div>
      )}

      {formError && (
        <p role="alert" className="text-data text-status-blocked">
          {formError}
        </p>
      )}

      <div>
        <Button type="submit" surface={surface} disabled={isPending}>
          {isPending ? t("submitting") : t("submit")}
        </Button>
      </div>
    </form>
  );
}
