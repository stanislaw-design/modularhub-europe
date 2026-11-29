"use client";

import { Check, ChevronDown, CircleDashed, Copy, Pencil, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type ReactNode } from "react";
import {
  OUTDOOR_KITCHEN_EQUIPMENT_KEYS,
  OUTDOOR_KITCHEN_TYPES,
  SPA_HEATING_TYPES,
} from "@/lib/product-technical-specs";
import {
  CONTAINER_CLIMATE,
  CONTAINER_CONNECTIONS,
  CONTAINER_IN_MODULE,
  CONTAINER_KITCHEN_SCOPES,
  CONTAINER_PURPOSES,
  ENERGY_CLASS_MIN,
  HOUSE_HEAT_SOURCES,
  HOUSE_VENTILATION,
  JACUZZI_PLACEMENTS,
  SAUNA_HEATERS,
  YES_NO,
  type PositionKind,
  type PositionRowId,
  type RowOrigin,
  type SpecValue,
  type SpecValues,
} from "@/lib/project-request-position-specs";
import { Chip, NumberStepper } from "./wizard-ui";

// Spec 0093 AC-9, AC-10, AC-13: wiersze rodziny w karcie pozycji. Każdy wiersz jest opcjonalny,
// startuje od „bez preferencji” (albo od wartości modelu) i nie ma pola na własny tekst.

type FieldSpec =
  | { key: string; type: "int"; min: number; max: number }
  | { key: string; type: "enum"; values: readonly string[]; group: string | null }
  | { key: string; type: "list"; values: readonly string[]; group: string }
  | { key: string; type: "flag" }
  | { key: string; type: "decimal"; min: number; max: number; step: number };

type SpecRowId = Exclude<PositionRowId, "area" | "standard">;

function fieldsFor(row: SpecRowId, kind: PositionKind): FieldSpec[] {
  switch (row) {
    case "rooms":
      return [
        { key: "bedrooms", type: "int", min: 1, max: 20 },
        { key: "bathrooms", type: "int", min: 1, max: 10 },
      ];
    case "houseTech":
      return [
        { key: "heatSource", type: "enum", values: HOUSE_HEAT_SOURCES, group: "heatSource" },
        { key: "ventilation", type: "enum", values: HOUSE_VENTILATION, group: "ventilation" },
        { key: "energyClassMin", type: "enum", values: ENERGY_CLASS_MIN, group: null },
      ];
    case "seats":
      return [{ key: "seats", type: "int", min: 1, max: kind === "jacuzzi" ? 20 : 30 }];
    case "saunaHeating":
      return [
        { key: "heater", type: "enum", values: SAUNA_HEATERS, group: "heater" },
        { key: "infraredPanels", type: "flag" },
      ];
    case "antechamber":
      return [{ key: "antechamber", type: "enum", values: YES_NO, group: "yesNo" }];
    case "waterHeating":
      return [{ key: "waterHeating", type: "enum", values: SPA_HEATING_TYPES, group: "waterHeating" }];
    case "placement":
      return [{ key: "placement", type: "enum", values: JACUZZI_PLACEMENTS, group: "placement" }];
    case "sleepingPlaces":
      return [{ key: "sleepingPlaces", type: "int", min: 1, max: 20 }];
    case "inModule":
      return [{ key: "inModule", type: "list", values: CONTAINER_IN_MODULE, group: "inModule" }];
    case "kitchenScope":
      return [{ key: "kitchenScope", type: "enum", values: CONTAINER_KITCHEN_SCOPES, group: "kitchenScope" }];
    case "connections":
      return [{ key: "connections", type: "list", values: CONTAINER_CONNECTIONS, group: "connections" }];
    case "purpose":
      return [{ key: "purpose", type: "enum", values: CONTAINER_PURPOSES, group: "purpose" }];
    case "climate":
      return [{ key: "climate", type: "list", values: CONTAINER_CLIMATE, group: "climate" }];
    case "kitchenType":
      return [{ key: "kitchenType", type: "enum", values: OUTDOOR_KITCHEN_TYPES, group: "kitchenType" }];
    case "equipment":
      return [{ key: "equipment", type: "list", values: OUTDOOR_KITCHEN_EQUIPMENT_KEYS, group: "equipment" }];
    case "lengthM":
      return [{ key: "lengthM", type: "decimal", min: 0.5, max: 30, step: 0.1 }];
  }
}

