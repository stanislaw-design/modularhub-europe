"use client";

import { Info, Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CartItem, GeneralDraft, PositionDraft } from "@/lib/request-cart";
import { InspirationThumbnail } from "../InspirationThumbnail";

interface WizardSummaryProps {
  positions: PositionDraft[];
  itemFor: (position: PositionDraft) => CartItem | undefined;
  general: GeneralDraft;
  countryName: (code: string) => string;
  projectTypeName: (value: string) => string;
  formatQuarter: (id: string) => string;
  sharedFileCount: number;
  // Tryb „Dodaj pozycję”: dane ogólne inwestycji zamiast szkicu.
  groupInfo?: { country: string; location: string | null; projectType: string };
}

// Spec 0092 (makieta 2026-11-26): stałe podsumowanie „Twoje zapytanie” obok kroków, liczone na
// żywo. Na telefonie to samo podsumowanie jest w rozwijanym pasku nad formularzem.
export function WizardSummary({
  positions,
  itemFor,
  general,
  countryName,
  projectTypeName,
  formatQuarter,
  sharedFileCount,
  groupInfo,
}: WizardSummaryProps) {
  const t = useTranslations("RequestWizard");
  const tOptions = useTranslations("ProjectOptions");
  const total = positions.reduce((sum, position) => sum + (position.unitCount ?? 0), 0);
  const range = (from: string | null, to: string | null) =>
    from || to ? (from && to && from !== to ? t("rangeValue", { from: formatQuarter(from), to: formatQuarter(to) }) : formatQuarter((from ?? to)!)) : null;

  const rows: Array<[string, string | null]> = groupInfo
    ? [
        [t("summaryCountry"), groupInfo.country],
        [t("summaryPlace"), groupInfo.location],
        [t("summaryType"), groupInfo.projectType],
      ]
    : [
        [t("summaryTotal"), total ? t("summaryTotalValue", { units: total, positions: positions.length }) : null],
        [t("summaryCountry"), general.countryCode ? countryName(general.countryCode) : null],
        [t("summaryPlace"), general.locationDetail.trim() || null],
        [t("summaryType"), general.projectType ? projectTypeName(general.projectType) : null],
        [t("summaryStart"), range(general.startFrom, general.startTo)],
        [t("summaryDelivery"), range(general.deliveryFrom, general.deliveryTo)],
        [t("summaryFiles"), sharedFileCount ? t("summaryFilesValue", { count: sharedFileCount }) : null],
      ];

  return (
    <div className="flex flex-col gap-brand-3">
      <ul className="flex flex-col gap-brand-2">
        {positions.map((position) => {
          const item = itemFor(position);
          const family = item?.family ?? position.ownFamily;
          return (
            <li key={position.id} className="grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-brand-2">
              {item ? (
                <InspirationThumbnail src={item.imageUrl ?? null} className="size-11 rounded-[8px] text-brand-v5-muted" />
              ) : (
                <span className="flex size-11 items-center justify-center rounded-[8px] bg-brand-v5-surface text-brand-v5-muted">
                  <Pencil className="size-4" aria-hidden="true" />
                </span>
              )}
              <span className="min-w-0">
                <span className="block truncate text-body font-semibold text-brand-v5-ink">{item?.name || t("ownProject")}</span>
                <span className="block truncate text-label text-brand-v5-muted">
                  {family ? tOptions(`family.${family}`) : t("ownProjectFamilyMissing")}
                </span>
              </span>
              {position.unitCount ? (
                <span className="text-body font-bold text-brand-v5-ink tabular-nums">× {position.unitCount}</span>
              ) : (
                <span className="text-label font-semibold text-brand-v5-amber-strong">{t("summaryUnitsMissing")}</span>
              )}
            </li>
          );
        })}
      </ul>
      <dl className="flex flex-col gap-brand-1 border-t border-brand-v5-line pt-brand-3 text-data">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-brand-2">
            <dt className="text-brand-v5-muted">{label}</dt>
            <dd className={value ? "font-semibold break-words text-brand-v5-ink" : "text-brand-v5-muted"}>{value ?? t("summaryEmpty")}</dd>
          </div>
        ))}
      </dl>
      <p className="flex gap-brand-1 border-t border-brand-v5-line pt-brand-3 text-label leading-snug text-brand-v5-muted">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {t("summaryFoot")}
      </p>
    </div>
  );
}
