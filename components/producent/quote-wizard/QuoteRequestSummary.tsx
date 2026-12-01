"use client";

import { type ReactNode, useId, useState } from "react";
import Link from "next/link";
import { ChevronDown, ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, Text } from "@/components/ui";

export type QuoteRequestSummaryPosition = {
  name: string;
  // Liczba sztuk z rzeczownikiem, np. „12 domków”.
  units: string;
};

// Spec 0095 AC-6: zwięzłe podsumowanie zapytania obok kreatora (na dużym ekranie prawa kolumna,
// na węższym zwinięte pod przyciskiem „Pokaż zapytanie” nad formularzem). Dane i pliki przychodzą
// ze strony, z tymi samymi odczytami i regułami dostępu co strona zapytania, bez danych
// kontaktowych inwestora. „Pełne zapytanie” otwiera nową kartę, więc kreator zostaje.
export function QuoteRequestSummary({
  title,
  positions,
  place,
  deadline,
  deadlineNote,
  deadlineUrgent = false,
  fullRequestHref,
  files,
}: {
  title: string;
  positions: QuoteRequestSummaryPosition[];
  place: string;
  deadline: string;
  deadlineNote: string;
  deadlineUrgent?: boolean;
  fullRequestHref: string;
  files?: ReactNode;
}) {
  const t = useTranslations("QuoteWizard");
  const tBrief = useTranslations("RequestBrief");
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div className="flex flex-col gap-brand-2">
      <Button
        type="button"
        variant="secondary"
        className="w-full xl:hidden"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? t("hideRequest") : t("showRequest")}
        <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </Button>
      <section
        id={panelId}
        aria-label={t("summaryHeading")}
        className={`${open ? "flex" : "hidden"} flex-col gap-brand-3 rounded-card border border-brand-steel p-brand-3 xl:flex`}
      >
        <div className="flex flex-col gap-brand-1">
          <Text variant="label" tone="muted">
            {t("summaryHeading")}
          </Text>
          <h2 className="break-words font-display text-body-l font-semibold text-brand-foundation-navy">{title}</h2>
        </div>
        <dl className="flex flex-col gap-brand-3">
          <Item label={t("summaryPositions")}>
            <ul className="flex flex-col gap-brand-1">
              {positions.map((position) => (
                <li key={position.name} className="break-words">
                  {position.name}
                  <span className="block font-semibold">{position.units}</span>
                </li>
              ))}
            </ul>
          </Item>
          <Item label={tBrief("statPlace")}>{place}</Item>
          <Item label={tBrief("statDeadline")}>
            {deadline}
            <span className={`block text-data font-medium ${deadlineUrgent ? "text-status-conditional" : "text-brand-technical-graphite"}`}>
              {deadlineNote}
            </span>
          </Item>
        </dl>
        {files && <div className="flex min-w-0 flex-col gap-brand-3 border-t border-brand-steel pt-brand-3">{files}</div>}
        <Link
          href={fullRequestHref}
          target="_blank"
          rel="noopener"
          className="focus-ring inline-flex w-fit items-center gap-brand-1 rounded-data font-medium text-brand-passage-blue hover:underline"
        >
          {t("fullRequest")}
          <ExternalLink className="size-4" aria-hidden="true" />
          <span className="sr-only">{t("opensNewTab")}</span>
        </Link>
      </section>
    </div>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-brand-1">
      <dt className="text-label font-medium uppercase tracking-[0.08em] text-brand-technical-graphite">{label}</dt>
      <dd className="text-body">{children}</dd>
    </div>
  );
}