const VALUE_GROUPS: Record<string, string | null> = {
  heatSource: "heatSource",
  ventilation: "ventilation",
  energyClassMin: null,
  heater: "heater",
  antechamber: "yesNo",
  waterHeating: "waterHeating",
  placement: "placement",
  inModule: "inModule",
  kitchenScope: "kitchenScope",
  connections: "connections",
  purpose: "purpose",
  climate: "climate",
  kitchenType: "kitchenType",
  equipment: "equipment",
};

type Translate = ReturnType<typeof useTranslations<"PositionSpecs">>;

// Tekst jednej wartości (wspólny dla kreatora i widoku zapytania). Listy po przecinku, liczby w
// zapisie języka strony.
export function formatSpecValue(t: Translate, key: string, value: SpecValue | undefined, locale?: string): string | null {
  if (value === undefined) return null;
  const label = (one: string) => {
    const group = VALUE_GROUPS[key];
    return group ? t(`values.${group}.${one}` as Parameters<Translate>[0]) : one;
  };
  if (Array.isArray(value)) return value.length ? value.map(label).join(", ") : null;
  if (key === "infraredPanels") return value === true ? t("values.yesNo.yes") : null;
  if (key === "lengthM" && typeof value === "number") return t("lengthValue", { value: value.toLocaleString(locale) });
  if (typeof value === "number") return value.toLocaleString(locale);
  if (typeof value === "string") return label(value);
  return null;
}

export function isSpecRow(row: PositionRowId): row is SpecRowId {
  return row !== "area" && row !== "standard";
}

// --- wiersz do rozwinięcia --------------------------------------------------------------------

