"use client";

import { Check, Info, Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

// Spec 0092 kawałek 2: drobne elementy formularza kreatora na tokenach brand v5 (makieta
// zatwierdzona 2026-11-26): etykiety wielkimi literami, kafelki z zaznaczeniem, listy rozwijane.

export function FieldLabel({
  htmlFor,
  id,
  required,
  optionalText,
  children,
}: {
  htmlFor?: string;
  id?: string;
  required?: boolean;
  optionalText?: string;
  children: ReactNode;
}) {
  const className = "text-label font-semibold tracking-[0.1em] text-brand-v5-ink uppercase";
  const content = (
    <>
      {children}
      {required && (
        <span className="text-status-blocked" aria-hidden="true">
          {" "}
          *
        </span>
      )}
      {optionalText && <span className="ml-1.5 text-data font-medium tracking-normal text-brand-v5-muted normal-case">{optionalText}</span>}
    </>
  );
  return htmlFor ? (
    <label htmlFor={htmlFor} id={id} className={className}>
      {content}
    </label>
  ) : (
    <span id={id} className={className}>
      {content}
    </span>
  );
}

export function FieldError({ id, children }: { id?: string; children?: ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} className="text-data font-semibold text-status-blocked">
      {children}
    </p>
  );
}

export function Chip({
  pressed,
  onClick,
  children,
  className = "",
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`focus-ring inline-flex min-h-10 items-center gap-brand-1 rounded-v5-pill border px-brand-3 text-body font-semibold tabular-nums transition-colors duration-150 ${
        pressed
          ? "border-brand-v5-ink bg-brand-v5-ink text-brand-v5-surface"
          : "border-brand-v5-line bg-brand-v5-surface text-brand-v5-ink hover:border-brand-v5-ink"
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function ChoiceTile({
  pressed,
  onClick,
  title,
  description,
}: {
  pressed: boolean;
  onClick: () => void;
  title: string;
  description?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`focus-ring flex flex-col gap-1 rounded-[12px] p-brand-2 text-left transition-colors duration-150 sm:p-brand-3 ${
        pressed
          ? "border-2 border-brand-v5-ink bg-brand-v5-line/40"
          : "border border-brand-v5-line bg-brand-v5-surface hover:border-brand-v5-ink"
      }`}
    >
      <span className="flex items-center justify-between gap-brand-1 text-body font-semibold text-brand-v5-ink">
        {title}
        <span
          aria-hidden="true"
          className={`flex size-5 shrink-0 items-center justify-center rounded-full border ${
            pressed ? "border-brand-v5-ink bg-brand-v5-ink text-brand-v5-surface" : "border-brand-v5-line"
          }`}
        >
          {pressed && <Check className="size-3" strokeWidth={3} />}
        </span>
      </span>
      {description && <span className="text-data leading-snug text-brand-v5-muted">{description}</span>}
    </button>
  );
}

export function NativeSelect({ invalid, className = "", children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return (
    <select
      {...props}
      aria-invalid={invalid || undefined}
      className={`focus-ring h-11 w-full min-w-0 rounded-data border bg-brand-v5-surface px-brand-2 text-body text-brand-v5-ink ${
        invalid ? "border-status-blocked" : "border-brand-v5-line hover:border-brand-v5-muted"
      } ${className}`}
    >
      {children}
    </select>
  );
}

export function TextField({
  invalid,
  suffix,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean; suffix?: string }) {
  const input = (
    <input
      {...props}
      aria-invalid={invalid || undefined}
      className={`focus-ring h-11 w-full min-w-0 rounded-data border bg-brand-v5-surface px-brand-2 text-body text-brand-v5-ink placeholder:text-brand-v5-muted/70 ${
        suffix ? "pr-11" : ""
      } ${invalid ? "border-status-blocked" : "border-brand-v5-line hover:border-brand-v5-muted"} ${className}`}
    />
  );
  if (!suffix) return input;
  return (
    <span className="relative block">
      {input}
      <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-brand-2 -translate-y-1/2 text-data text-brand-v5-muted">
        {suffix}
      </span>
    </span>
  );
}

// Zakres kwartałów jako siatka rok × kwartał: pierwsze kliknięcie wybiera jeden kwartał, drugie
// (późniejsze) zamyka zakres, każde kolejne zaczyna od nowa. Kwartał wcześniejszy niż „od” przesuwa
// początek, więc kolejność „do przed od” nie powstaje z interfejsu. `dimBefore` przygasza (nie
// blokuje) kwartały przed podanym, np. dostawę przed startem budowy.
export function QuarterRangePicker({
  from,
  to,
  onChange,
  quarters,
  formatQuarter,
  ariaLabel,
  dimBefore,
  invalid,
}: {
  from: string | null;
  to: string | null;
  onChange: (value: { from: string | null; to: string | null }) => void;
  quarters: string[];
  formatQuarter: (id: string) => string;
  ariaLabel: string;
  dimBefore?: string | null;
  invalid?: boolean;
}) {
  const t = useTranslations("RequestWizard");
  // Identyfikatory „RRRR-Qn” porównują się poprawnie jako tekst. Stary zapis z samym „do”
  // pokazujemy jako jeden kwartał.
  const start = from ?? to;
  const finish = from && to ? to : null;
  const years = [...new Set(quarters.map((quarter) => quarter.slice(0, 4)))];
  const available = new Set(quarters);
  const columnLabel = (n: number) => t("quarterColumn", { n, roman: ["I", "II", "III", "IV"][n - 1] });

  function pick(quarter: string) {
    if (!from || to) onChange({ from: quarter, to: null });
    else if (quarter === from) onChange({ from: null, to: null });
    else if (quarter < from) onChange({ from: quarter, to: null });
    else onChange({ from, to: quarter });
  }

  const empty = !from && !to;
  const summary = start ? (finish ? `${formatQuarter(start)} – ${formatQuarter(finish)}` : formatQuarter(start)) : null;

  return (
    <div className="flex w-full max-w-[24rem] flex-col gap-brand-2">
      <div
        role="group"
        aria-label={ariaLabel}
        className={`grid grid-cols-[3rem_repeat(4,minmax(0,1fr))] items-center gap-1 rounded-data ${
          invalid ? "outline outline-1 outline-offset-4 outline-status-blocked" : ""
        }`}
      >
        {years.map((year) => (
          <QuarterRow
            key={year}
            year={year}
            available={available}
            start={start}
            finish={finish}
            dimBefore={dimBefore ?? null}
            formatQuarter={formatQuarter}
            columnLabel={columnLabel}
            onPick={pick}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-brand-1">
        <p aria-live="polite" className="min-h-5 text-data text-brand-v5-muted">
          {summary && <strong className="font-semibold text-brand-v5-ink tabular-nums">{summary}</strong>}
          {from && !to && <span className="ml-1.5">· {t("quarterPickEnd")}</span>}
        </p>
        <button
          type="button"
          aria-pressed={empty}
          onClick={() => onChange({ from: null, to: null })}
          className={`focus-ring inline-flex min-h-8 items-center rounded-v5-pill border px-brand-2 text-data font-semibold transition-colors duration-150 ${
            empty ? "border-brand-v5-ink bg-brand-v5-ink text-brand-v5-surface" : "border-brand-v5-line text-brand-v5-ink hover:border-brand-v5-ink"
          }`}
        >
          {t("quarterUnknown")}
        </button>
      </div>
    </div>
  );
}

function QuarterRow({
  year,
  available,
  start,
  finish,
  dimBefore,
  formatQuarter,
  columnLabel,
  onPick,
}: {
  year: string;
  available: Set<string>;
  start: string | null;
  finish: string | null;
  dimBefore: string | null;
  formatQuarter: (id: string) => string;
  columnLabel: (n: number) => string;
  onPick: (quarter: string) => void;
}) {
  return (
    <>
      <span className="text-data font-semibold text-brand-v5-muted tabular-nums">{year}</span>
      {[1, 2, 3, 4].map((n) => {
        const quarter = `${year}-Q${n}`;
        if (!available.has(quarter)) return <span key={quarter} aria-hidden="true" className="h-10" />;
        const isEndpoint = quarter === start || quarter === finish;
        const isBetween = Boolean(start && finish && quarter > start && quarter < finish);
        const dimmed = Boolean(dimBefore && quarter < dimBefore) && !isEndpoint && !isBetween;
        return (
          <button
            key={quarter}
            type="button"
            aria-pressed={isEndpoint || isBetween}
            aria-label={formatQuarter(quarter)}
            onClick={() => onPick(quarter)}
            className={`focus-ring h-10 rounded-data border text-body font-semibold tabular-nums transition-colors duration-150 ${
              isEndpoint
                ? "border-brand-v5-ink bg-brand-v5-ink text-brand-v5-surface"
                : isBetween
                  ? "border-brand-v5-ink/40 bg-brand-v5-line text-brand-v5-ink"
                  : dimmed
                    ? "border-brand-v5-line/50 bg-transparent text-brand-v5-muted/50 hover:border-brand-v5-muted hover:text-brand-v5-ink"
                    : "border-brand-v5-line bg-brand-v5-surface text-brand-v5-ink hover:border-brand-v5-ink"
            }`}
          >
            {columnLabel(n)}
          </button>
        );
      })}
    </>
  );
}

// Metraż jako jedna wielkość albo widełki. Jedna wielkość zapisuje tę samą liczbę w „od” i „do”,
// więc model danych i wysyłka zostają bez zmian. Tryb wynika też z danych: różne „od” i „do”
// (np. szkic zapisany wcześniej) zawsze pokazują widełki, żeby żadna wartość nie zniknęła z widoku.
export function AreaField({
  min,
  max,
  onChange,
  label,
  invalid,
  className = "",
}: {
  min: string;
  max: string;
  onChange: (value: { areaMin: string; areaMax: string }) => void;
  label?: ReactNode;
  invalid?: boolean;
  className?: string;
}) {
  const t = useTranslations("RequestWizard");
  const switchId = useId();
  const [rangeChosen, setRangeChosen] = useState(false);
  const differs = max.trim() !== "" && max.trim() !== min.trim();
  const isRange = rangeChosen || differs;

  function toggle() {
    if (isRange) {
      const single = min.trim() || max.trim();
      setRangeChosen(false);
      onChange({ areaMin: single, areaMax: single });
    } else {
      setRangeChosen(true);
      onChange({ areaMin: min, areaMax: "" });
    }
  }

  return (
    <div className={`flex flex-col gap-brand-1 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-brand-2">
        {label ?? <span />}
        <label htmlFor={switchId} className="inline-flex cursor-pointer items-center gap-brand-1 text-data font-semibold text-brand-v5-ink">
          {t("areaRangeSwitch")}
          <button
            id={switchId}
            type="button"
            role="switch"
            aria-checked={isRange}
            onClick={toggle}
            className={`focus-ring relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border transition-colors duration-150 ${
              isRange ? "border-brand-v5-ink bg-brand-v5-ink" : "border-brand-v5-line bg-brand-v5-line"
            }`}
          >
            <span
              aria-hidden="true"
              className={`size-4 rounded-full bg-brand-v5-surface shadow-sm transition-transform duration-150 ${isRange ? "translate-x-5" : "translate-x-1"}`}
            />
          </button>
        </label>
      </div>
      {isRange ? (
        <div className="grid grid-cols-2 gap-brand-2">
          <TextField
            inputMode="decimal"
            aria-label={t("areaMinAria")}
            placeholder={t("areaMinPlaceholder")}
            suffix="m²"
            value={min}
            invalid={invalid}
            onChange={(event) => onChange({ areaMin: event.target.value, areaMax: max })}
          />
          <TextField
            inputMode="decimal"
            aria-label={t("areaMaxAria")}
            placeholder={t("areaMaxPlaceholder")}
            suffix="m²"
            value={max}
            invalid={invalid}
            onChange={(event) => onChange({ areaMin: min, areaMax: event.target.value })}
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-brand-2">
          <TextField
            inputMode="decimal"
            aria-label={t("areaExactAria")}
            placeholder={t("areaExactPlaceholder")}
            suffix="m²"
            value={min}
            invalid={invalid}
            onChange={(event) => onChange({ areaMin: event.target.value, areaMax: event.target.value })}
          />
        </div>
      )}
    </div>
  );
}

