"use client";

import { Copy, Info, Pencil, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import type { InquiryAttachmentLabels } from "@/components/inquiry-attachments/labels";
import { COMPLETION_STANDARDS } from "@/lib/producer-capacity-profile-specs";
import { PLANNABLE_FAMILIES } from "@/lib/product-family-groups";
import { PICKABLE_SUBCATEGORIES, type PositionRowId } from "@/lib/project-request-position-specs";
import type { CartItem, GeneralDraft, PositionDraft } from "@/lib/request-cart";
import { InspirationThumbnail } from "../InspirationThumbnail";
import { CopyMenu, ExpandRow, Fact, isSpecRow, OriginTag, SpecRow, type CopyTarget } from "./FamilyRows";
import { positionErrors, rowOriginFor, type CopyableRow, type PositionContext } from "./wizard-model";
import { ChoiceTile, Chip, FieldError, AreaField, InfoTip, NumberStepper, QuarterRangePicker } from "./wizard-ui";
import { WizardFiles, type WizardFile } from "./WizardFiles";

// Inna pozycja kreatora, do której można kopiować (AC-13, AC-14).
export interface PositionCopyTarget {
  id: string;
  label: string;
  sameKind: boolean;
}

interface PositionCardProps {
  position: PositionDraft;
  index: number;
  item: CartItem | undefined;
  context: PositionContext;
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
  copyTargets: PositionCopyTarget[];
  // AC-12: wiersz wskazany przez serwer po odrzuconej wysyłce; model zmienił się w katalogu.
  errorRow?: PositionRowId;
  modelChanged?: boolean;
  onChange: (patch: Partial<PositionDraft>) => void;
  onCopyRow: (row: CopyableRow, targetIds: string[]) => void;
  onCopyPosition: (targetIds: string[]) => void;
  onFilesChange: (files: WizardFile[]) => void;
  onDismissMissing: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
}

// Spec 0092 AC-9, AC-11, AC-12 i spec 0093 AC-7, AC-9, AC-10, AC-13, AC-14: jedna pozycja kreatora.
// Liczba sztuk jest wymagana. Wiersze rodziny zależą od rodzaju pozycji (rodzina i podkategoria),
// startują od wartości modelu i dają się kopiować do pozycji tego samego rodzaju. Terminy
// dziedziczą z informacji ogólnych (widać wartość) i można je nadpisać.
export function PositionCard({
  position,
  index,
  item,
  context,
  unpublished,
  showErrors,
  canDuplicate,
  inherited,
  quarters,
  formatQuarter,
  files,
  missingFileNames,
  attachmentLabels,
  copyTargets,
  errorRow,
  modelChanged,
  onChange,
  onCopyRow,
  onCopyPosition,
  onFilesChange,
  onDismissMissing,
  onDuplicate,
  onRemove,
}: PositionCardProps) {
  const t = useTranslations("RequestWizard");
  const tOptions = useTranslations("ProjectOptions");
  const tSpecs = useTranslations("PositionSpecs");
  const locale = useLocale();
  const own = position.itemKey === null;
  const id = `pos-${position.id}`;
  const { family, kind, model, rows } = context;
  const errors = showErrors ? positionErrors(position, context) : {};
  const [areaOpenState, setAreaOpen] = useState(false);
  const [standardOpenState, setStandardOpen] = useState(false);
  const [windowsOpenState, setWindowsOpen] = useState(false);
  const [notesOpenState, setNotesOpen] = useState(own || position.noteOpen);
  // Błąd w wierszu albo pliki do ponownego wskazania zawsze rozwijają wiersz.
  const areaOpen = areaOpenState || Boolean(errors.area) || errorRow === "area";
  const standardOpen = standardOpenState || errorRow === "standard";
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
  // Każda zmiana wartości potwierdza rodzaj, dla którego wartości są wpisane (AC-12).
  function changeSpecs(patch: Partial<PositionDraft>) {
    onChange(kind ? { ...patch, specKind: kind } : patch);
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

  // AC-13: wiersz rodziny tylko do pozycji tego samego rodzaju, terminy do każdej.
  function rowCopy(row: CopyableRow, rowLabel: string): ReactNode {
    const targets: CopyTarget[] = copyTargets.map((target) => {
      const allowed = row === "windows" || target.sameKind;
      return { id: target.id, label: target.label, disabled: !allowed, note: allowed ? undefined : t("copyOtherKind") };
    });
    return <CopyMenu buttonLabel={t("copyRow")} heading={t("copyRowTo", { row: rowLabel })} targets={targets} onApply={(ids) => onCopyRow(row, ids)} />;
  }
  const positionCopyTargets: CopyTarget[] = copyTargets.map((target) => ({
    id: target.id,
    label: target.label,
    note: target.sameKind ? undefined : t("copyOtherKindWindows"),
  }));

  const rowClass = "grid grid-cols-1 gap-brand-1 border-t border-brand-v5-line py-brand-3 sm:grid-cols-[9.5rem_minmax(0,1fr)] sm:gap-brand-3";
  const keyClass = "pt-1 text-label font-semibold tracking-[0.1em] text-brand-v5-ink uppercase";
  const subcategoryLabel = context.subcategory ? tSpecs(`subcategory.${context.subcategory}` as Parameters<typeof tSpecs>[0]) : null;

  return (
    <li
      id={id}
      className={`flex flex-col rounded-v5-card border bg-brand-v5-surface ${
        errors.units || errors.family || errors.subcategory ? "border-status-blocked" : "border-brand-v5-line"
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
            {own ? t("ownProjectMeta") : family ? [tOptions(`family.${family}`), subcategoryLabel].filter(Boolean).join(" · ") : ""}
          </span>
          {unpublished && (
            <p className="mt-brand-1 flex items-start gap-brand-1 rounded-data bg-brand-v5-amber/15 px-brand-2 py-brand-1 text-data text-brand-v5-ink">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {t("unpublishedNote")}
            </p>
          )}
          {modelChanged && (
            <p role="status" className="mt-brand-1 flex items-start gap-brand-1 rounded-data bg-brand-v5-amber/15 px-brand-2 py-brand-1 text-data text-brand-v5-ink">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {t("modelChangedNote")}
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
                  <Chip
                    key={value}
                    pressed={position.ownFamily === value}
                    // Inna rodzina to inne wiersze: wartości i podkategoria zaczynają od nowa.
                    onClick={() => position.ownFamily !== value && onChange({ ownFamily: value, subcategory: null, specs: {} })}
                  >
                    {tOptions(`family.${value}`)}
                  </Chip>
                ))}
              </div>
              <FieldError>{errors.family && t(errors.family)}</FieldError>
            </div>
          </div>
        )}

        {context.needsSubcategory && family && (
          <div className={rowClass}>
            <span className={keyClass} id={`${id}-subcategory`}>
              {t("subcategoryLabel")}
              <span className="text-status-blocked" aria-hidden="true">
                {" "}
                *
              </span>
            </span>
            <div className="flex flex-col gap-brand-1">
              <div role="group" aria-labelledby={`${id}-subcategory`} className="flex flex-wrap gap-brand-1">
                {(PICKABLE_SUBCATEGORIES[family] ?? []).map((value) => (
                  <Chip
                    key={value}
                    pressed={context.subcategory === value}
                    onClick={() => context.subcategory !== value && onChange({ subcategory: value, specs: {} })}
                  >
                    {tSpecs(`subcategory.${value}` as Parameters<typeof tSpecs>[0])}
                  </Chip>
                ))}
              </div>
              <FieldError>{errors.subcategory && t(errors.subcategory)}</FieldError>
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

        {rows.map((row) => {
          if (row === "area") {
            return (
              <ExpandRow
                key={row}
                id={`${id}-area`}
                label={tSpecs("rows.area")}
                open={areaOpen}
                onToggle={() => setAreaOpen((value) => !value)}
                invalid={Boolean(errors.area) || errorRow === "area"}
                facts={<Fact value={areaText(position.areaMin, position.areaMax)} empty={tSpecs("noPreference")} />}
                source={<OriginTag origin={rowOriginFor("area", position, model)} />}
              >
                <AreaField
                  className="max-w-xs"
                  label={<span className="text-data text-brand-v5-muted">{t("areaLabel")}</span>}
                  min={position.areaMin}
                  max={position.areaMax}
                  invalid={Boolean(errors.area)}
                  onChange={changeSpecs}
                />
                <FieldError>{errors.area && t(errors.area)}</FieldError>
                {rowCopy("area", tSpecs("rows.area"))}
              </ExpandRow>
            );
          }
          if (row === "standard") {
            return (
              <ExpandRow
                key={row}
                id={`${id}-standard`}
                label={tSpecs("rows.standard")}
                open={standardOpen}
                onToggle={() => setStandardOpen((value) => !value)}
                invalid={errorRow === "standard"}
                facts={
                  <Fact
                    value={position.completionStandard ? t(`standard.${position.completionStandard}.name`) : null}
                    empty={tSpecs("noPreference")}
                  />
                }
                source={<OriginTag origin={rowOriginFor("standard", position, model)} />}
                fullWidth
              >
                <div role="group" aria-label={t("standardLabel")} className="grid grid-cols-1 gap-brand-2 md:grid-cols-3">
                  {COMPLETION_STANDARDS.map((value) => (
                    <ChoiceTile
                      key={value}
                      pressed={position.completionStandard === value}
                      onClick={() => changeSpecs({ completionStandard: position.completionStandard === value ? null : value })}
                      title={t(`standard.${value}.name`)}
                      description={t(`standard.${value}.description`)}
                    />
                  ))}
                </div>
                {rowCopy("standard", tSpecs("rows.standard"))}
              </ExpandRow>
            );
          }
          if (!kind || !isSpecRow(row)) return null;
          return (
            <SpecRow
              key={row}
              id={id}
              row={row}
              kind={kind}
              specs={position.specs}
              origin={rowOriginFor(row, position, model)}
              invalid={errorRow === row}
              locale={locale}
              onChange={(specs) => changeSpecs({ specs })}
              copy={rowCopy(row, tSpecs(`rows.${row}`))}
            />
          );
        })}
        {errors.specs && !errorRow && (
          <p className="pb-brand-2">
            <FieldError>{t(errors.specs)}</FieldError>
          </p>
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
          {rowCopy("windows", t("windowsRowLabel"))}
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

      <div className="flex flex-wrap items-start gap-x-brand-3 gap-y-1 rounded-b-v5-card border-t border-brand-v5-line bg-brand-v5-line/25 px-brand-3 py-brand-2">
        <CopyMenu buttonLabel={t("copyPosition")} heading={t("copyPositionTo")} targets={positionCopyTargets} onApply={onCopyPosition} />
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