export function ExpandRow({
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
    <div className="border-t border-brand-v5-line" data-row={id}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
        data-invalid={invalid ? "true" : undefined}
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
export function Fact({ label, value, empty }: { label?: string; value: string | null; empty?: string }) {
  const t = useTranslations("RequestWizard");
  return (
    <span className="inline-flex min-w-0 items-start gap-1.5 text-body">
      {value ? (
        <Check className="mt-1 size-4 shrink-0 text-status-approved" strokeWidth={2.5} aria-hidden="true" />
      ) : (
        <CircleDashed className="mt-1 size-4 shrink-0 text-brand-v5-muted" aria-hidden="true" />
      )}
      <span className="min-w-0">
        {label && <span className="text-brand-v5-muted">{label}: </span>}
        <span className={value ? "font-semibold break-words text-brand-v5-ink tabular-nums" : "text-brand-v5-muted"}>
          {value ?? empty ?? t("notGiven")}
        </span>
      </span>
    </span>
  );
}

// AC-10: dopisek „z modelu” albo „zmienione przez Ciebie”, ikona plus tekst.
export function OriginTag({ origin }: { origin: RowOrigin | null }) {
  const t = useTranslations("PositionSpecs");
  if (!origin) return null;
  if (origin === "model") {
    return (
      <span className="inline-flex w-fit items-center gap-1 text-data text-brand-v5-muted">
        <Sparkles className="size-3.5" aria-hidden="true" />
        {t("originModel")}
      </span>
    );
  }
  return (
    <span className="inline-flex w-fit items-center gap-1 rounded-v5-pill bg-brand-v5-amber/20 px-2.5 py-0.5 text-label font-semibold text-brand-v5-ink">
      <Pencil className="size-3" aria-hidden="true" />
      {t("originChanged")}
    </span>
  );
}

// --- kopiowanie (AC-13, AC-14) ----------------------------------------------------------------

export interface CopyTarget {
  id: string;
  label: string;
  // Powód wyszarzenia; brak znaczy, że pozycja przyjmie kopię w całości.
  note?: string;
  disabled?: boolean;
}

export function CopyMenu({
  buttonLabel,
  heading,
  targets,
  onApply,
  className = "",
}: {
  buttonLabel: string;
  heading: string;
  targets: CopyTarget[];
  onApply: (ids: string[]) => void;
  className?: string;
}) {
  const t = useTranslations("RequestWizard");
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [done, setDone] = useState<number | null>(null);
  const headingId = useId();
  if (targets.length === 0) return null;
  return (
    <div className={`flex flex-col gap-brand-1 ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen((value) => !value);
          setPicked([]);
          setDone(null);
        }}
        className="focus-ring inline-flex w-fit items-center gap-1.5 rounded-data py-1 text-data font-semibold text-brand-v5-muted hover:text-brand-v5-ink"
      >
        <Copy className="size-4" aria-hidden="true" />
        {buttonLabel}
      </button>
      {done !== null && !open && (
        <p role="status" className="text-data text-brand-v5-muted">
          {t("copyDone", { count: done })}
        </p>
      )}
      {open && (
        <fieldset aria-labelledby={headingId} className="flex flex-col gap-brand-1 rounded-data border border-brand-v5-line bg-brand-v5-line/15 p-brand-2">
          <legend id={headingId} className="px-1 text-data font-semibold text-brand-v5-ink">
            {heading}
          </legend>
          {targets.map((target) => (
            <label key={target.id} className={`flex items-start gap-brand-1 text-body ${target.disabled ? "text-brand-v5-muted" : "text-brand-v5-ink"}`}>
              <input
                type="checkbox"
                className="focus-ring mt-1 size-4"
                disabled={target.disabled}
                checked={picked.includes(target.id)}
                onChange={(event) =>
                  setPicked((current) => (event.target.checked ? [...current, target.id] : current.filter((id) => id !== target.id)))
                }
              />
              <span>
                {target.label}
                {target.note && <span className="block text-data text-brand-v5-muted">{target.note}</span>}
              </span>
            </label>
          ))}
          <span className="mt-brand-1 flex flex-wrap gap-brand-2">
            <button
              type="button"
              disabled={picked.length === 0}
              onClick={() => {
                onApply(picked);
                setDone(picked.length);
                setOpen(false);
              }}
              className="focus-ring rounded-v5-pill bg-brand-v5-ink px-brand-3 py-1.5 text-data font-semibold text-brand-v5-surface disabled:opacity-40"
            >
              {t("copyApply")}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="focus-ring rounded-data text-data font-semibold text-brand-v5-ink underline underline-offset-2">
              {t("copyCancel")}
            </button>
          </span>
        </fieldset>
      )}
    </div>
  );
}

// --- wiersz rodziny ---------------------------------------------------------------------------

export function SpecRow({
  id,
  row,
  kind,
  specs,
  origin,
  invalid,
  forceOpen,
  locale,
  onChange,
  copy,
}: {
  id: string;
  row: SpecRowId;
  kind: PositionKind;
  specs: SpecValues;
  origin: RowOrigin | null;
  invalid?: boolean;
  forceOpen?: boolean;
  locale?: string;
  onChange: (next: SpecValues) => void;
  copy?: ReactNode;
}) {
  const t = useTranslations("PositionSpecs");
  const [openState, setOpen] = useState(false);
  const open = openState || Boolean(forceOpen) || Boolean(invalid);
  const fields = fieldsFor(row, kind);
  const single = fields.length === 1;

  function set(key: string, value: SpecValue | undefined) {
    const next = { ...specs };
    if (value === undefined || (Array.isArray(value) && value.length === 0)) delete next[key];
    else next[key] = value;
    onChange(next);
  }

  return (
    <ExpandRow
      id={`${id}-${row}`}
      label={t(`rows.${row}`)}
      open={open}
      onToggle={() => setOpen((value) => !value)}
      invalid={invalid}
      facts={fields.map((field) => (
        <Fact
          key={field.key}
          label={single ? undefined : t(`fields.${field.key}` as Parameters<typeof t>[0])}
          value={formatSpecValue(t, field.key, specs[field.key], locale)}
          empty={t("noPreference")}
        />
      ))}
      source={<OriginTag origin={origin} />}
    >
      {fields.map((field) => (
        <FieldEditor key={field.key} field={field} single={single} value={specs[field.key]} onChange={(value) => set(field.key, value)} />
      ))}
      {copy}
    </ExpandRow>
  );
}

function FieldEditor({
  field,
  single,
  value,
  onChange,
}: {
  field: FieldSpec;
  single: boolean;
  value: SpecValue | undefined;
  onChange: (value: SpecValue | undefined) => void;
}) {
  const t = useTranslations("PositionSpecs");
  const tWizard = useTranslations("RequestWizard");
  const labelId = useId();
  const label = single && field.type !== "decimal" ? null : t(`fields.${field.key}` as Parameters<typeof t>[0]);
  const valueLabel = (group: string | null, one: string) => (group ? t(`values.${group}.${one}` as Parameters<typeof t>[0]) : one);

  let control: ReactNode;
  switch (field.type) {
    case "int":
      control = (
        <NumberStepper
          value={typeof value === "number" ? value : null}
          onChange={(next) => onChange(next === null ? undefined : Math.min(field.max, Math.max(field.min, next)))}
          min={field.min}
          max={field.max}
          ariaLabel={t(`fields.${field.key}` as Parameters<typeof t>[0])}
          decreaseLabel={tWizard("unitsDecrease")}
          increaseLabel={tWizard("unitsIncrease")}
          placeholder={t("noPreference")}
        />
      );
      break;
    case "enum":
      control = (
        <div role="group" aria-labelledby={label ? labelId : undefined} className="flex flex-wrap gap-brand-1">
          {field.values.map((one) => (
            <Chip key={one} pressed={value === one} onClick={() => onChange(value === one ? undefined : one)}>
              {valueLabel(field.group, one)}
            </Chip>
          ))}
        </div>
      );
      break;
    case "list": {
      const current = Array.isArray(value) ? value : [];
      control = (
        <div role="group" aria-labelledby={label ? labelId : undefined} className="flex flex-wrap gap-brand-1">
          {field.values.map((one) => (
            <Chip
              key={one}
              pressed={current.includes(one)}
              onClick={() => onChange(current.includes(one) ? current.filter((v) => v !== one) : [...current, one])}
            >
              {valueLabel(field.group, one)}
            </Chip>
          ))}
        </div>
      );
      break;
    }
    case "flag":
      control = (
        <Chip pressed={value === true} onClick={() => onChange(value === true ? undefined : true)}>
          {t("infraredOn")}
        </Chip>
      );
      break;
    case "decimal":
      control = (
        <input
          id={labelId}
          type="number"
          inputMode="decimal"
          min={field.min}
          max={field.max}
          step={field.step}
          value={typeof value === "number" ? String(value) : ""}
          placeholder={t("noPreference")}
          onChange={(event) => {
            const raw = event.target.value.replace(",", ".").trim();
            const number = Number(raw);
            onChange(raw && Number.isFinite(number) ? number : undefined);
          }}
          className="focus-ring h-11 w-32 rounded-data border border-brand-v5-line bg-brand-v5-surface px-brand-2 text-body text-brand-v5-ink tabular-nums hover:border-brand-v5-muted"
        />
      );
      break;
  }
  return (
    <div className="flex flex-col gap-1">
      {label &&
        (field.type === "decimal" ? (
          <label htmlFor={labelId} className="text-data text-brand-v5-muted">
            {label}
          </label>
        ) : (
          <span id={labelId} className="text-data text-brand-v5-muted">
            {label}
          </span>
        ))}
      {control}
    </div>
  );
}
