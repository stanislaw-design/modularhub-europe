"use client";

import { Check, ChevronDown, CircleDashed, Copy, Info, Pencil, Repeat2, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import type { InquiryAttachmentLabels } from "@/components/inquiry-attachments/labels";
import type { ProductFamily } from "@/lib/data/types";
import { COMPLETION_STANDARDS } from "@/lib/producer-capacity-profile-specs";
import { PLANNABLE_FAMILIES } from "@/lib/product-family-groups";
import { familyHasArea, familyHasStandard } from "@/lib/project-request-group-specs";
import type { CartItem, GeneralDraft, PositionDraft } from "@/lib/request-cart";
import { InspirationThumbnail } from "../InspirationThumbnail";
import { positionErrors } from "./wizard-model";
import { ChoiceTile, Chip, FieldError, AreaField, InfoTip, NumberStepper, QuarterRangePicker } from "./wizard-ui";
import { WizardFiles, type WizardFile } from "./WizardFiles";

interface PositionCardProps {
  position: PositionDraft;
  index: number;
  item: CartItem | undefined;
  unpublished: boolean;
  showErrors: boolean;
  canDuplicate: boolean;
  // Informacje ogólne, z których pozycja dziedziczy; null w trybie inwestycji (dane w grupie).
  inherited: GeneralDraft | null;
  quarters: string[];
  formatQuarter: (id: string) => string;
  files: WizardFile[];
  missingFileNames: string[];
  attachmentLabels: InquiryAttachmentLabels;
  onChange: (patch: Partial<PositionDraft>) => void;
  onFilesChange: (files: WizardFile[]) => void;
  onDismissMissing: () => void;
  onLikePrevious?: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
}

// Spec 0092 AC-9, AC-11, AC-12: jedna pozycja kreatora. Liczba sztuk jest wymagana; terminy
// dziedziczą z informacji ogólnych (widać wartość) i można je nadpisać. Metraż i standard są
// zawsze własne pozycji i zależą od rodziny (spec 0093 AC-1, AC-2): standard tylko w domu,
// metraż w domu i kontenerze.
export function PositionCard({
  position,
  index,
  item,
  unpublished,
  showErrors,
  canDuplicate,
  inherited,
  quarters,
  formatQuarter,
  files,
  missingFileNames,
  attachmentLabels,
  onChange,
  onFilesChange,
  onDismissMissing,
  onLikePrevious,
  onDuplicate,
  onRemove,
}: PositionCardProps) {
  const t = useTranslations("RequestWizard");
  const tOptions = useTranslations("ProjectOptions");
  const own = position.itemKey === null;
  const id = `pos-${position.id}`;
  const family: ProductFamily | null = item?.family ?? position.ownFamily;
  const errors = showErrors ? positionErrors(position, family) : {};
  const hasArea = family !== null && familyHasArea(family);
  const hasStandard = family !== null && familyHasStandard(family);
  const [sizeOpenState, setSizeOpen] = useState(false);
  const [windowsOpenState, setWindowsOpen] = useState(false);
  const [notesOpenState, setNotesOpen] = useState(own || position.noteOpen);
  // Błąd w wierszu albo pliki do ponownego wskazania zawsze rozwijają wiersz.
  const sizeOpen = sizeOpenState || Boolean(errors.area);
  const windowsOpen = windowsOpenState || Boolean(errors.start || errors.delivery);
  const notesOpen = notesOpenState || missingFileNames.length > 0;
  const groupInherited = inherited === null;

  // Terminy widoczne w wierszu: własne pozycji albo dziedziczone z informacji ogólnych.
  const windows = position.overrideWindows || !inherited ? position : inherited;
  // Pierwsza zmiana w dziedziczonym wierszu kopiuje wartości ogólne do pozycji i dopiero na nich
  // nanosi zmianę, więc inwestor edytuje to, co widzi, a nie puste pola.
  function changeWindows(patch: Partial<PositionDraft>) {
    if (position.overrideWindows) return onChange(patch);
    onChange({
      overrideWindows: true,
      startFrom: inherited?.startFrom ?? null,
      startTo: inherited?.startTo ?? null,
      deliveryFrom: inherited?.deliveryFrom ?? null,
      deliveryTo: inherited?.deliveryTo ?? null,
      ...patch,
    });
  }
  function areaText(min: string, max: string): string | null {
    const a = min.trim();
    const b = max.trim();
    if (!a && !b) return null;
    if (a === b || !b) return t("areaExactValue", { value: a });
    if (!a) return t("areaExactValue", { value: b });
    return t("areaRangeValue", { min: a, max: b });
  }
  function quarterRange(from: string | null, to: string | null): string | null {
    if (!from && !to) return null;
    if (from && to && from !== to) return t("rangeValue", { from: formatQuarter(from), to: formatQuarter(to) });
    return formatQuarter((from ?? to)!);
  }

  const rowClass = "grid grid-cols-1 gap-brand-1 border-t border-brand-v5-line py-brand-3 sm:grid-cols-[9.5rem_minmax(0,1fr)] sm:gap-brand-3";
  const keyClass = "pt-1 text-label font-semibold tracking-[0.1em] text-brand-v5-ink uppercase";

  return (
    <li
      id={id}
      className={`flex flex-col rounded-v5-card border bg-brand-v5-surface ${
        errors.units || errors.family ? "border-status-blocked" : "border-brand-v5-line"
      }`}
    >
      <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-brand-3 p-brand-3 sm:grid-cols-[8.25rem_minmax(0,1fr)]">
        <div className="aspect-[4/3] overflow-hidden rounded-[10px] bg-brand-v5-line/40 text-brand-v5-muted">
          {item ? (
            <InspirationThumbnail src={unpublished ? null : (item.imageUrl ?? null)} className="size-full rounded-none" />
          ) : (
            <span className="flex size-full items-center justify-center">
              <Pencil className="size-6" aria-hidden="true" />
            </span>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-label font-semibold tracking-[0.1em] text-brand-v5-muted uppercase tabular-nums">
            {t("positionIndex", { index: index + 1 })}
          </span>
          <h3 data-position-heading tabIndex={-1} className="font-display text-body-l font-bold break-words text-brand-v5-ink outline-none">
            {item?.name || t("ownProject")}
          </h3>
          <span className="text-data text-brand-v5-muted">
            {own ? t("ownProjectMeta") : family ? tOptions(`family.${family}`) : ""}
          </span>
          {unpublished && (
            <p className="mt-brand-1 flex items-start gap-brand-1 rounded-data bg-brand-v5-amber/15 px-brand-2 py-brand-1 text-data text-brand-v5-ink">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {t("unpublishedNote")}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-col px-brand-3">
        {own && (
          <div className={rowClass}>
            <span className={keyClass} id={`${id}-family`}>
              {t("ownFamilyLabel")}
              <span className="text-status-blocked" aria-hidden="true">
                {" "}
                *
              </span>
            </span>
            <div className="flex flex-col gap-brand-1">
              <div role="group" aria-labelledby={`${id}-family`} className="flex flex-wrap gap-brand-1">
                {PLANNABLE_FAMILIES.map((value) => (
                  <Chip key={value} pressed={position.ownFamily === value} onClick={() => onChange({ ownFamily: value })}>
                    {tOptions(`family.${value}`)}
                  </Chip>
                ))}
              </div>
              <FieldError>{errors.family && t(errors.family)}</FieldError>
            </div>
          </div>
        )}

        <div className={rowClass}>
          <span className={keyClass} id={`${id}-units`}>
            {t("unitsLabel")}
            <span className="text-status-blocked" aria-hidden="true">
              {" "}
              *
            </span>
          </span>
          <div className="flex flex-col gap-brand-1">
            <NumberStepper
              value={position.unitCount}
              onChange={(value) => onChange({ unitCount: value, customUnits: false })}
              ariaLabel={t("unitsLabel")}
              decreaseLabel={t("unitsDecrease")}
              increaseLabel={t("unitsIncrease")}
              placeholder={t("unitsPlaceholder")}
              invalid={Boolean(errors.units)}
            />
            <FieldError>{errors.units && t(errors.units)}</FieldError>
          </div>
        </div>

        {hasArea && (
          <ExpandRow
            id={`${id}-size`}
            label={hasStandard ? t("sizeRowLabel") : t("factArea")}
            open={sizeOpen}
            onToggle={() => setSizeOpen((value) => !value)}
            invalid={Boolean(errors.area)}
            facts={
              <>
                <Fact label={t("factArea")} value={areaText(position.areaMin, position.areaMax)} />
                {hasStandard && (
                  <Fact
                    label={t("factStandard")}
                    value={position.completionStandard ? t(`standard.${position.completionStandard}.name`) : null}
                  />
                )}
              </>
            }
          >
            <AreaField
              className="max-w-xs"
              label={<span className="text-data text-brand-v5-muted">{t("areaLabel")}</span>}
              min={position.areaMin}
              max={position.areaMax}
              invalid={Boolean(errors.area)}
              onChange={onChange}
            />
            <FieldError>{errors.area && t(errors.area)}</FieldError>
            {hasStandard && (
              <div role="group" aria-label={t("standardLabel")} className="grid grid-cols-1 gap-brand-2 md:grid-cols-3">
                {COMPLETION_STANDARDS.map((value) => (
                  <ChoiceTile
                    key={value}
                    pressed={position.completionStandard === value}
                    onClick={() => onChange({ completionStandard: position.completionStandard === value ? null : value })}
                    title={t(`standard.${value}.name`)}
                    description={t(`standard.${value}.description`)}
                  />
                ))}
              </div>
            )}
          </ExpandRow>
        )}

        <ExpandRow
          id={`${id}-windows`}
          label={t("windowsRowLabel")}
          open={windowsOpen}
          onToggle={() => setWindowsOpen((value) => !value)}
          invalid={Boolean(errors.start || errors.delivery)}
          facts={
            groupInherited && !position.overrideWindows ? null : (
              <>
                <Fact label={t("factStart")} value={quarterRange(windows.startFrom, windows.startTo)} />
                <Fact label={t("factDelivery")} value={quarterRange(windows.deliveryFrom, windows.deliveryTo)} />
              </>
            )
          }
          source={<Source own={position.overrideWindows} group={inherited === null} />}
        >
          <EditHeader own={position.overrideWindows} onReset={() => onChange({ overrideWindows: false })} />
          <div className="grid grid-cols-1 gap-brand-3 2xl:grid-cols-2">
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 flex items-center gap-1 text-data text-brand-v5-muted">
                {t("startLabel")}
                <InfoTip topic={t("startLabel")}>{t("startInfo")}</InfoTip>
              </legend>
              <QuarterRangePicker
                from={windows.startFrom}
                to={windows.startTo}
                onChange={({ from, to }) => changeWindows({ startFrom: from, startTo: to })}
                quarters={quarters}
                formatQuarter={formatQuarter}
                ariaLabel={t("startLabel")}
                invalid={Boolean(errors.start)}
              />
              <FieldError>{errors.start && t(errors.start)}</FieldError>
            </fieldset>
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 flex items-center gap-1 text-data text-brand-v5-muted">
                {t("deliveryLabel")}
                <InfoTip topic={t("deliveryLabel")}>{t("deliveryInfo")}</InfoTip>
              </legend>
              <QuarterRangePicker
                from={windows.deliveryFrom}
                to={windows.deliveryTo}
                onChange={({ from, to }) => changeWindows({ deliveryFrom: from, deliveryTo: to })}
                quarters={quarters}
                formatQuarter={formatQuarter}
                ariaLabel={t("deliveryLabel")}
                dimBefore={windows.startFrom ?? windows.startTo}
                invalid={Boolean(errors.delivery)}
              />
              <FieldError>{errors.delivery && t(errors.delivery)}</FieldError>
            </fieldset>
          </div>
        </ExpandRow>

        <ExpandRow
          id={`${id}-notes`}
          label={own ? t("ownNotesLabel") : t("notesLabel")}
          open={notesOpen}
          onToggle={() => setNotesOpen((value) => !value)}
          facts={
            <>
              <Fact label={t("factNote")} value={position.note.trim() ? shorten(position.note.trim()) : null} />
              <Fact label={t("factFiles")} value={files.length > 0 ? t("factFilesValue", { count: files.length }) : null} />
            </>
          }
        >
          <textarea
            aria-label={own ? t("ownNotesLabel") : t("notesLabel")}
            value={position.note}
            maxLength={4000}
            placeholder={own ? t("ownNotesPlaceholder") : t("notesPlaceholder")}
            onChange={(event) => onChange({ note: event.target.value })}
            className="focus-ring min-h-20 w-full rounded-data border border-brand-v5-line bg-brand-v5-surface px-brand-2 py-brand-2 text-body text-brand-v5-ink placeholder:text-brand-v5-muted/70 hover:border-brand-v5-muted"
          />
          <WizardFiles
            idPrefix={id}
            files={files}
            onChange={onFilesChange}
            missingNames={missingFileNames}
            onDismissMissing={onDismissMissing}
            labels={attachmentLabels}
          />
        </ExpandRow>
      </div>

      <div className="flex flex-wrap items-center gap-x-brand-3 gap-y-1 rounded-b-v5-card border-t border-brand-v5-line bg-brand-v5-line/25 px-brand-3 py-brand-2">
        {onLikePrevious && (
          <FooterAction icon={<Repeat2 className="size-4" aria-hidden="true" />} onClick={onLikePrevious}>
            {t("likePrevious")}
          </FooterAction>
        )}
        {!own && canDuplicate && (
          <FooterAction icon={<Copy className="size-4" aria-hidden="true" />} onClick={onDuplicate}>
            {t("duplicate")}
          </FooterAction>
        )}
        <FooterAction icon={<Trash2 className="size-4" aria-hidden="true" />} onClick={onRemove} className="ml-auto hover:text-status-blocked">
          {t("removePosition")}
        </FooterAction>
      </div>
    </li>
  );
}

// Wiersz karty pozycji do rozwinięcia: w nagłówku etykieta, stan pól (ustawione albo nie) i
// źródło wartości, po kliknięciu edycja. Zastępuje dawny link „Zmień dla tej pozycji”.
function ExpandRow({
  id,
  label,
  open,
  onToggle,
  invalid,
  facts,
  source,
  children,
}: {
  id: string;
  label: string;
  open: boolean;
  onToggle: () => void;
  invalid?: boolean;
  facts: ReactNode;
  source?: ReactNode;
  children: ReactNode;
}) {
  const panelId = `${id}-panel`;
  return (
    <div className="border-t border-brand-v5-line">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
        className="focus-ring group flex w-full items-start gap-brand-2 rounded-data py-brand-3 text-left"
      >
        <span className="grid min-w-0 flex-1 grid-cols-1 gap-brand-1 sm:grid-cols-[9.5rem_minmax(0,1fr)] sm:gap-brand-3">
          <span className={`pt-0.5 text-label font-semibold tracking-[0.1em] uppercase ${invalid ? "text-status-blocked" : "text-brand-v5-ink"}`}>
            {label}
          </span>
          <span className="flex min-w-0 flex-col gap-brand-1">
            {facts && <span className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:gap-x-brand-4">{facts}</span>}
            {source}
          </span>
        </span>
        <ChevronDown
          className={`mt-0.5 size-5 shrink-0 text-brand-v5-muted transition-transform duration-200 group-hover:text-brand-v5-ink ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>
      <div id={panelId} hidden={!open} className="pb-brand-3 sm:grid sm:grid-cols-[9.5rem_minmax(0,1fr)] sm:gap-brand-3">
        <span aria-hidden="true" className="hidden sm:block" />
        <div className="flex min-w-0 flex-col gap-brand-2">{children}</div>
      </div>
    </div>
  );
}

// Jedno pole w nagłówku wiersza: ikona i tekst mówią, czy jest ustawione (nie sam kolor).
function Fact({ label, value }: { label: string; value: string | null }) {
  const t = useTranslations("RequestWizard");
  return (
    <span className="inline-flex min-w-0 items-start gap-1.5 text-body">
      {value ? (
        <Check className="mt-1 size-4 shrink-0 text-status-approved" strokeWidth={2.5} aria-hidden="true" />
      ) : (
        <CircleDashed className="mt-1 size-4 shrink-0 text-brand-v5-muted" aria-hidden="true" />
      )}
      <span className="min-w-0">
        <span className="text-brand-v5-muted">{label}: </span>
        <span className={value ? "font-semibold break-words text-brand-v5-ink tabular-nums" : "text-brand-v5-muted"}>{value ?? t("notGiven")}</span>
      </span>
    </span>
  );
}

function Source({ own, group }: { own: boolean; group: boolean }) {
  const t = useTranslations("RequestWizard");
  if (own) {
    return (
      <span className="inline-flex w-fit items-center gap-1 rounded-v5-pill bg-brand-v5-amber/20 px-2.5 py-0.5 text-label font-semibold text-brand-v5-ink">
        <Pencil className="size-3" aria-hidden="true" />
        {t("ownSettingsTag")}
      </span>
    );
  }
  return <span className="text-data text-brand-v5-muted">{group ? t("inheritedFromGroup") : t("inheritedFrom")}</span>;
}

function EditHeader({ own, onReset }: { own: boolean; onReset: () => void }) {
  const t = useTranslations("RequestWizard");
  return own ? (
    <button type="button" onClick={onReset} className="focus-ring w-fit rounded-data text-data font-semibold text-brand-v5-ink underline underline-offset-2">
      {t("backToGeneral")}
    </button>
  ) : (
    <p className="text-data text-brand-v5-muted">{t("editForPositionHint")}</p>
  );
}

function shorten(text: string, max = 60): string {
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

function FooterAction({
  icon,
  onClick,
  children,
  className = "",
}: {
  icon: ReactNode;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`focus-ring inline-flex items-center gap-1.5 rounded-data py-1 text-data font-semibold text-brand-v5-muted hover:text-brand-v5-ink ${className}`}
    >
      {icon}
      {children}
    </button>
  );
}
