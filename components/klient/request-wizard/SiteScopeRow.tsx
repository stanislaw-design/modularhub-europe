"use client";

import { useTranslations } from "next-intl";
import { useId, useState, type ReactNode } from "react";
import {
  SITE_ACCESS,
  SITE_OFFER_INCLUDES,
  SITE_UTILITIES,
  setAccess,
  toggleOfferInclude,
  toggleUtility,
  type SiteScope,
} from "@/lib/project-request-site-scope";
import { ExpandRow, Fact } from "./FamilyRows";
import { Chip, FieldLabel } from "./wizard-ui";

// Spec 0093 AC-16: rozwijany, opcjonalny wiersz „Zakres i teren” w informacjach ogólnych. Trzy
// grupy przycisków; nic nie zaznaczone znaczy „bez preferencji”. Pozycje go nie nadpisują.
export function SiteScopeRow({ value, onChange }: { value: SiteScope; onChange: (next: SiteScope) => void }) {
  const t = useTranslations("RequestWizard");
  const id = useId();
  const [open, setOpen] = useState(false);

  const offerText = value.offerIncludes?.map((one) => t(`siteOffer.${one}`)).join(", ") ?? null;
  const accessText = value.access ? t(`siteAccess.${value.access}`) : null;
  const utilitiesText =
    value.utilities === "unknown"
      ? t("siteUnknown")
      : (value.utilities?.map((one) => t(`siteUtility.${one}`)).join(", ") ?? null);

  return (
    <ExpandRow
      id={`rw-site-${id}`}
      label={t("siteScopeLabel")}
      open={open}
      onToggle={() => setOpen((current) => !current)}
      facts={
        <>
          <Fact label={t("siteOfferLabel")} value={offerText} empty={t("siteNoPreference")} />
          <Fact label={t("siteAccessLabel")} value={accessText} empty={t("siteNoPreference")} />
          <Fact label={t("siteUtilitiesLabel")} value={utilitiesText} empty={t("siteNoPreference")} />
        </>
      }
    >
      <ChipGroup label={t("siteOfferLabel")} hint={t("siteMultiHint")}>
        {SITE_OFFER_INCLUDES.map((one) => (
          <Chip key={one} pressed={Boolean(value.offerIncludes?.includes(one))} onClick={() => onChange(toggleOfferInclude(value, one))}>
            {t(`siteOffer.${one}`)}
          </Chip>
        ))}
      </ChipGroup>
      <ChipGroup label={t("siteAccessLabel")}>
        {SITE_ACCESS.map((one) => (
          <Chip key={one} pressed={value.access === one} onClick={() => onChange(setAccess(value, one))}>
            {t(`siteAccess.${one}`)}
          </Chip>
        ))}
      </ChipGroup>
      <ChipGroup label={t("siteUtilitiesLabel")} hint={t("siteMultiHint")}>
        {SITE_UTILITIES.map((one) => (
          <Chip
            key={one}
            pressed={value.utilities !== "unknown" && Boolean(value.utilities?.includes(one))}
            onClick={() => onChange(toggleUtility(value, one))}
          >
            {t(`siteUtility.${one}`)}
          </Chip>
        ))}
        <Chip pressed={value.utilities === "unknown"} onClick={() => onChange(toggleUtility(value, "unknown"))}>
          {t("siteUnknown")}
        </Chip>
      </ChipGroup>
    </ExpandRow>
  );
}

function ChipGroup({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const labelId = useId();
  return (
    <div className="flex flex-col gap-brand-1">
      <FieldLabel id={labelId}>{label}</FieldLabel>
      {hint && <p className="text-data text-brand-v5-muted">{hint}</p>}
      <div role="group" aria-labelledby={labelId} className="flex flex-wrap gap-brand-1">
        {children}
      </div>
    </div>
  );
}
