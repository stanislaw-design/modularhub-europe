import { Asterisk, PencilLine } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import type { ReactNode } from "react";
import { InspirationThumbnail } from "@/components/klient/InspirationThumbnail";
import { Heading, StatusPill, Text } from "@/components/ui";
import { formatSpecValue, type SpecTranslate } from "@/lib/position-spec-format";
import type { SpecValue } from "@/lib/project-request-position-specs";
import { SITE_OFFER_INCLUDES, SITE_UTILITIES, type SiteScope } from "@/lib/project-request-site-scope";
import { briefRows, daysUntilDeadline, titleNounKey, type BriefMark, type BriefRow, type RequestBriefData } from "@/lib/request-brief";

// Spec 0093 AC-18 do AC-21, AC-24, AC-26: widok zapytania wspólny dla producenta
// (/producer/panel/board/[id]) i admina (/internal/large-orders/[id]). Nagłówek z tytułem, pasek
// czterech liczb, „Co wycenić” z tabelą „W modelu / Inwestor”, „Zakres i warunki na miejscu”,
// uwagi, kontekst i pliki. Kolumna boczna (`aside`, u producenta przycisk oferty i lista „Na co
// odpowiedzieć”) stoi obok treści, a na telefonie nad nią. Komponent bez stanu, więc serwerowy.

type Loose = (key: string, values?: Record<string, string | number>) => string;

export interface BriefFormatters {
  param: (row: BriefRow) => string;
  investor: (row: BriefRow) => string;
  model: (row: BriefRow) => string | null;
}

// Tekst parametru i wartości wiersza, wspólny dla tabeli i zdań listy „Na co odpowiedzieć”.
export function useBriefFormatters(): BriefFormatters {
  const locale = useLocale();
  const t = useTranslations("RequestBrief") as unknown as Loose;
  const tSpecs = useTranslations("PositionSpecs");
  const tFlow = useTranslations("ProjectRequestFlow") as unknown as Loose;
  const number = (value: number) => value.toLocaleString(locale);
  const area = (min: number | null, max: number | null) => {
    const low = min ?? max;
    const high = max ?? min;
    if (low === null || high === null) return "";
    return low === high ? t("areaExact", { value: number(low) }) : t("areaRange", { min: number(low), max: number(high) });
  };
  const spec = (key: string, value: SpecValue) =>
    formatSpecValue(tSpecs as unknown as SpecTranslate, key, value, locale);
  return {
    param: (row) => {
      if (row.id !== "spec") return tSpecs(`rows.${row.id}`);
      return tSpecs.has(`fields.${row.key}`) ? tSpecs(`fields.${row.key}`) : tSpecs(`rows.${row.row}`);
    },
    investor: (row) => {
      if (row.id === "area") return area(row.investor.min, row.investor.max);
      if (row.id === "standard") return tFlow(`completionStandard.${row.investor}`);
      return spec(row.key, row.investor) ?? "";
    },
    model: (row) => {
      if (row.model === undefined) return null;
      if (row.id === "area") return t("areaExact", { value: number(row.model) });
      if (row.id === "standard") return tFlow(`completionStandard.${row.model}`);
      return spec(row.key, row.model);
    },
  };
}

function formatMonth(value: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: "short", year: "numeric" }).format(new Date(`${value}T00:00:00`));
}

