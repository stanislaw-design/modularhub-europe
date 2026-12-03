"use client";

import { ArrowLeft, ArrowRight, Check, ChefHat, ChevronDown, Container, Eye, Home, Lock, Mail, Pencil, Plus, Sparkles, AlertTriangle, Loader2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { useInquiryAttachmentLabels } from "@/components/inquiry-attachments/useInquiryAttachmentLabels";
import { useClientContactPrefill } from "@/components/klient/useAccountSession";
import { useCountryHint } from "@/components/klient/useCountryHint";
import type { CountryCode } from "@/lib/countries";
import type { Country, ProductFamily } from "@/lib/data/types";
import { confirmInquiryAttachment, requestInquiryAttachmentUpload } from "@/lib/inquiry-attachment-actions";
import type { InquiryKind } from "@/lib/inquiry-attachment-specs";
import { trackClientEvent, type RequestWizardStep } from "@/lib/observability/analytics-client";
import { familyBrowsePath, PLANNABLE_FAMILIES } from "@/lib/product-family-groups";
import { addPositionToGroup, getOwnGroupOverview, submitProjectRequestGroup, type OwnGroupOverview } from "@/lib/project-request-group-actions";
import { PROJECT_TYPES } from "@/lib/project-request-specs";
import { investorStartFromModel, type PositionRowId } from "@/lib/project-request-position-specs";
import { getInspirationModels, listPublishedInspirationIds, lookupInspirationByPath, type InspirationModel } from "@/lib/request-cart-actions";
import {
  addCartItem,
  clearRequestCart,
  emptyPosition,
  getRequestCart,
  isCartEmpty,
  newPositionId,
  readRequestContact,
  reconcilePositions,
  REQUEST_CART_MAX_POSITIONS,
  saveRequestContact,
  setPlannedFamilies,
  setTargetGroup,
  updateRequestCart,
  type GeneralDraft,
  type PositionDraft,
} from "@/lib/request-cart";
import { declaredMimeType, putFileToSignedUrl } from "@/lib/storage/direct-upload-client";
import { InspirationThumbnail } from "../InspirationThumbnail";
import { useHydrated, useRequestCart } from "../useRequestCart";
import { parseInspirationPath } from "../useInspirationHint";
import { PositionCard } from "./PositionCard";
import { SiteScopeRow } from "./SiteScopeRow";
import {
  buildGeneralInput,
  buildPositionInput,
  copyPosition,
  copyRow,
  EMAIL_PATTERN,
  generalErrors,
  positionContext,
  positionErrors,
  rowForField,
  sameKind,
  seedFromModel,
  upcomingQuarters,
  type CopyableRow,
  type PositionContext,
} from "./wizard-model";
import { Chip, FieldError, FieldLabel, InfoTip, NativeSelect, QuarterRangePicker, TextField } from "./wizard-ui";
import { WizardFiles, type WizardFile } from "./WizardFiles";
import { WizardSummary } from "./WizardSummary";

type Step = "plan" | "general" | "positions" | "contact" | "sending" | "done";

interface UploadJob {
  key: string;
  file: File;
  label: WizardFile["label"];
  caption: string;
  kind: InquiryKind;
  inquiryId: string;
  token?: string;
  where: string;
  status: "waiting" | "uploading" | "done" | "error";
  progress?: number;
}

interface SentPosition {
  id: string;
  name: string;
  imageUrl?: string;
  unitCount: number;
}

interface SubmitError {
  code: "validation" | "email_limit" | "generic" | "group_full" | "not_found" | "subcategory_required" | "position_model_changed";
  remaining?: number;
  message?: string;
  added?: number;
  // Spec 0093 AC-12: pozycja (od 1) i wiersz wskazany przez serwer.
  positionIndex?: number;
  row?: PositionRowId;
}

const FAMILY_ICONS: Record<ProductFamily, typeof Home> = {
  dom: Home,
  "spa-modulowe": Sparkles,
  "kontenery-modulowe": Container,
  "outdoor-kitchen": ChefHat,
  "outdoor-tv": Container,
};

const GENERAL_OWNER = "general";
const DEADLINE_DAYS = 14;

interface RequestWizardProps {
  countries: Country[];
}

// Spec 0092 kawałek 2 (AC-1, AC-6 do AC-13, AC-17): kreator zapytania na /project-request.
// „Co planujesz?” przy pustym koszyku i ?door=idea, potem 1 Informacje ogólne, 2 Pozycje,
// 3 Kontakt i wysyłka. Wysyłka tworzy grupę i wszystkie zapytania naraz (submitProjectRequestGroup),
// potem wgrywa pliki. Tryb „Dodaj pozycję” (koszyk z targetGroupId, AC-26) pomija dane ogólne i
// kontakt i dodaje pozycje do istniejącej inwestycji (addPositionToGroup).
export function RequestWizard({ countries }: RequestWizardProps) {
  const t = useTranslations("RequestWizard");
  const tCart = useTranslations("RequestCart");
  const tFlow = useTranslations("ProjectRequestFlow");
  const tOptions = useTranslations("ProjectOptions");
  const locale = useLocale();
  const router = useRouter();
  const cart = useRequestCart();
  const hydrated = useHydrated();
  const attachmentLabels = useInquiryAttachmentLabels();
  const accountPrefill = useClientContactPrefill();

  const [step, setStep] = useState<Step | null>(null);
  const [files, setFiles] = useState<Record<string, WizardFile[]>>({});
  const [missingFiles, setMissingFiles] = useState<Record<string, string[]>>({});
  const [unpublished, setUnpublished] = useState<Set<string>>(new Set());
  const [contact, setContact] = useState({ name: "", email: "", phone: "" });
  const [filesConsent, setFilesConsent] = useState(false);
  const [tried, setTried] = useState({ general: false, positions: false, contact: false });
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState<SubmitError | null>(null);
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const [sent, setSent] = useState<SentSummary | null>(null);
  const [groupOverview, setGroupOverview] = useState<OwnGroupOverview | null>(null);
  const [planned, setPlanned] = useState<ProductFamily[]>([]);
  // Spec 0093 AC-10: wartości modeli z serwera (null: jeszcze się wczytują), ponowne pobranie po
  // position_model_changed, pozycje z modelem zmienionym w katalogu i wiersz wskazany przez serwer.
  const [models, setModels] = useState<Map<string, InspirationModel> | null>(null);
  const [modelsVersion, setModelsVersion] = useState(0);
  const [changedPositions, setChangedPositions] = useState<Set<string>>(new Set());
  const [serverRow, setServerRow] = useState<{ positionId: string; row: PositionRowId } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const initialized = useRef(false);

  const groupMode = Boolean(cart.targetGroupId);
  const positions = useMemo(() => reconcilePositions(cart), [cart]);
  const itemByKey = useMemo(() => new Map(cart.items.map((item) => [item.key, item])), [cart.items]);
  const itemFor = useCallback((position: PositionDraft) => (position.itemKey ? itemByKey.get(position.itemKey) : undefined), [itemByKey]);
  const general = cart.draft.general;
  // Bieżąca data dopiero w przeglądarce: strona jest prerenderowana (Cache Components), więc
  // new Date() podczas prerenderu jest zabronione.
  const quarters = useMemo(() => (hydrated ? upcomingQuarters(new Date(), 12) : []), [hydrated]);

  const formatQuarter = useCallback(
    (id: string) => {
      const match = /^(\d{4})-Q([1-4])$/.exec(id);
      if (!match) return id;
      const n = Number(match[2]);
      return t("quarterValue", { year: match[1], n, roman: ["I", "II", "III", "IV"][n - 1] });
    },
    [t],
  );
  const countryName = useCallback((code: string) => countries.find((c) => c.code === code)?.name ?? code, [countries]);
  const projectTypeName = useCallback((value: string) => tFlow(`projectType.${value}`), [tFlow]);

  // --- zapis szkicu -------------------------------------------------------------
  const setGeneral = useCallback((patch: Partial<GeneralDraft>) => {
    updateRequestCart((current) => ({ ...current, draft: { ...current.draft, general: { ...current.draft.general, ...patch } } }));
  }, []);
  const setPositions = useCallback((change: (current: PositionDraft[]) => PositionDraft[]) => {
    updateRequestCart((current) => {
      const next = change(reconcilePositions(current)).slice(0, REQUEST_CART_MAX_POSITIONS);
      // Model bez żadnej pozycji wypada też z koszyka, żeby „W zapytaniu” na ścianie się zgadzało.
      const used = new Set(next.map((p) => p.itemKey).filter(Boolean));
      return { ...current, items: current.items.filter((item) => used.has(item.key)), draft: { ...current.draft, positions: next } };
    });
  }, []);
  const patchPosition = useCallback(
    (id: string, patch: Partial<PositionDraft>) => setPositions((current) => current.map((p) => (p.id === id ? { ...p, ...patch } : p))),
    [setPositions],
  );

  // Podpowiedź kraju z ?country= (spec 0082) nie nadpisuje kraju już wybranego.
  const setCountryFromHint = useCallback(
    (update: (current: CountryCode | null) => CountryCode | null) => {
      const current = getRequestCart().draft.general.countryCode as CountryCode | null;
      const next = update(current);
      if (next && next !== current) setGeneral({ countryCode: next });
    },
    [setGeneral],
  );
  useCountryHint(setCountryFromHint);

  // --- start: parametry adresu, pierwsza pozycja, kontakt ---------------------------------
  useEffect(() => {
    if (!hydrated || initialized.current) return;
    initialized.current = true;
    const params = new URLSearchParams(window.location.search);
    const door = params.get("door");
    const inspirationPath = parseInspirationPath(params.get("inspiration"), locale);
    const start = getRequestCart();

    // Kontakt: sesja karty, potem konto (AC-4, AC-13).
    const saved = readRequestContact();
    /* eslint-disable react-hooks/set-state-in-effect -- dane z pamięci przeglądarki są dostępne dopiero po hydracji */
    if (saved) setContact(saved);

    // Nazwy plików wybranych przed odświeżeniem (AC: „dodaj pliki ponownie”).
    const missing: Record<string, string[]> = {};
    if (start.draft.generalFileNames.length) missing[GENERAL_OWNER] = start.draft.generalFileNames;
    for (const p of start.draft.positions) if (p.fileNames.length) missing[p.id] = p.fileNames;
    setMissingFiles(missing);
    setPlanned(start.plannedFamilies);

    if (start.targetGroupId) {
      setStep("positions");
    } else if (door === "idea" && isCartEmpty(start) && !inspirationPath) {
      setStep("plan");
    } else {
      // AC-11: „Mam projekt” bez koszyka zaczyna od jednej pozycji „Własny projekt”.
      if (isCartEmpty(start) && !inspirationPath) {
        updateRequestCart((current) => ({ ...current, draft: { ...current.draft, positions: [emptyPosition(null)] } }));
      }
      setStep("general");
    }
    /* eslint-enable react-hooks/set-state-in-effect */

    // AC-6: stary link z ?inspiration= dodaje ten model do koszyka (o ile się mieści).
    if (inspirationPath) {
      if (/\/commercial-displays$/.test(inspirationPath)) {
        if (addCartItem({ key: inspirationPath, path: inspirationPath, family: "outdoor-tv", name: tCart("commercialDisplaysName") }) === "added") {
          trackClientEvent({ name: "inspiration_added", properties: { family: "outdoor-tv", source: "link" } });
        }
      } else {
        void lookupInspirationByPath(inspirationPath, locale).then((found) => {
          if (!found) return;
          const result = addCartItem({ key: found.productId, productId: found.productId, path: inspirationPath, family: found.family, name: found.name, imageUrl: found.imageUrl });
          if (result === "added") trackClientEvent({ name: "inspiration_added", properties: { family: found.family, source: "link" } });
        });
      }
    }
  }, [hydrated, locale, tCart]);

  // Next trzyma wcześniej odwiedzoną stronę (ze stanem) przy ponownym wejściu na tę samą trasę, więc
  // kreator może wrócić na „Co planujesz?”, choć koszyk ma już modele. Efekt odpala się też przy
  // ponownym pokazaniu strony; z modelami w koszyku ten krok nie ma już sensu.
  useEffect(() => {
    if (step === "plan" && !isCartEmpty(getRequestCart())) {
      /* eslint-disable-next-line react-hooks/set-state-in-effect -- koszyk jest w pamięci przeglądarki */
      setStep("general");
    }
  }, [step]);

  // Konto wypełnia puste pola kontaktu (AC-13).
  const accountEmail = accountPrefill?.email;
  const accountName = accountPrefill?.name;
  const accountPhone = accountPrefill?.phone;
  useEffect(() => {
    if (!accountEmail) return;
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- dane konta dochodzą po załadowaniu strony */
    setContact((current) => ({
      name: current.name || accountName || "",
      email: current.email || accountEmail,
      phone: current.phone || accountPhone || "",
    }));
  }, [accountEmail, accountName, accountPhone]);

  // AC-12: modele zdjęte z katalogu od czasu dodania do koszyka.
  const productIdsKey = cart.items.map((item) => item.productId).filter(Boolean).join(",");
  useEffect(() => {
    const ids = productIdsKey ? productIdsKey.split(",") : [];
    if (ids.length === 0) return;
    let cancelled = false;
    void listPublishedInspirationIds(ids).then((published) => {
      if (cancelled) return;
      const live = new Set(published);
      setUnpublished(new Set(ids.filter((id) => !live.has(id))));
    });
    return () => {
      cancelled = true;
    };
  }, [productIdsKey]);

  // Spec 0093 AC-10: wartości modeli z bazy (nie z koszyka), od nowa po zmianie listy modeli.
  useEffect(() => {
    const ids = productIdsKey ? productIdsKey.split(",") : [];
    let cancelled = false;
    if (ids.length === 0) {
      /* eslint-disable-next-line react-hooks/set-state-in-effect -- pusta lista nie czeka na serwer */
      setModels(new Map());
      return;
    }
    void getInspirationModels(ids).then((list) => {
      if (cancelled) return;
      setModels(new Map(list.map((entry) => [entry.productId, entry])));
    });
    return () => {
      cancelled = true;
    };
  }, [productIdsKey, modelsVersion]);

  const contexts = useMemo(
    () => new Map<string, PositionContext>(positions.map((p) => [p.id, positionContext(p, p.itemKey ? itemByKey.get(p.itemKey) : undefined, models)])),
    [positions, itemByKey, models],
  );
  const contextOf = useCallback(
    (position: PositionDraft) => contexts.get(position.id) ?? positionContext(position, itemFor(position), models),
    [contexts, itemFor, models],
  );

  // AC-10: pozycja z inspiracji startuje raz od wartości modelu (potem inwestor zmienia, co chce).
  useEffect(() => {
    if (!models) return;
    const patches = new Map<string, Partial<PositionDraft>>();
    for (const position of positions) {
      const context = contexts.get(position.id);
      if (!context?.kind) continue;
      const patch = seedFromModel(position, context, investorStartFromModel(context.kind, context.model));
      if (patch) patches.set(position.id, patch);
    }
    if (patches.size === 0) return;
    setPositions((current) => current.map((p) => (patches.has(p.id) ? { ...p, ...patches.get(p.id) } : p)));
  }, [models, positions, contexts, setPositions]);

  // AC-26: tryb „Dodaj pozycję” pokazuje dane inwestycji tylko do wglądu.
  const targetGroupId = cart.targetGroupId;
  useEffect(() => {
    if (!targetGroupId) return;
    let cancelled = false;
    void getOwnGroupOverview(targetGroupId).then((overview) => {
      if (!cancelled) setGroupOverview(overview);
    });
    return () => {
      cancelled = true;
    };
  }, [targetGroupId]);

  // Krok: fokus na nagłówek i zdarzenie (AC-27).
  useEffect(() => {
    if (!step) return;
    headingRef.current?.focus();
    if (step === "plan" || step === "general" || step === "positions" || step === "contact") {
      trackClientEvent({ name: "request_wizard_step", properties: { step: step as RequestWizardStep } });
    }
  }, [step]);

  // --- pliki ----------------------------------------------------------------------
  function setOwnerFiles(owner: string, next: WizardFile[]) {
    setFiles((current) => ({ ...current, [owner]: next }));
    const names = next.map((item) => item.file.name);
    if (owner === GENERAL_OWNER) updateRequestCart((c) => ({ ...c, draft: { ...c.draft, generalFileNames: names } }));
    else patchPosition(owner, { fileNames: names });
  }
  function dismissMissing(owner: string) {
    setMissingFiles((current) => ({ ...current, [owner]: [] }));
  }
  const totalFiles = Object.values(files).reduce((sum, list) => sum + list.length, 0);

  // --- przejścia ------------------------------------------------------------------
  const generalInvalid = Object.keys(generalErrors(general)).length > 0;
  const errorsOf = (p: PositionDraft) => positionErrors(p, contextOf(p));
  const positionsInvalid = positions.length === 0 || positions.some((p) => Object.keys(errorsOf(p)).length > 0);
  const contactInvalid = !contact.name.trim() || !EMAIL_PATTERN.test(contact.email.trim());

  function goTo(next: Step) {
    setSubmitError(null);
    setStep(next);
    window.scrollTo({ top: 0 });
  }
  function nextFromGeneral() {
    setTried((c) => ({ ...c, general: true }));
    if (generalInvalid) return focusFirstError();
    goTo("positions");
  }
  function nextFromPositions() {
    setTried((c) => ({ ...c, positions: true }));
    if (positionsInvalid) {
      const bad = positions.find((p) => Object.keys(errorsOf(p)).length > 0);
      if (bad) {
        requestAnimationFrame(() =>
          (
            document.querySelector<HTMLElement>(`#pos-${bad.id} [aria-invalid='true'], #pos-${bad.id} [data-invalid='true']`) ??
            document.querySelector<HTMLElement>(`#pos-${bad.id} [aria-pressed]`)
          )?.focus(),
        );
      }
      return;
    }
    goTo("contact");
  }
  function focusFirstError() {
    requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus());
  }

  function updateContact(patch: Partial<typeof contact>) {
    setContact((current) => {
      const next = { ...current, ...patch };
      saveRequestContact(next);
      return next;
    });
  }

  // --- wysyłka --------------------------------------------------------------------
  function sentSnapshot(): SentPosition[] {
    return positions.map((p) => {
      const item = itemFor(p);
      return { id: p.id, name: item?.name || t("ownProject"), imageUrl: item?.imageUrl, unitCount: p.unitCount ?? 0 };
    });
  }

  async function runUploads(list: UploadJob[]) {
    for (const job of list) {
      setJobs((current) => current.map((j) => (j.key === job.key ? { ...j, status: "uploading" } : j)));
      let ok = false;
      try {
        const requested = await requestInquiryAttachmentUpload(
          job.kind,
          job.inquiryId,
          { filename: job.file.name, mimeType: declaredMimeType(job.file), sizeBytes: job.file.size },
          { uploadToken: job.token, confirmedNoContactData: true },
        );
        if (requested.ok && requested.uploadUrl && requested.intentId) {
          const put = await putFileToSignedUrl(requested.uploadUrl, job.file, declaredMimeType(job.file), (fraction) =>
            setJobs((current) => current.map((j) => (j.key === job.key ? { ...j, progress: fraction } : j))),
          );
          if (put.ok) {
            const description = { uploadToken: job.token, label: job.label || undefined, caption: job.caption.trim() || undefined };
            let confirmed = await confirmInquiryAttachment(requested.intentId, description);
            if (!confirmed.ok) confirmed = await confirmInquiryAttachment(requested.intentId, description);
            ok = confirmed.ok;
          }
        }
      } catch {
        ok = false;
      }
      setJobs((current) => current.map((j) => (j.key === job.key ? { ...j, status: ok ? "done" : "error" } : j)));
    }
  }

  function filesFor(owner: string, kind: InquiryKind, inquiryId: string, token: string | undefined, where: string): UploadJob[] {
    return (files[owner] ?? []).map((item) => ({
      key: `${owner}-${item.key}`,
      file: item.file,
      label: item.label,
      caption: item.caption,
      kind,
      inquiryId,
      token,
      where,
      status: "waiting" as const,
    }));
  }

  // Spec 0093 AC-12: błąd pozycji z serwera wskazuje pozycję i wiersz; zmieniony model pobieramy
  // jeszcze raz, a wartości inwestora zostają w szkicu.
  function positionError(
    result: { errorCode?: string; error?: string; remaining?: number; field?: string },
    positionNumber: number,
    added?: number,
  ): SubmitError {
    const code = (result.errorCode ?? "generic") as SubmitError["code"];
    const position = positions[positionNumber - 1];
    const row = rowForField(result.field);
    if (code === "position_model_changed" && position) {
      setChangedPositions((current) => new Set(current).add(position.id));
      setModelsVersion((value) => value + 1);
    }
    setServerRow(position && row ? { positionId: position.id, row } : null);
    const positional = code === "validation" || code === "subcategory_required" || code === "position_model_changed";
    return { code, remaining: result.remaining, message: result.error, added, positionIndex: positional ? positionNumber : undefined, row };
  }

  async function submit() {
    setTried((c) => ({ ...c, contact: true }));
    if (pending) return;
    if (!groupMode && (contactInvalid || generalInvalid || positionsInvalid)) return focusFirstError();
    if (groupMode && positionsInvalid) return;
    if (totalFiles > 0 && !filesConsent) return focusFirstError();
    setPending(true);
    setSubmitError(null);
    const origin = window.location.origin;
    const noteLine = (name: string, url: string) => t("inspirationNote", { name, url });
    const snapshot = sentSnapshot();

    try {
      if (groupMode && cart.targetGroupId) {
        const groupId = cart.targetGroupId;
        const uploads: UploadJob[] = [];
        let added = 0;
        let pendingReview = false;
        for (const [index, position] of positions.entries()) {
          const result = await addPositionToGroup({
            groupId,
            position: buildPositionInput(position, itemFor(position), contextOf(position), noteLine, origin),
          });
          if (!result.ok || !result.requestId) {
            setSubmitError(positionError(result, index + 1, added));
            if (added > 0) {
              // Wysłane pozycje znikają ze szkicu, żeby ponowna próba ich nie powieliła.
              const done = new Set(positions.slice(0, added).map((p) => p.id));
              setPositions((current) => current.filter((p) => !done.has(p.id)));
            }
            setPending(false);
            return;
          }
          added += 1;
          if (result.reviewState === "pending_review") pendingReview = true;
          uploads.push(...filesFor(position.id, "request", result.requestId, result.uploadToken, t("uploadWherePosition", { index: index + 1 })));
        }
        finishSubmit({ positions: snapshot, email: groupOverview?.contactEmail ?? "", groupMode: true, pendingReview }, uploads);
        return;
      }

      const result = await submitProjectRequestGroup({
        general: buildGeneralInput(general),
        positions: positions.map((position) => buildPositionInput(position, itemFor(position), contextOf(position), noteLine, origin)),
        contact: { contactName: contact.name.trim(), contactEmail: contact.email.trim(), contactPhone: contact.phone.trim() || undefined },
        locale,
      });
      if (!result.ok || !result.groupId || !result.requests) {
        setSubmitError(positionError(result, result.positionIndex ?? 0));
        setPending(false);
        return;
      }
      const uploads: UploadJob[] = [...filesFor(GENERAL_OWNER, "group", result.groupId, result.groupUploadToken, t("uploadWhereShared"))];
      const ordered = [...result.requests].sort((a, b) => a.positionIndex - b.positionIndex);
      positions.forEach((position, index) => {
        const request = ordered[index];
        if (!request) return;
        uploads.push(
          ...filesFor(position.id, "request", request.id, result.uploadTokens?.[request.positionIndex], t("uploadWherePosition", { index: index + 1 })),
        );
      });
      const pendingReview = result.reviewState === "pending_review";
      finishSubmit({ positions: snapshot, email: contact.email.trim(), groupMode: false, pendingReview }, uploads);
    } catch {
      setSubmitError({ code: "generic" });
      setPending(false);
    }
  }

  function finishSubmit(summary: SentSummary, uploads: UploadJob[]) {
    setSent(summary);
    clearRequestCart();
    setPending(false);
    if (uploads.length === 0) {
      goTo("done");
      return;
    }
    setJobs(uploads);
    goTo("sending");
    void runUploads(uploads).then(() => goTo("done"));
  }

  // --- render ---------------------------------------------------------------------
  if (!hydrated || step === null) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-brand-v5-muted" aria-busy="true">
        <Loader2 className="size-6 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        <span className="sr-only">{t("loading")}</span>
      </div>
    );
  }

  const deadline = new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(Date.now() + DEADLINE_DAYS * 86400000));

  if (step === "sending" || step === "done") {
    return <SentView step={step} jobs={jobs} sent={sent} deadline={deadline} locale={locale} headingRef={headingRef} />;
  }

  if (step === "plan") {
    return (
      <section className="mx-auto flex w-full max-w-4xl flex-col gap-brand-5 py-brand-4">
        <div className="flex flex-col gap-brand-2">
          <h1 ref={headingRef} tabIndex={-1} className="font-display text-h1 font-bold text-brand-v5-ink outline-none">
            {t("planHeading")}
          </h1>
          <p className="max-w-[56ch] text-body-l text-brand-v5-muted">{t("planLead")}</p>
        </div>
        <div role="group" aria-label={t("planGroupLabel")} className="grid grid-cols-1 gap-brand-2 sm:grid-cols-2">
          {PLANNABLE_FAMILIES.map((family) => {
            const pressed = planned.includes(family);
            const Icon = FAMILY_ICONS[family];
            return (
              <button
                key={family}
                type="button"
                aria-pressed={pressed}
                onClick={() => setPlanned((current) => (pressed ? current.filter((f) => f !== family) : [...current, family]))}
                className={`focus-ring grid grid-cols-[3.5rem_minmax(0,1fr)_1.5rem] items-center gap-brand-3 rounded-v5-card p-brand-3 text-left transition-colors ${
                  pressed ? "border-2 border-brand-v5-ink bg-brand-v5-line/40" : "border border-brand-v5-line bg-brand-v5-surface hover:border-brand-v5-ink"
                }`}
              >
                <span className="flex size-14 items-center justify-center rounded-[12px] bg-brand-v5-line/50 text-brand-v5-ink">
                  <Icon className="size-6" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="flex flex-col">
                  <span className="text-body-l font-bold text-brand-v5-ink">{tOptions(`family.${family}`)}</span>
                  <span className="text-data text-brand-v5-muted">{t(`planFamilyHint.${family}`)}</span>
                </span>
                <span
                  aria-hidden="true"
                  className={`flex size-6 items-center justify-center rounded-[6px] border ${
                    pressed ? "border-brand-v5-ink bg-brand-v5-ink text-brand-v5-surface" : "border-brand-v5-line"
                  }`}
                >
                  {pressed && <Check className="size-4" strokeWidth={3} />}
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-brand-3">
          <button
            type="button"
            disabled={planned.length === 0}
            onClick={() => {
              setPlannedFamilies(planned);
              router.push(familyBrowsePath(locale, planned[0]));
            }}
            className="focus-ring inline-flex h-12 items-center gap-brand-1 rounded-v5-pill bg-brand-v5-amber px-brand-4 text-body font-semibold text-brand-v5-amber-foreground hover:bg-brand-v5-amber-strong disabled:cursor-not-allowed disabled:bg-brand-v5-line disabled:text-brand-v5-muted"
          >
            {t("planShow")}
            <ArrowRight className="size-5" aria-hidden="true" />
          </button>
          <span className="text-data text-brand-v5-muted tabular-nums">
            {planned.length ? t("planSelected", { count: planned.length }) : t("planSelectHint")}
          </span>
          <button
            type="button"
            onClick={() => {
              updateRequestCart((current) => ({ ...current, draft: { ...current.draft, positions: [emptyPosition(null)] } }));
              goTo("general");
            }}
            className="focus-ring rounded-data text-body font-semibold text-brand-v5-ink underline underline-offset-2"
          >
            {t("planHaveProject")}
          </button>
        </div>
      </section>
    );
  }

  const stepIds: Step[] = groupMode ? ["positions", "contact"] : ["general", "positions", "contact"];
  const stepLabels: Record<string, string> = {
    general: t("stepGeneral"),
    positions: t("stepPositions"),
    contact: groupMode ? t("stepSendGroup") : t("stepContact"),
  };
  const currentIndex = stepIds.indexOf(step);
  const sharedFiles = files[GENERAL_OWNER] ?? [];
  const groupInfo = groupMode && groupOverview
    ? { country: countryName(groupOverview.countryCode), location: groupOverview.locationDetail, projectType: projectTypeName(groupOverview.projectType) }
    : undefined;

  const summary = (
    <WizardSummary
      positions={positions}
      itemFor={itemFor}
      general={general}
      countryName={countryName}
      projectTypeName={projectTypeName}
      formatQuarter={formatQuarter}
      sharedFileCount={sharedFiles.length}
      groupInfo={groupInfo}
    />
  );

  const gErr = tried.general ? generalErrors(general) : {};

  return (
    <div className="flex flex-col gap-brand-4 pb-brand-6">
      <div className="flex flex-col gap-brand-2 pt-brand-2">
        <div className="flex flex-wrap items-baseline justify-between gap-brand-2">
          <p className="text-label font-bold tracking-[0.12em] text-brand-v5-muted uppercase">
            {groupMode ? t("kickerGroup") : t("kicker")}
          </p>
          {groupMode && (
            <button
              type="button"
              onClick={() => {
                setTargetGroup(undefined);
                goTo("general");
              }}
              className="focus-ring rounded-data text-data font-semibold text-brand-v5-ink underline underline-offset-2"
            >
              {t("leaveGroupMode")}
            </button>
          )}
        </div>
        <ol aria-label={t("stepperLabel")} className={`grid gap-brand-1 ${stepIds.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
          {stepIds.map((id, index) => {
            const state = index < currentIndex ? "done" : index === currentIndex ? "current" : "todo";
            return (
              <li
                key={id}
                className={`border-t-[3px] pt-brand-1 ${
                  state === "current" ? "border-brand-v5-amber" : state === "done" ? "border-brand-v5-ink" : "border-brand-v5-line"
                }`}
              >
                <button
                  type="button"
                  disabled={state === "todo"}
                  aria-current={state === "current" ? "step" : undefined}
                  onClick={() => state === "done" && goTo(id)}
                  className={`focus-ring flex items-baseline gap-brand-1 rounded-data text-left text-data font-semibold sm:text-body ${
                    state === "todo" ? "cursor-default text-brand-v5-muted" : "text-brand-v5-ink"
                  }`}
                >
                  <span className="text-label font-extrabold tabular-nums">{state === "done" ? "✓" : index + 1}</span>
                  {stepLabels[id]}
                </button>
              </li>
            );
          })}
        </ol>
        <p aria-live="polite" className="sr-only">
          {t("stepAnnouncement", { current: currentIndex + 1, total: stepIds.length, label: stepLabels[step] })}
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-brand-5 lg:grid-cols-[minmax(0,1fr)_22.5rem] lg:gap-brand-6">
        <div className="flex min-w-0 max-w-[44rem] flex-col gap-brand-5">
          <details className="group rounded-v5-card bg-brand-v5-line/30 lg:hidden">
            <summary className="focus-ring flex cursor-pointer list-none items-center justify-between rounded-v5-card px-brand-3 py-brand-2 text-body font-semibold text-brand-v5-ink [&::-webkit-details-marker]:hidden">
              <span className="tabular-nums">{t("summaryMobile", { count: positions.length })}</span>
              <ChevronDown className="size-5 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="px-brand-3 pb-brand-3">{summary}</div>
          </details>

          {step === "general" && (
            <>
              <header className="flex flex-col gap-brand-1">
                <h1 ref={headingRef} tabIndex={-1} className="font-display text-h2 font-bold text-brand-v5-ink outline-none">
                  {t("generalHeading")}
                </h1>
                <p className="max-w-[58ch] text-body text-brand-v5-muted">{t("generalLead")}</p>
              </header>

              <Section title={t("sectionWhere")} info={t("whereInfo")}>
                <div className="grid grid-cols-1 gap-brand-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-brand-1">
                    <FieldLabel htmlFor="rw-country" required>
                      {t("countryLabel")}
                    </FieldLabel>
                    <NativeSelect
                      id="rw-country"
                      value={general.countryCode ?? ""}
                      invalid={Boolean(gErr.country)}
                      onChange={(event) => setGeneral({ countryCode: event.target.value || null })}
                    >
                      <option value="">{t("countryPlaceholder")}</option>
                      {countries.map((country) => (
                        <option key={country.code} value={country.code}>
                          {country.name}
                        </option>
                      ))}
                    </NativeSelect>
                    <FieldError>{gErr.country && t(gErr.country)}</FieldError>
                  </div>
                  <div className="flex flex-col gap-brand-1">
                    <FieldLabel htmlFor="rw-type" required>
                      {t("projectTypeLabel")}
                    </FieldLabel>
                    <NativeSelect
                      id="rw-type"
                      value={general.projectType ?? ""}
                      invalid={Boolean(gErr.projectType)}
                      onChange={(event) => setGeneral({ projectType: event.target.value || null })}
                    >
                      <option value="">{t("projectTypePlaceholder")}</option>
                      {PROJECT_TYPES.map((value) => (
                        <option key={value} value={value}>
                          {projectTypeName(value)}
                        </option>
                      ))}
                    </NativeSelect>
                    <FieldError>{gErr.projectType && t(gErr.projectType)}</FieldError>
                  </div>
                </div>
                <div className="flex flex-col gap-brand-1">
                  <FieldLabel htmlFor="rw-place" optionalText={t("optional")}>
                    {t("placeLabel")}
                  </FieldLabel>
                  <TextField
                    id="rw-place"
                    maxLength={300}
                    value={general.locationDetail}
                    placeholder={t("placePlaceholder")}
                    onChange={(event) => setGeneral({ locationDetail: event.target.value })}
                  />
                  <VisibleTo icon={<Eye className="size-4" aria-hidden="true" />}>{t("placeVisibility")}</VisibleTo>
                </div>
                <SiteScopeRow value={general.siteScope} onChange={(siteScope) => setGeneral({ siteScope })} />
              </Section>

              <Section title={t("sectionWhen")}>
                <div className="grid grid-cols-1 gap-brand-4 2xl:grid-cols-2">
                  <fieldset className="flex flex-col gap-brand-1">
                    <legend className="mb-brand-1 flex items-center gap-1">
                      <FieldLabel optionalText={t("optional")}>{t("startLabel")}</FieldLabel>
                      <InfoTip topic={t("startLabel")}>{t("startInfo")}</InfoTip>
                    </legend>
                    <QuarterRangePicker
                      from={general.startFrom}
                      to={general.startTo}
                      onChange={({ from, to }) => setGeneral({ startFrom: from, startTo: to })}
                      quarters={quarters}
                      formatQuarter={formatQuarter}
                      ariaLabel={t("startLabel")}
                      invalid={Boolean(gErr.start)}
                    />
                    <FieldError>{gErr.start && t(gErr.start)}</FieldError>
                  </fieldset>
                  <fieldset className="flex flex-col gap-brand-1">
                    <legend className="mb-brand-1 flex items-center gap-1">
                      <FieldLabel optionalText={t("optional")}>{t("deliveryLabel")}</FieldLabel>
                      <InfoTip topic={t("deliveryLabel")}>{t("deliveryInfo")}</InfoTip>
                    </legend>
                    <QuarterRangePicker
                      from={general.deliveryFrom}
                      to={general.deliveryTo}
                      onChange={({ from, to }) => setGeneral({ deliveryFrom: from, deliveryTo: to })}
                      quarters={quarters}
                      formatQuarter={formatQuarter}
                      ariaLabel={t("deliveryLabel")}
                      dimBefore={general.startFrom ?? general.startTo}
                      invalid={Boolean(gErr.delivery)}
                    />
                    <FieldError>{gErr.delivery && t(gErr.delivery)}</FieldError>
                  </fieldset>
                </div>
                <div className="flex flex-col gap-brand-1">
                  <div className="flex items-center gap-1">
                    <FieldLabel id="rw-use" optionalText={t("optional")}>
                      {t("useLabel")}
                    </FieldLabel>
                    <InfoTip topic={t("useLabel")}>{t("useInfo")}</InfoTip>
                  </div>
                  <div role="group" aria-labelledby="rw-use" className="flex flex-wrap items-center gap-brand-1">
                    <Chip pressed={general.intendedUse === "year_round"} onClick={() => setGeneral({ intendedUse: general.intendedUse === "year_round" ? null : "year_round" })}>
                      {t("useYearRound")}
                    </Chip>
                    <Chip pressed={general.intendedUse === "seasonal"} onClick={() => setGeneral({ intendedUse: general.intendedUse === "seasonal" ? null : "seasonal" })}>
                      {t("useSeasonal")}
                    </Chip>
                    {general.intendedUse === "seasonal" && (
                      <span className="w-40">
                        <TextField
                          inputMode="numeric"
                          aria-label={t("useMonthsAria")}
                          placeholder={t("useMonthsPlaceholder")}
                          value={general.intendedUseMonths}
                          invalid={Boolean(gErr.months)}
                          onChange={(event) => setGeneral({ intendedUseMonths: event.target.value.replace(/\D/g, "").slice(0, 2) })}
                        />
                      </span>
                    )}
                  </div>
                  <FieldError>{gErr.months && t(gErr.months)}</FieldError>
                </div>
              </Section>

              <Section title={t("sectionNotes")} info={t("notesInfo")}>
                <div className="flex flex-col gap-brand-1">
                  <FieldLabel htmlFor="rw-note" optionalText={t("optional")}>
                    {t("noteLabel")}
                  </FieldLabel>
                  <textarea
                    id="rw-note"
                    maxLength={4000}
                    value={general.note}
                    onChange={(event) => setGeneral({ note: event.target.value })}
                    className="focus-ring min-h-24 w-full rounded-data border border-brand-v5-line bg-brand-v5-surface px-brand-2 py-brand-2 text-body text-brand-v5-ink hover:border-brand-v5-muted"
                  />
                  <VisibleTo icon={<Eye className="size-4" aria-hidden="true" />}>{t("noteVisibility")}</VisibleTo>
                </div>
                <WizardFiles
                  idPrefix="rw-shared"
                  files={sharedFiles}
                  onChange={(next) => setOwnerFiles(GENERAL_OWNER, next)}
                  missingNames={missingFiles[GENERAL_OWNER] ?? []}
                  onDismissMissing={() => dismissMissing(GENERAL_OWNER)}
                  labels={attachmentLabels}
                />
              </Section>

              <StepNav
                back={{ label: t("backToInspirations"), href: `/${locale}/results` }}
                next={{ label: t("nextPositions"), onClick: nextFromGeneral }}
                savedNote={t("savedLocally")}
              />
            </>
          )}

          {step === "positions" && (
            <>
              <header className="flex flex-col gap-brand-1">
                <h1 ref={headingRef} tabIndex={-1} className="font-display text-h2 font-bold text-brand-v5-ink outline-none">
                  {t("positionsHeading")}
                </h1>
                <p className="max-w-[58ch] text-body text-brand-v5-muted">{groupMode ? t("positionsLeadGroup") : t("positionsLead")}</p>
              </header>
              {tried.positions && positionsInvalid && positions.length > 0 && (
                <Notice tone="error">{t("positionsErrorSummary", { count: positions.filter((p) => Object.keys(errorsOf(p)).length > 0).length })}</Notice>
              )}
              <p className="text-data text-brand-v5-muted tabular-nums">{t("positionsCount", { count: positions.length, max: REQUEST_CART_MAX_POSITIONS })}</p>
              {positions.length === 0 ? (
                <Notice tone="info">{t("positionsEmpty")}</Notice>
              ) : (
                <ul className="flex flex-col gap-brand-3">
                  {positions.map((position, index) => (
                    <PositionCard
                      key={position.id}
                      position={position}
                      index={index}
                      item={itemFor(position)}
                      context={contextOf(position)}
                      copyTargets={positions
                        .map((other, otherIndex) => ({ other, otherIndex }))
                        .filter(({ other }) => other.id !== position.id)
                        .map(({ other, otherIndex }) => ({
                          id: other.id,
                          label: t("copyTarget", { index: otherIndex + 1, name: itemFor(other)?.name || t("ownProject") }),
                          sameKind: sameKind(contextOf(position), contextOf(other)),
                        }))}
                      errorRow={serverRow?.positionId === position.id ? serverRow.row : undefined}
                      modelChanged={changedPositions.has(position.id)}
                      onCopyRow={(row: CopyableRow, ids) =>
                        setPositions((current) => current.map((p) => (ids.includes(p.id) ? copyRow(p, position, row) : p)))
                      }
                      onCopyPosition={(ids) =>
                        setPositions((current) =>
                          current.map((p) => {
                            if (!ids.includes(p.id)) return p;
                            const rows = sameKind(contextOf(position), contextOf(p)) ? contextOf(position).rows : [];
                            return copyPosition(p, position, rows);
                          }),
                        )
                      }
                      unpublished={Boolean(itemFor(position)?.productId && unpublished.has(itemFor(position)!.productId!))}
                      showErrors={tried.positions}
                      canDuplicate={positions.length < REQUEST_CART_MAX_POSITIONS}
                      inherited={groupMode ? null : general}
                      quarters={quarters}
                      formatQuarter={formatQuarter}
                      files={files[position.id] ?? []}
                      missingFileNames={missingFiles[position.id] ?? []}
                      attachmentLabels={attachmentLabels}
                      onChange={(patch) => {
                        if (serverRow?.positionId === position.id) setServerRow(null);
                        patchPosition(position.id, patch);
                      }}
                      onFilesChange={(next) => setOwnerFiles(position.id, next)}
                      onDismissMissing={() => dismissMissing(position.id)}
                      onDuplicate={() =>
                        setPositions((current) => {
                          const copy = { ...position, id: newPositionId(), note: "", noteOpen: false, fileNames: [] };
                          const next = [...current];
                          next.splice(index + 1, 0, copy);
                          return next;
                        })
                      }
                      onRemove={() => setPositions((current) => current.filter((p) => p.id !== position.id))}
                    />
                  ))}
                </ul>
              )}
              <div className="grid grid-cols-1 gap-brand-2 sm:grid-cols-2">
                <AddTile
                  icon={<Plus className="size-5" aria-hidden="true" />}
                  title={t("addInspiration")}
                  hint={t("addInspirationHint")}
                  disabled={positions.length >= REQUEST_CART_MAX_POSITIONS}
                  href={`/${locale}/results`}
                />
                <AddTile
                  icon={<Pencil className="size-5" aria-hidden="true" />}
                  title={t("addOwnProject")}
                  hint={t("addOwnProjectHint")}
                  disabled={positions.length >= REQUEST_CART_MAX_POSITIONS}
                  onClick={() => setPositions((current) => [...current, emptyPosition(null)])}
                />
              </div>
              {positions.length >= REQUEST_CART_MAX_POSITIONS && <p className="text-data text-brand-v5-muted">{t("positionsFull")}</p>}
              <StepNav
                back={groupMode ? { label: t("backToPanel"), href: `/${locale}/panel/quotes` } : { label: t("back"), onClick: () => goTo("general") }}
                next={{ label: groupMode ? t("nextSendGroup") : t("nextContact"), onClick: nextFromPositions, disabled: positions.length === 0 }}
                savedNote={t("savedLocally")}
              />
            </>
          )}

          {step === "contact" && (
            <>
              <header className="flex flex-col gap-brand-1">
                <h1 ref={headingRef} tabIndex={-1} className="font-display text-h2 font-bold text-brand-v5-ink outline-none">
                  {groupMode ? t("sendGroupHeading") : t("contactHeading")}
                </h1>
                <p className="max-w-[58ch] text-body text-brand-v5-muted">{groupMode ? t("sendGroupLead") : t("contactLead")}</p>
              </header>

              {submitError && <SubmitErrorNotice error={submitError} locale={locale} onBack={() => goTo("positions")} />}

              {!groupMode && (
                <Section title={t("sectionContact")}>
                  <div className="flex flex-col gap-brand-1">
                    <FieldLabel htmlFor="rw-name" required>
                      {t("nameLabel")}
                    </FieldLabel>
                    <TextField id="rw-name" autoComplete="name" maxLength={200} value={contact.name} invalid={tried.contact && !contact.name.trim()} onChange={(event) => updateContact({ name: event.target.value })} />
                    <FieldError>{tried.contact && !contact.name.trim() && t("errorName")}</FieldError>
                  </div>
                  <div className="grid grid-cols-1 gap-brand-3 sm:grid-cols-2">
                    <div className="flex flex-col gap-brand-1">
                      <FieldLabel htmlFor="rw-email" required>
                        {t("emailLabel")}
                      </FieldLabel>
                      <TextField id="rw-email" type="email" autoComplete="email" maxLength={200} value={contact.email} invalid={tried.contact && !EMAIL_PATTERN.test(contact.email.trim())} onChange={(event) => updateContact({ email: event.target.value })} />
                      <FieldError>{tried.contact && !EMAIL_PATTERN.test(contact.email.trim()) && t("errorEmail")}</FieldError>
                    </div>
                    <div className="flex flex-col gap-brand-1">
                      <FieldLabel htmlFor="rw-phone" optionalText={t("optional")}>
                        {t("phoneLabel")}
                      </FieldLabel>
                      <TextField id="rw-phone" type="tel" autoComplete="tel" maxLength={60} value={contact.phone} onChange={(event) => updateContact({ phone: event.target.value })} />
                    </div>
                  </div>
                  <VisibleTo icon={<Lock className="size-4" aria-hidden="true" />}>{t("contactVisibility")}</VisibleTo>
                </Section>
              )}

              {groupMode && groupOverview && (
                <Section title={t("sectionGroupContact")}>
                  <p className="flex items-center gap-brand-1 text-body text-brand-v5-ink">
                    <Mail className="size-4 text-brand-v5-muted" aria-hidden="true" />
                    <span className="font-semibold break-all">{groupOverview.contactEmail}</span>
                  </p>
                  <p className="text-data text-brand-v5-muted">{t("groupContactHint")}</p>
                </Section>
              )}

              {totalFiles > 0 && (
                <div className="flex flex-col gap-brand-1">
                  <p className="rounded-data border border-brand-v5-line px-brand-3 py-brand-2 text-data text-brand-v5-ink">{attachmentLabels.warning}</p>
                  <label className="flex items-start gap-brand-2 text-body text-brand-v5-ink">
                    <input
                      type="checkbox"
                      checked={filesConsent}
                      aria-invalid={tried.contact && !filesConsent ? true : undefined}
                      onChange={(event) => setFilesConsent(event.target.checked)}
                      className="mt-1 size-4 accent-brand-v5-ink"
                    />
                    <span>{attachmentLabels.consentLabel}</span>
                  </label>
                  <FieldError>{tried.contact && !filesConsent && t("errorFilesConsent")}</FieldError>
                </div>
              )}

              <Section title={t("whatNextHeading")}>
                <ol className="flex flex-col">
                  {[
                    [t("whatNext1Title"), t("whatNext1Body", { count: positions.length })],
                    [t("whatNext2Title"), t(groupMode ? "whatNext2BodyGroup" : "whatNext2Body")],
                    [t("whatNext3Title"), t("whatNext3Body")],
                  ].map(([title, body], index, all) => (
                    <li key={title} className="relative grid grid-cols-[2rem_minmax(0,1fr)] gap-brand-2 pb-brand-3">
                      {index < all.length - 1 && <span aria-hidden="true" className="absolute top-8 bottom-1 left-[15px] w-0.5 bg-brand-v5-line" />}
                      <span className="flex size-8 items-center justify-center rounded-full border-2 border-brand-v5-ink bg-brand-v5-surface text-data font-extrabold text-brand-v5-ink">
                        {index + 1}
                      </span>
                      <span className="flex flex-col">
                        <span className="text-body font-semibold text-brand-v5-ink">{title}</span>
                        <span className="text-data text-brand-v5-muted">{body}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </Section>

              <div className="flex flex-col gap-brand-2 rounded-v5-card border border-brand-v5-line p-brand-3 sm:p-brand-4">
                <button
                  type="button"
                  onClick={() => void submit()}
                  disabled={pending}
                  className="focus-ring inline-flex h-12 w-fit items-center gap-brand-1 rounded-v5-pill bg-brand-v5-amber px-brand-4 text-body-l font-semibold text-brand-v5-amber-foreground hover:bg-brand-v5-amber-strong disabled:cursor-wait disabled:opacity-70"
                >
                  {pending ? (
                    <>
                      <Loader2 className="size-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                      {t("sending")}
                    </>
                  ) : (
                    <>
                      {t("send", { count: positions.length })}
                      <ArrowRight className="size-5" aria-hidden="true" />
                    </>
                  )}
                </button>
                <p className="text-data text-brand-v5-muted">{t("sendNoObligation")}</p>
              </div>

              <StepNav back={{ label: t("back"), onClick: () => goTo("positions") }} savedNote={groupMode ? undefined : t("contactSessionOnly")} />
            </>
          )}
        </div>

        <aside aria-label={t("summaryLabel")} className="sticky top-24 hidden flex-col gap-brand-3 rounded-v5-panel bg-brand-v5-line/30 p-brand-4 lg:flex">
          <h2 className="text-label font-extrabold tracking-[0.12em] text-brand-v5-ink uppercase">{t("summaryHeading")}</h2>
          {summary}
        </aside>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------

function Section({ title, lead, info, children }: { title: string; lead?: string; info?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-brand-3 border-t border-brand-v5-line pt-brand-4 first-of-type:border-t-0 first-of-type:pt-0">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-brand-1">
          <h2 className="text-body-l font-extrabold text-brand-v5-ink">{title}</h2>
          {info && <InfoTip topic={title}>{info}</InfoTip>}
        </div>
        {lead && <p className="text-data text-brand-v5-muted">{lead}</p>}
      </div>
      {children}
    </section>
  );
}

function VisibleTo({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-start gap-brand-1 text-data text-brand-v5-muted">
      <span className="mt-0.5 shrink-0">{icon}</span>
      {children}
    </p>
  );
}

function Notice({ tone, children }: { tone: "info" | "error" | "warn"; children: ReactNode }) {
  const styles = {
    info: "bg-brand-v5-line/40 text-brand-v5-ink",
    error: "bg-status-blocked/10 text-brand-v5-ink",
    warn: "bg-brand-v5-amber/15 text-brand-v5-ink",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : undefined} className={`flex items-start gap-brand-2 rounded-data px-brand-3 py-brand-2 text-body ${styles}`}>
      <AlertTriangle className={`mt-0.5 size-5 shrink-0 ${tone === "error" ? "text-status-blocked" : ""}`} aria-hidden="true" />
      <div className="flex-1">{children}</div>
    </div>
  );
}

function SubmitErrorNotice({ error, locale, onBack }: { error: SubmitError; locale: string; onBack: () => void }) {
  const t = useTranslations("RequestWizard");
  const tSpecs = useTranslations("PositionSpecs");
  const back = (
    <button type="button" onClick={onBack} className="focus-ring rounded-data font-semibold underline underline-offset-2">
      {t("backToPositions")}
    </button>
  );
  const panel = (
    <Link href={`/${locale}/panel/quotes`} className="focus-ring rounded-data font-semibold underline underline-offset-2">
      {t("openPanel")}
    </Link>
  );
  if (error.code === "email_limit") {
    return (
      <Notice tone="error">
        <strong>{t("errorNotSent")}</strong> {t("errorEmailLimit", { remaining: error.remaining ?? 0 })}{" "}
        {error.added ? t("errorAddedSoFar", { count: error.added }) : t("errorDataKept")}
        <span className="mt-brand-1 flex flex-wrap gap-brand-3">
          <button type="button" onClick={onBack} className="focus-ring rounded-data font-semibold underline underline-offset-2">
            {t("backToPositions")}
          </button>
          {panel}
        </span>
      </Notice>
    );
  }
  if (error.code === "group_full") {
    return <Notice tone="error">{t("errorGroupFull", { count: error.added ?? 0 })} {panel}</Notice>;
  }
  if (error.code === "not_found") {
    return <Notice tone="error">{t("errorGroupNotFound")} {panel}</Notice>;
  }
  if (error.code === "position_model_changed" && error.positionIndex) {
    return (
      <Notice tone="error">
        {t("errorPositionModelChanged", { index: error.positionIndex })} {back}
      </Notice>
    );
  }
  if (error.code === "subcategory_required" && error.positionIndex) {
    return (
      <Notice tone="error">
        {t("errorPositionSubcategory", { index: error.positionIndex })} {back}
      </Notice>
    );
  }
  if (error.code === "validation" && error.positionIndex) {
    return (
      <Notice tone="error">
        {error.row
          ? t("errorPositionField", { index: error.positionIndex, row: tSpecs(`rows.${error.row}`) })
          : t("errorPositionValue", { index: error.positionIndex })}{" "}
        {back}
      </Notice>
    );
  }
  if (error.code === "validation") {
    return <Notice tone="error">{t("errorValidation")}</Notice>;
  }
  return <Notice tone="error">{t("errorGeneric")}</Notice>;
}

function StepNav({
  back,
  next,
  savedNote,
}: {
  back: { label: string; href?: string; onClick?: () => void };
  next?: { label: string; onClick: () => void; disabled?: boolean };
  savedNote?: string;
}) {
  const backClass =
    "focus-ring inline-flex h-12 items-center gap-brand-1 rounded-v5-pill border border-brand-v5-line bg-brand-v5-surface px-brand-3 text-body font-semibold text-brand-v5-ink hover:border-brand-v5-ink";
  return (
    <div className="flex flex-wrap items-center justify-between gap-brand-2 border-t border-brand-v5-line pt-brand-3">
      {back.href ? (
        <Link href={back.href} className={backClass}>
          <ArrowLeft className="size-5" aria-hidden="true" />
          {back.label}
        </Link>
      ) : (
        <button type="button" onClick={back.onClick} className={backClass}>
          <ArrowLeft className="size-5" aria-hidden="true" />
          {back.label}
        </button>
      )}
      {savedNote && (
        <span className="order-last flex w-full items-center gap-1.5 text-label text-brand-v5-muted sm:order-none sm:w-auto">
          <Check className="size-4 text-status-approved" aria-hidden="true" />
          {savedNote}
        </span>
      )}
      {next && (
        <button
          type="button"
          onClick={next.onClick}
          disabled={next.disabled}
          className="focus-ring inline-flex h-12 items-center gap-brand-1 rounded-v5-pill bg-brand-v5-amber px-brand-4 text-body font-semibold text-brand-v5-amber-foreground hover:bg-brand-v5-amber-strong disabled:cursor-not-allowed disabled:bg-brand-v5-line disabled:text-brand-v5-muted"
        >
          {next.label}
          <ArrowRight className="size-5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function AddTile({
  icon,
  title,
  hint,
  disabled,
  href,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  hint: string;
  disabled?: boolean;
  href?: string;
  onClick?: () => void;
}) {
  const className = `focus-ring flex items-center gap-brand-3 rounded-v5-card border-[1.5px] border-dashed border-brand-v5-line bg-brand-v5-surface p-brand-3 text-left transition-colors ${
    disabled ? "pointer-events-none opacity-50" : "hover:border-brand-v5-ink"
  }`;
  const content = (
    <>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-v5-line/50 text-brand-v5-ink">{icon}</span>
      <span className="flex flex-col">
        <span className="text-body font-semibold text-brand-v5-ink">{title}</span>
        <span className="text-data text-brand-v5-muted">{hint}</span>
      </span>
    </>
  );
  if (href) {
    return (
      <Link href={href} aria-disabled={disabled || undefined} tabIndex={disabled ? -1 : undefined} className={className}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={className}>
      {content}
    </button>
  );
}

interface SentSummary {
  positions: SentPosition[];
  email: string;
  groupMode: boolean;
  pendingReview: boolean;
}

function SentView({
  step,
  jobs,
  sent,
  deadline,
  locale,
  headingRef,
}: {
  step: "sending" | "done";
  jobs: UploadJob[];
  sent: SentSummary | null;
  deadline: string;
  locale: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  const t = useTranslations("RequestWizard");
  const doneCount = jobs.filter((job) => job.status === "done").length;
  const failed = jobs.filter((job) => job.status === "error");
  // Spec 0094 AC-5: zapytanie czekające na zatwierdzenie nie pokazuje terminu ofert.
  const pendingReview = sent?.pendingReview ?? false;

  if (step === "sending") {
    return (
      <section aria-busy="true" className="mx-auto flex w-full max-w-3xl flex-col gap-brand-4 py-brand-4">
        <div className="flex flex-col gap-brand-1">
          <h1 ref={headingRef} tabIndex={-1} className="font-display text-h1 font-bold text-brand-v5-ink outline-none">
            {t("sendingHeading")}
          </h1>
          <p className="text-body-l text-brand-v5-muted">{t("sendingLead")}</p>
        </div>
        <p className="flex items-center gap-brand-2 rounded-v5-card border border-brand-v5-line px-brand-3 py-brand-2 text-body font-semibold text-brand-v5-ink">
          <Check className="size-5 text-status-approved" aria-hidden="true" />
          {t("sendingSaved", { count: sent?.positions.length ?? 0 })}
        </p>
        <div className="flex flex-col gap-brand-1">
          <p className="text-label font-semibold tracking-[0.1em] text-brand-v5-ink uppercase tabular-nums">
            {t("sendingFiles", { done: doneCount, total: jobs.length })}
          </p>
          <ul aria-live="polite" className="flex flex-col divide-y divide-brand-v5-line rounded-v5-card border border-brand-v5-line">
            {jobs.map((job) => (
              <li key={job.key} className="flex flex-col gap-brand-1 px-brand-3 py-brand-2">
                <div className="flex items-center justify-between gap-brand-2 text-data">
                  <span className="min-w-0 break-words">
                    <span className="font-semibold text-brand-v5-ink">{job.file.name}</span>
                    <span className="text-brand-v5-muted"> · {job.where}</span>
                  </span>
                  <span
                    className={`shrink-0 font-semibold tabular-nums ${
                      job.status === "done" ? "text-status-approved" : job.status === "error" ? "text-status-blocked" : "text-brand-v5-muted"
                    }`}
                  >
                    {job.status === "done"
                      ? t("fileDone")
                      : job.status === "error"
                        ? t("fileFailed")
                        : job.status === "uploading"
                          ? `${Math.round((job.progress ?? 0) * 100)}%`
                          : t("fileWaiting")}
                  </span>
                </div>
                {job.status === "uploading" && (
                  <span aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-brand-v5-line">
                    <span className="block h-full rounded-full bg-brand-v5-ink transition-[width]" style={{ width: `${Math.round((job.progress ?? 0) * 100)}%` }} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-brand-4 py-brand-4">
      <span className="flex size-14 items-center justify-center rounded-full bg-status-approved/15 text-status-approved">
        <Check className="size-7" strokeWidth={2.75} aria-hidden="true" />
      </span>
      <div className="flex flex-col gap-brand-1">
        <h1 ref={headingRef} tabIndex={-1} className="font-display text-h1 font-bold text-brand-v5-ink outline-none">
          {t("doneHeading")}
        </h1>
        <p className="max-w-[58ch] text-body-l text-brand-v5-muted">{pendingReview
            ? t("donePendingLead", { count: sent?.positions.length ?? 0 })
            : t("doneLead", { count: sent?.positions.length ?? 0, date: deadline })}</p>
      </div>
      {failed.length > 0 && (
        <Notice tone="warn">
          {t("doneFailedFiles", { names: failed.map((job) => `${job.file.name} (${job.where})`).join(", ") })}
        </Notice>
      )}
      <ul className="flex flex-col divide-y divide-brand-v5-line border-y border-brand-v5-line">
        {(sent?.positions ?? []).map((position, index) => (
          <li key={position.id} className="grid grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-brand-3 py-brand-2">
            <InspirationThumbnail src={position.imageUrl ?? null} className="h-12 w-16 rounded-[8px] text-brand-v5-muted" />
            <span className="min-w-0">
              <span className="block font-semibold break-words text-brand-v5-ink">{position.name}</span>
              <span className="block text-data text-brand-v5-muted">{pendingReview
                  ? t("donePendingPositionMeta", { index: index + 1 })
                  : t("donePositionMeta", { index: index + 1, date: deadline })}</span>
            </span>
            <span className="font-bold text-brand-v5-ink tabular-nums">× {position.unitCount}</span>
          </li>
        ))}
      </ul>
      {sent?.email && (
        <p className="flex items-start gap-brand-2 text-body text-brand-v5-muted">
          <Mail className="mt-1 size-4 shrink-0" aria-hidden="true" />
          <span>{t.rich(sent.groupMode ? "doneEmailGroup" : "doneEmail", { email: sent.email, b: (chunks) => <strong className="break-all text-brand-v5-ink">{chunks}</strong> })}</span>
        </p>
      )}
      <div className="flex flex-wrap gap-brand-2">
        <Link
          href={`/${locale}/panel/quotes`}
          className="focus-ring inline-flex h-12 items-center gap-brand-1 rounded-v5-pill bg-brand-v5-amber px-brand-4 text-body font-semibold text-brand-v5-amber-foreground hover:bg-brand-v5-amber-strong"
        >
          {t("donePanel")}
          <ArrowRight className="size-5" aria-hidden="true" />
        </Link>
        <Link
          href={`/${locale}/results`}
          className="focus-ring inline-flex h-12 items-center rounded-v5-pill border border-brand-v5-line bg-brand-v5-surface px-brand-4 text-body font-semibold text-brand-v5-ink hover:border-brand-v5-ink"
        >
          {t("doneBackToInspirations")}
        </Link>
      </div>
    </section>
  );
}

