import { ChevronDown } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Stack, Text } from "@/components/ui";
import type { ClientProjectRequestWithQuotes, ClientRequestGroup } from "@/lib/db/queries";
import { InspirationThumbnail } from "./InspirationThumbnail";

export interface InvestmentGroupPosition {
  item: ClientProjectRequestWithQuotes;
  // Dzisiejszy widok zapytania (nagłówek, oferty, pliki), rozwijany pod wierszem pozycji.
  details: ReactNode;
}

interface InvestmentGroupCardProps {
  group: ClientRequestGroup;
  positions: InvestmentGroupPosition[];
  locale: string;
  // Anulowanie całości (tylko gdy jest co zamknąć) i pliki wspólne inwestycji.
  actions?: ReactNode;
  files?: ReactNode;
}

// Spec 0092 AC-24: jedna karta „Inwestycja” (kraj, miejsce, data) z wierszami pozycji. Każdy
// wiersz to zdjęcie, nazwa, liczba sztuk i stan zapytania jak w RequestHeader; rozwinięcie
// pokazuje dzisiejszy widok tego zapytania, więc oferty, wybór i pliki działają bez zmian.
export async function InvestmentGroupCard({ group, positions, locale, actions, files }: InvestmentGroupCardProps) {
  const [t, tHeader] = await Promise.all([
    getTranslations({ locale, namespace: "InvestmentGroupCard" }),
    getTranslations({ locale, namespace: "RequestHeader" }),
  ]);
  const dateFormatter = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const country = new Intl.DisplayNames([locale], { type: "region" }).of(group.countryCode) ?? group.countryCode;
  const headingId = `investment-${group.id}`;

  function statusLabel(item: ClientProjectRequestWithQuotes): string {
    if (item.status === "closed") {
      const reason = item.reviewNote ? tHeader("rejectedByTeam") : item.closedReason ? tHeader(`closedReason.${item.closedReason}`) : null;
      return `${tHeader("statusClosed")}${reason ? `: ${reason}` : ""}`;
    }
    if (item.status === "pending_review") return tHeader("statusPendingReview");
    if (item.status === "published") return tHeader("statusPublished");
    if (item.status === "accepted") return tHeader("statusAccepted");
    return tHeader("statusCollecting");
  }

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-brand-3 rounded-v5-card border border-brand-v5-line bg-brand-v5-surface p-brand-3 sm:p-brand-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-brand-3">
        <Stack gap={1}>
          <h2 id={headingId} className="font-sans text-lg font-semibold text-brand-v5-ink">
            {`${t("title")}: ${country}`}
          </h2>
          <Text tone="muted" surface="v5" variant="label">
            {[
              group.locationDetail,
              t("positionsCount", { count: positions.length }),
              `${t("submittedLabel")} ${dateFormatter.format(group.createdAt)}`,
            ]
              .filter((part): part is string => Boolean(part))
              .join(" · ")}
          </Text>
        </Stack>
        {actions}
      </div>

      <Text tone="muted" surface="v5" className="text-data">
        {t("positionHint")}
      </Text>
      <ul aria-label={t("positionsHeading")} className="flex flex-col gap-brand-2">
        {positions.map(({ item, details }) => {
          const family = item.families[0];
          const name = item.inspirationName ?? t("ownProject", { family: t(`families.${family}`) });
          return (
            <li key={item.id}>
              <details className="group rounded-data border border-brand-v5-line">
                <summary className="focus-ring flex cursor-pointer list-none items-center gap-brand-3 rounded-data p-brand-2 text-brand-v5-ink [&::-webkit-details-marker]:hidden">
                  <InspirationThumbnail src={item.inspirationImageUrl} className="size-14" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="break-words font-medium">
                      {item.positionIndex ? `${item.positionIndex}. ` : ""}
                      {name}
                    </span>
                    <span className="text-label text-brand-v5-muted">
                      {[t("units", { count: item.unitCount }), t("quotesCount", { count: item.quotes.length })].join(" · ")}
                    </span>
                    <span className="text-label font-medium">{statusLabel(item)}</span>
                  </span>
                  <ChevronDown className="size-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="border-t border-brand-v5-line p-brand-3">{details}</div>
              </details>
            </li>
          );
        })}
      </ul>

      {files && <div className="border-t border-brand-v5-line pt-brand-3">{files}</div>}
    </section>
  );
}