export function RequestBrief({
  brief,
  now,
  inspirationHref,
  showMatch = false,
  headerExtras,
  aside,
  beforeContent,
  files,
}: {
  brief: RequestBriefData;
  // Chwila „teraz” z serwera (liczenie dni do terminu), podana z zewnątrz dla czystości renderu.
  now: number;
  inspirationHref: string | null;
  // AC-18: znacznik dopasowania tylko u producenta (w tym specu zawsze „pasuje do profilu”).
  showMatch?: boolean;
  headerExtras?: ReactNode;
  aside?: ReactNode;
  beforeContent?: ReactNode;
  files?: ReactNode;
}) {
  const locale = useLocale();
  const t = useTranslations("RequestBrief") as unknown as Loose;
  const tFlow = useTranslations("ProjectRequestFlow") as unknown as Loose;
  const tUse = useTranslations("IntendedUse") as unknown as Loose;
  const format = useBriefFormatters();

  const units = t(`noun.${titleNounKey(brief)}`, { count: brief.unitCount });
  const projectType = tFlow(`projectType.${brief.projectType}`);
  const title = brief.isPlatformOwned && brief.title ? brief.title : t("title", { units, projectType, country: brief.countryName });

  const windowText = (from: string | null, to: string | null) => {
    if (from && to) return t("windowRange", { from: formatMonth(from, locale), to: formatMonth(to, locale) });
    if (from || to) return formatMonth((from ?? to) as string, locale);
    return null;
  };
  const delivery = windowText(brief.deliveryWindowFrom, brief.deliveryWindowTo);
  const start = windowText(brief.startWindowFrom, brief.startWindowTo);
  const days = daysUntilDeadline(brief.deadlineAt, now);
  const deadlineDate = new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(brief.deadlineAt);
  const intendedUse = brief.intendedUse
    ? brief.intendedUse === "seasonal" && brief.intendedUseMonths
      ? tUse("monthsValue", { months: brief.intendedUseMonths })
      : tUse(brief.intendedUse === "seasonal" ? "seasonal" : "yearRound")
    : null;

  const rows = briefRows(brief);
  const inspiration = brief.inspiration;
  const hasNotes = Boolean(brief.positionNote || brief.extrasNote);

  return (
    <div className="flex flex-col gap-brand-5">
      <header className="flex flex-col gap-brand-2">
        <Heading level="h1">{title}</Heading>
        <div className="flex flex-wrap items-center gap-x-brand-3 gap-y-brand-1">
          {showMatch && <StatusPill status="approved">{t("matchFits")}</StatusPill>}
          {headerExtras}
        </div>
      </header>

      <dl
        aria-label={t("statsLabel")}
        className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-brand-steel bg-brand-steel lg:grid-cols-4"
      >
        <Stat label={t("statUnits")} value={units} />
        <Stat label={t("statDelivery")} value={delivery ?? t("notGiven")} muted={!delivery} />
        <Stat label={t("statPlace")} value={brief.locationDetail ? `${brief.countryName}, ${brief.locationDetail}` : brief.countryName} />
        <Stat
          label={t("statDeadline")}
          value={deadlineDate}
          note={days < 0 ? t("deadlinePassed") : t("daysLeft", { days })}
          urgent={days >= 0 && days <= 3}
        />
      </dl>

      <div className="flex flex-col gap-brand-5 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        {aside && <aside className="flex min-w-0 flex-col gap-brand-4 lg:order-2">{aside}</aside>}
        <div className="flex min-w-0 flex-col gap-brand-5 lg:order-1">
          {beforeContent}

          <section aria-labelledby="brief-quote-heading" className="flex flex-col gap-brand-3">
            <h2 id="brief-quote-heading" className="font-display text-h3 font-semibold text-brand-foundation-navy">
              {t("quoteHeading")}
            </h2>
            <div className="flex items-start gap-brand-3">
              {inspiration && <InspirationThumbnail src={inspiration.imageUrl} className="size-20" />}
              <div className="flex min-w-0 flex-col gap-brand-1">
                <Text className="text-body-l font-semibold">{inspiration ? (inspiration.name ?? t("ownProject")) : t("ownProject")}</Text>
                <Text tone="muted">{inspiration ? t("inspirationIntro") : t("ownProjectIntro")}</Text>
                {inspiration &&
                  (inspirationHref ? (
                    <Link
                      href={inspirationHref}
                      target="_blank"
                      className="focus-ring w-fit rounded-data font-medium text-brand-passage-blue hover:underline"
                    >
                      {t("inspirationLink")}
                    </Link>
                  ) : (
                    <Text tone="muted">{t("inspirationUnavailable")}</Text>
                  ))}
              </div>
            </div>
            {rows.length > 0 && (
              <div className="overflow-x-auto rounded-card border border-brand-steel">
                <table className="w-full min-w-[28rem] border-collapse text-left text-body">
                  <thead className="bg-brand-steel/15 text-label uppercase tracking-[0.08em] text-brand-technical-graphite">
                    <tr>
                      <th scope="col" className="px-brand-3 py-brand-2 font-medium">
                        {t("colParam")}
                      </th>
                      <th scope="col" className="px-brand-3 py-brand-2 font-medium">
                        {t("colModel")}
                      </th>
                      <th scope="col" className="px-brand-3 py-brand-2 font-medium">
                        {t("colInvestor")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const modelText = format.model(row);
                      return (
                        <tr key={row.id === "spec" ? row.key : row.id} className="border-t border-brand-steel align-top">
                          <th scope="row" className="px-brand-3 py-brand-2 font-medium">
                            {format.param(row)}
                          </th>
                          <td className={`px-brand-3 py-brand-2 ${modelText ? "" : "text-brand-technical-graphite"}`}>{modelText ?? t("cellEmpty")}</td>
                          <td className="px-brand-3 py-brand-2">
                            <span className="flex flex-wrap items-center gap-brand-2">
                              <span className="font-semibold">{format.investor(row)}</span>
                              <MarkTag mark={row.mark} change={t("markChange")} requirement={t("markRequirement")} />
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {brief.site && <SiteSection site={brief.site} />}

          {hasNotes && (
            <section aria-labelledby="brief-notes-heading" className="flex flex-col gap-brand-3 border-t border-brand-steel pt-brand-4">
              <h2 id="brief-notes-heading" className="font-display text-h3 font-semibold text-brand-foundation-navy">
                {t("notesHeading")}
              </h2>
              {brief.positionNote && <Quote label={t("positionNote")} text={brief.positionNote} />}
              {brief.extrasNote && <Quote label={t("generalNote")} text={brief.extrasNote} />}
            </section>
          )}

          <section aria-labelledby="brief-context-heading" className="flex flex-col gap-brand-3 border-t border-brand-steel pt-brand-4">
            <h2 id="brief-context-heading" className="font-display text-h3 font-semibold text-brand-foundation-navy">
              {t("contextHeading")}
            </h2>
            <dl className="grid grid-cols-1 gap-x-brand-4 gap-y-brand-3 sm:grid-cols-2">
              <Fact label={t("projectType")} value={projectType} />
              {intendedUse && <Fact label={t("intendedUse")} value={intendedUse} />}
              {start && <Fact label={t("startWindow")} value={start} />}
              {delivery && <Fact label={t("deliveryWindow")} value={delivery} />}
            </dl>
          </section>

          {files && (
            <section aria-labelledby="brief-files-heading" className="flex flex-col gap-brand-3 border-t border-brand-steel pt-brand-4">
              <h2 id="brief-files-heading" className="font-display text-h3 font-semibold text-brand-foundation-navy">
                {t("filesHeading")}
              </h2>
              {files}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, note, muted, urgent }: { label: string; value: string; note?: string; muted?: boolean; urgent?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-brand-1 bg-brand-warm-white p-brand-3">
      <dt className="text-label font-medium uppercase tracking-[0.08em] text-brand-technical-graphite">{label}</dt>
      <dd className={`text-body font-semibold ${muted ? "font-normal text-brand-technical-graphite" : ""}`}>
        {value}
        {note && <span className={`block text-data font-medium ${urgent ? "text-status-conditional" : "text-brand-technical-graphite"}`}>{note}</span>}
      </dd>
    </div>
  );
}

function MarkTag({ mark, change, requirement }: { mark: BriefMark; change: string; requirement: string }) {
  if (!mark) return null;
  const Icon = mark === "change" ? PencilLine : Asterisk;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-data border px-brand-2 py-0.5 text-label font-medium ${
        mark === "change"
          ? "border-status-conditional/30 bg-status-conditional/10 text-status-conditional"
          : "border-brand-passage-blue/30 bg-brand-passage-blue/10 text-brand-passage-blue"
      }`}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {mark === "change" ? change : requirement}
    </span>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-brand-1">
      <Text as="dt" variant="label" tone="muted">
        {label}
      </Text>
      <Text as="dd">{value}</Text>
    </div>
  );
}

function Quote({ label, text }: { label: string; text: string }) {
  return (
    <figure className="flex flex-col gap-brand-1">
      <figcaption className="text-label font-medium uppercase tracking-[0.08em] text-brand-technical-graphite">{label}</figcaption>
      <blockquote className="max-w-[68ch] whitespace-pre-line border-l-2 border-brand-steel pl-brand-3 text-body">{text}</blockquote>
    </figure>
  );
}

// AC-20: trzy karty ze znakami ✓ (tak), – (nie), ? (nie wiem); karta bez danych mówi „bez preferencji”.
type Sign = "yes" | "no" | "unknown";

function SiteSection({ site }: { site: SiteScope }) {
  const t = useTranslations("RequestBrief") as unknown as Loose;
  const tWizard = useTranslations("RequestWizard") as unknown as Loose;
  const offer = site.offerIncludes
    ? SITE_OFFER_INCLUDES.map((item) => ({ label: tWizard(`siteOffer.${item}`), sign: (site.offerIncludes?.includes(item) ? "yes" : "no") as Sign }))
    : null;
  const access = site.access
    ? [{ label: tWizard(`siteAccess.${site.access}`), sign: (site.access === "crane-ok" ? "yes" : site.access === "difficult" ? "no" : "unknown") as Sign }]
    : null;
  const utilities = site.utilities
    ? SITE_UTILITIES.map((item) => ({
        label: tWizard(`siteUtility.${item}`),
        sign: (site.utilities === "unknown" ? "unknown" : site.utilities?.includes(item) ? "yes" : "no") as Sign,
      }))
    : null;
  const cards: { label: string; items: { label: string; sign: Sign }[] | null }[] = [
    { label: t("siteOffer"), items: offer },
    { label: t("siteAccess"), items: access },
    { label: t("siteUtilities"), items: utilities },
  ];
  const signText: Record<Sign, string> = { yes: t("yes"), no: t("no"), unknown: t("unknown") };
  const signMark: Record<Sign, string> = { yes: "✓", no: "–", unknown: "?" };
  return (
    <section aria-labelledby="brief-site-heading" className="flex flex-col gap-brand-3 border-t border-brand-steel pt-brand-4">
      <h2 id="brief-site-heading" className="font-display text-h3 font-semibold text-brand-foundation-navy">
        {t("siteHeading")}
      </h2>
      <div className="grid grid-cols-1 gap-brand-3 sm:grid-cols-3">
        {cards.map((card) => (
          <div key={card.label} className="flex flex-col gap-brand-2 rounded-card border border-brand-steel p-brand-3">
            <h3 className="text-label font-medium uppercase tracking-[0.08em] text-brand-technical-graphite">{card.label}</h3>
            {card.items ? (
              <ul className="flex flex-col gap-brand-1">
                {card.items.map((item) => (
                  <li key={item.label} className="flex items-start gap-brand-2">
                    <span
                      aria-hidden="true"
                      className={`w-4 shrink-0 text-center font-semibold ${item.sign === "yes" ? "text-status-approved" : "text-brand-technical-graphite"}`}
                    >
                      {signMark[item.sign]}
                    </span>
                    <span className={item.sign === "no" ? "text-brand-technical-graphite" : undefined}>
                      {item.label}
                      <span className="sr-only">: {signText[item.sign]}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Text tone="muted">{t("noPreference")}</Text>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