// Ikona „i” z wyjaśnieniem: na komputerze otwiera się po najechaniu, kliknięcie ją przypina;
// na telefonie otwiera i zamyka kliknięcie. Escape i kliknięcie poza dymkiem zamykają przypięty
// dymek. Dymek przesuwa się w poziomie, żeby nie wychodził poza ekran.
export function InfoTip({ topic, children }: { topic: string; children: ReactNode }) {
  const t = useTranslations("RequestWizard");
  const bubbleId = useId();
  const rootRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [offset, setOffset] = useState(0);
  const open = hovered || pinned;

  // Od sm dymek stoi przy ikonie, przesunięty tak, by nie wychodził poza ekran. Na telefonie
  // (klasy max-sm niżej) stoi na środku ekranu, więc przesunięcie nie jest potrzebne.
  function place() {
    const rect = buttonRef.current?.getBoundingClientRect();
    setOffset(!rect || window.innerWidth < 640 ? 0 : Math.min(0, window.innerWidth - 16 - rect.left - 288));
  }

  useEffect(() => {
    if (!pinned) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setPinned(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPinned(false);
        setHovered(false);
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [pinned]);

  return (
    <span
      ref={rootRef}
      className="relative inline-flex align-middle"
      onPointerEnter={(event) => {
        if (event.pointerType !== "mouse") return;
        place();
        setHovered(true);
      }}
      onPointerLeave={(event) => event.pointerType === "mouse" && setHovered(false)}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={t("infoAria", { topic })}
        aria-expanded={open}
        aria-controls={bubbleId}
        onClick={() => {
          place();
          setPinned((value) => !value);
        }}
        className={`focus-ring -m-1 inline-flex size-7 items-center justify-center rounded-full transition-colors duration-150 ${
          open ? "text-brand-v5-ink" : "text-brand-v5-muted hover:text-brand-v5-ink"
        }`}
      >
        <Info className="size-4" aria-hidden="true" />
      </button>
      {open && (
        <span
          aria-hidden="true"
          onClick={() => {
            setPinned(false);
            setHovered(false);
          }}
          className="fixed inset-0 z-40 bg-brand-v5-night/40 sm:hidden"
        />
      )}
      <span
        id={bubbleId}
        role="note"
        hidden={!open}
        style={offset ? { left: offset } : undefined}
        className="absolute top-full z-50 mt-2 w-72 rounded-v5-card max-sm:fixed max-sm:inset-x-4 max-sm:top-1/2 max-sm:mt-0 max-sm:w-auto max-sm:-translate-y-1/2 border border-brand-v5-line bg-brand-v5-surface p-brand-3 text-left text-data leading-snug font-normal tracking-normal text-brand-v5-ink normal-case shadow-xl"
      >
        {children}
      </span>
    </span>
  );
}

// Liczba z przyciskami − i + po bokach, na całą szerokość pola. Można też wpisać liczbę z
// klawiatury; puste pole to brak wartości (null), żeby walidacja mogła o nią poprosić.
export function NumberStepper({
  value,
  onChange,
  min = 1,
  max = 999999,
  ariaLabel,
  decreaseLabel,
  increaseLabel,
  placeholder,
  invalid,
  describedBy,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  min?: number;
  max?: number;
  ariaLabel: string;
  decreaseLabel: string;
  increaseLabel: string;
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  const clamp = (next: number) => Math.min(max, Math.max(min, next));
  const buttonClass =
    "focus-ring flex size-12 shrink-0 items-center justify-center text-brand-v5-ink transition-colors duration-150 hover:bg-brand-v5-line/60 disabled:cursor-not-allowed disabled:text-brand-v5-muted/50 disabled:hover:bg-transparent";
  return (
    <div
      className={`flex h-12 w-full items-stretch overflow-hidden rounded-data border bg-brand-v5-surface ${
        invalid ? "border-status-blocked" : "border-brand-v5-line focus-within:border-brand-v5-muted hover:border-brand-v5-muted"
      }`}
    >
      <button
        type="button"
        aria-label={decreaseLabel}
        disabled={value === null || value <= min}
        onClick={() => onChange(clamp((value ?? min) - 1))}
        className={`${buttonClass} border-r border-brand-v5-line`}
      >
        <Minus className="size-5" aria-hidden="true" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        placeholder={placeholder}
        value={value ?? ""}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, "").slice(0, String(max).length);
          onChange(digits ? Math.min(max, Number(digits)) : null);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            onChange(value === null ? min : clamp(value + (event.key === "ArrowUp" ? 1 : -1)));
          }
        }}
        className="min-w-0 flex-1 bg-transparent text-center text-body-l font-semibold text-brand-v5-ink tabular-nums outline-none placeholder:font-normal placeholder:text-brand-v5-muted/70"
      />
      <button
        type="button"
        aria-label={increaseLabel}
        disabled={value !== null && value >= max}
        onClick={() => onChange(value === null ? min : clamp(value + 1))}
        className={`${buttonClass} border-l border-brand-v5-line`}
      >
        <Plus className="size-5" aria-hidden="true" />
      </button>
    </div>
  );
}
