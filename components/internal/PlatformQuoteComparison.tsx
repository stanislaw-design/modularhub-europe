import { Check, Star } from "lucide-react";
import type { ReactNode } from "react";
import { DownloadQuotePdfButton } from "@/components/klient/DownloadQuotePdfButton";
import { ExpandableText } from "@/components/internal/ExpandableText";
import {
  LargeOrderQuoteStatusPill,
  LargeOrderTonePill,
} from "@/components/internal/LargeOrderPills";
import { MarkPlatformQuoteButton } from "@/components/internal/PlatformSelectionControls";
import { QuotePublicationControls } from "@/components/internal/QuotePublicationControls";
import { Text } from "@/components/ui";
import type { LargeOrderQuoteForAdmin } from "@/lib/db/queries";
import {
  QUOTE_LOGISTICS_ITEMS,
  storedLogisticsSchema,
  type QuoteLogisticsItem,
} from "@/lib/project-quote-specs";

const LOGISTICS_LABEL: Record<QuoteLogisticsItem, string> = {
  transport: "Transport",
  assembly: "Montaż",
  crane: "Dźwig",
};

const LABEL_CLASS =
  "text-label font-medium uppercase tracking-[0.08em] text-brand-technical-graphite";

function formatMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat("pl-PL", { style: "currency", currency }).format(
    cents / 100,
  );
}

// Pozycja logistyki jako tekst: kwota, widełki albo "do późniejszej wyceny" (nigdy zero); null gdy brak.
function formatLogisticsItem(
  raw: Record<string, unknown>,
  item: QuoteLogisticsItem,
  currency: string,
): string | null {
  const parsed = storedLogisticsSchema.safeParse(raw);
  const value = parsed.success ? parsed.data[item] : undefined;
  if (!value) return null;
  const note = value.note ? ` (${value.note})` : "";
  if (value.mode === "tbd") return `do późniejszej wyceny${note}`;
  if (value.mode === "amount")
    return `${formatMoney(value.amountCents, currency)}${note}`;
  return `${formatMoney(value.amountCents, currency)} do ${formatMoney(value.maxAmountCents, currency)}${note}`;
}

function taxLabel(quote: LargeOrderQuoteForAdmin): string {
  return `${quote.priceTaxMode === "gross" ? "brutto" : "netto"}${quote.vatRatePercent ? `, VAT ${quote.vatRatePercent}%` : ""}`;
}

// Data "RRRR-MM-DD" jako "1.03.2027"; inny format zostaje bez zmian.
function formatDate(value: string | null): string | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  return `${Number(match[3])}.${match[2]}.${match[1]}`;
}

// Okno dostawy krótko: "1.03–15.04.2027" w jednym roku, inaczej pełne daty.
function deliveryWindow(quote: LargeOrderQuoteForAdmin): string | null {
  const { deliveryWindowFrom: from, deliveryWindowTo: to } = quote;
  if (!from && !to) return null;
  if (!to) return `od ${formatDate(from)}`;
  if (!from) return `do ${formatDate(to)}`;
  const fromText = formatDate(from) as string;
  const toText = formatDate(to) as string;
  if (from.slice(0, 4) === to.slice(0, 4) && /^\d{4}-/.test(from)) {
    return `${fromText.slice(0, fromText.lastIndexOf("."))}–${toText}`;
  }
  return `${fromText}–${toText}`;
}

function leadTime(quote: LargeOrderQuoteForAdmin): string | null {
  return quote.proposedLeadTimeWeeks
    ? `${quote.proposedLeadTimeWeeks} tyg.`
    : null;
}

function anchorId(quoteId: string): string {
  return `oferta-${quoteId}`;
}

const dateTimeFormatter = new Intl.DateTimeFormat("pl-PL", {
  dateStyle: "medium",
  timeStyle: "short",
});

// Najlepsza cena i najkrótszy termin wśród ofert. Ceny porównujemy tylko w tej samej walucie i tym
// samym trybie netto/brutto (spec 0077: bez przeliczania walut), i tylko gdy jest z czym porównać.
function findBest(quotes: LargeOrderQuoteForAdmin[]): {
  cheapest: Set<string>;
  fastest: Set<string>;
} {
  const cheapest = new Set<string>();
  const groups = new Map<string, LargeOrderQuoteForAdmin[]>();
  for (const quote of quotes) {
    if (quote.totalPriceCents === null) continue;
    const key = `${quote.currency}|${quote.priceTaxMode}`;
    groups.set(key, [...(groups.get(key) ?? []), quote]);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const min = Math.min(
      ...group.map((quote) => quote.totalPriceCents as number),
    );
    for (const quote of group)
      if (quote.totalPriceCents === min) cheapest.add(quote.id);
  }

  const fastest = new Set<string>();
  const withLead = quotes.filter((quote) => quote.proposedLeadTimeWeeks);
  if (withLead.length >= 2) {
    const min = Math.min(
      ...withLead.map((quote) => quote.proposedLeadTimeWeeks as number),
    );
    for (const quote of withLead)
      if (quote.proposedLeadTimeWeeks === min) fastest.add(quote.id);
  }
  return { cheapest, fastest };
}

// Spec 0077 AC-15: wszystkie aktywne oferty projektu własnego, od razu po złożeniu, bez publikacji.
// Najpierw każda oferta jako osobna karta (pełna treść i akcje), niżej krótkie zestawienie
// (oferta = wiersz, tylko krótkie pola), więc przy wielu ofertach strona rośnie w dół, a nie w bok.
// Waluty nie są przeliczane, cena netto i brutto jest jasno oznaczona. Oferty zastąpione są ukryte.
export function PlatformQuoteComparison({
  requestId,
  quotes,
  markedQuoteId,
  selectionOpen,
}: {
  requestId: string;
  quotes: LargeOrderQuoteForAdmin[];
  markedQuoteId: string | null;
  // Wybór jeszcze nie zakończony: można oznaczać oferty i dodawać komentarz.
  selectionOpen: boolean;
}) {
  const visible = quotes.filter((quote) => quote.status !== "superseded");
  if (visible.length === 0) {
    return (
      <div className="rounded-card border border-dashed border-brand-steel p-brand-4">
        <Text tone="muted">
          Nikt jeszcze nie złożył oferty. Pojawią się tutaj od razu, gdy
          producenci odpowiedzą przed terminem.
        </Text>
      </div>
    );
  }

  const best = findBest(visible);

  return (
    <div className="flex flex-col gap-brand-5">
      <div className="flex flex-col gap-brand-3">
        {visible.map((quote, index) => (
          <PlatformQuoteCard
            key={quote.id}
            quote={quote}
            index={index}
            requestId={requestId}
            isMarked={markedQuoteId === quote.id}
            selectionOpen={selectionOpen}
            isCheapest={best.cheapest.has(quote.id)}
            isFastest={best.fastest.has(quote.id)}
          />
        ))}
      </div>
      {visible.length >= 2 && (
        <QuoteSummaryTable
          quotes={visible}
          markedQuoteId={markedQuoteId}
          best={best}
        />
      )}
    </div>
  );
}

function PlatformQuoteCard({
  quote,
  index,
  requestId,
  isMarked,
  selectionOpen,
  isCheapest,
  isFastest,
}: {
  quote: LargeOrderQuoteForAdmin;
  index: number;
  requestId: string;
  isMarked: boolean;
  selectionOpen: boolean;
  isCheapest: boolean;
  isFastest: boolean;
}) {
  const logistics = QUOTE_LOGISTICS_ITEMS.map((item) => ({
    label: LOGISTICS_LABEL[item],
    value: formatLogisticsItem(quote.logistics, item, quote.currency),
  })).filter((entry) => entry.value);
  const details = [
    { label: "Plan płatności", value: quote.paymentPlan },
    { label: "Gwarancja", value: quote.warrantyNote },
    { label: "Uwagi producenta", value: quote.notes },
  ].filter((item): item is { label: string; value: string } =>
    Boolean(item.value),
  );
  const highlighted = isMarked || quote.status === "accepted";
  const canAct = quote.status === "active" && selectionOpen;

  return (
    <article
      id={anchorId(quote.id)}
      aria-labelledby={`${anchorId(quote.id)}-title`}
      className={`scroll-mt-brand-5 flex flex-col overflow-hidden rounded-card border ${
        highlighted
          ? "border-emerald-500/60 ring-1 ring-emerald-500/30"
          : "border-brand-steel"
      }`}
    >
      <header className="flex flex-wrap items-start justify-between gap-brand-2 p-brand-3">
        <div className="min-w-0">
          <p className={LABEL_CLASS}>Oferta {index + 1}</p>
          <h3
            id={`${anchorId(quote.id)}-title`}
            className="text-body-l font-semibold"
          >
            {quote.producerName}
          </h3>
          {quote.variantLabel && (
            <p className="break-words text-body">{quote.variantLabel}</p>
          )}
          <p className="text-data text-brand-technical-graphite">
            Złożona {dateTimeFormatter.format(quote.submittedAt)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-brand-2">
          {isMarked && quote.status === "active" && (
            <LargeOrderTonePill tone="emerald" icon={Check}>
              Oznaczona
            </LargeOrderTonePill>
          )}
          <LargeOrderQuoteStatusPill status={quote.status} />
          {quote.hasPdf && <DownloadQuotePdfButton quoteId={quote.id} />}
        </div>
      </header>

      {quote.kind === "pdf_only" || quote.totalPriceCents === null ? (
        <div className="border-t border-brand-steel bg-brand-steel/10 p-brand-3">
          <p className={LABEL_CLASS}>Cena łączna</p>
          <p className="text-h3 font-semibold">Cena w PDF</p>
          <p className="text-data text-brand-technical-graphite">
            Producent wysłał samą ofertę PDF.
          </p>
        </div>
      ) : (
        <dl className="grid grid-cols-2 gap-px border-t border-brand-steel bg-brand-steel sm:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <KeyFigure
            label="Cena łączna"
            badge={isCheapest ? "najniższa" : undefined}
          >
            <span className="block text-h3 font-semibold tabular-nums">
              {formatMoney(quote.totalPriceCents, quote.currency)}
            </span>
            <span className="block text-data text-brand-technical-graphite">
              {taxLabel(quote)}
            </span>
          </KeyFigure>
          <KeyFigure label="Cena za sztukę">
            {quote.unitPriceCents
              ? formatMoney(quote.unitPriceCents, quote.currency)
              : null}
          </KeyFigure>
          <KeyFigure
            label="Produkcja"
            badge={isFastest ? "najkrótsza" : undefined}
          >
            {leadTime(quote)}
            {deliveryWindow(quote) && (
              <span className="block text-data font-normal text-brand-technical-graphite">
                dostawa {deliveryWindow(quote)}
              </span>
            )}
          </KeyFigure>
          <KeyFigure label="Ważna do">{formatDate(quote.validUntil)}</KeyFigure>
        </dl>
      )}

      {(logistics.length > 0 ||
        quote.scopeIncluded ||
        quote.scopeExcluded ||
        details.length > 0) && (
        <div className="flex flex-col gap-brand-4 border-t border-brand-steel p-brand-3">
          {logistics.length > 0 && (
            <div>
              <p className={LABEL_CLASS}>Logistyka</p>
              <ul className="mt-brand-1 flex flex-wrap gap-x-brand-4 gap-y-brand-1 text-body">
                {logistics.map((entry) => (
                  <li key={entry.label}>
                    <span className="text-brand-technical-graphite">
                      {entry.label}:
                    </span>{" "}
                    {entry.value}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(quote.scopeIncluded || quote.scopeExcluded) && (
            <div className="grid gap-brand-4 md:grid-cols-2">
              <div className="min-w-0">
                <p className={LABEL_CLASS}>W cenie</p>
                <div className="mt-brand-1">
                  {quote.scopeIncluded ? (
                    <ExpandableText text={quote.scopeIncluded} />
                  ) : (
                    <Text tone="muted">nie podano</Text>
                  )}
                </div>
              </div>
              <div className="min-w-0">
                <p className={LABEL_CLASS}>Poza ceną</p>
                <div className="mt-brand-1">
                  {quote.scopeExcluded ? (
                    <ExpandableText text={quote.scopeExcluded} />
                  ) : (
                    <Text tone="muted">nie podano</Text>
                  )}
                </div>
              </div>
            </div>
          )}

          {details.length > 0 && (
            <dl className="grid gap-brand-4 md:grid-cols-2">
              {details.map((item) => (
                <div key={item.label} className="min-w-0">
                  <dt className={LABEL_CLASS}>{item.label}</dt>
                  <dd className="mt-brand-1">
                    <ExpandableText text={item.value} lines={4} />
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}

      {(quote.advisorNote ||
        canAct ||
        quote.status === "accepted" ||
        quote.status === "rejected") && (
        <footer className="flex flex-col gap-brand-3 border-t border-brand-steel bg-brand-steel/10 p-brand-3 md:flex-row md:items-start md:justify-between">
          <div className="flex min-w-0 flex-1 flex-col gap-brand-2">
            {(quote.advisorNote || canAct) && (
              <p className={LABEL_CLASS}>Komentarz ModularHub</p>
            )}
            {quote.advisorNote && (
              <p className="whitespace-pre-line break-words text-body">
                {quote.advisorNote}
              </p>
            )}
            {canAct && (
              <QuotePublicationControls
                quoteId={quote.id}
                advisorNote={quote.advisorNote}
                isPublished={false}
                isSelected={false}
              />
            )}
          </div>
          <div className="shrink-0">
            {quote.status === "accepted" ? (
              <span className="inline-flex items-center gap-brand-1 font-medium text-emerald-700 dark:text-emerald-300">
                <Check className="size-4" aria-hidden="true" />
                Wybrana
              </span>
            ) : quote.status === "rejected" ? (
              <span className="text-brand-technical-graphite">Niewybrana</span>
            ) : canAct ? (
              <MarkPlatformQuoteButton
                requestId={requestId}
                quoteId={quote.id}
                isMarked={isMarked}
              />
            ) : null}
          </div>
        </footer>
      )}
    </article>
  );
}

function KeyFigure({
  label,
  badge,
  children,
}: {
  label: string;
  badge?: string;
  children: ReactNode;
}) {
  const empty = children === null || children === undefined || children === "";
  return (
    <div className="bg-brand-warm-white p-brand-3">
      <dt className={`${LABEL_CLASS} flex flex-wrap items-center gap-brand-1`}>
        {label}
        {badge && <BestBadge>{badge}</BestBadge>}
      </dt>
      <dd
        className={`mt-brand-1 tabular-nums ${empty ? "text-brand-technical-graphite" : "font-semibold"}`}
      >
        {empty ? "brak" : children}
      </dd>
    </div>
  );
}

function BestBadge({ children }: { children: string }) {
  return (
    <span className="inline-flex items-center gap-0.5 rounded-data bg-emerald-500/15 px-1.5 py-0.5 text-[0.7rem] normal-case tracking-normal text-emerald-800 dark:text-emerald-300">
      <Star className="size-3" aria-hidden="true" />
      {children}
    </span>
  );
}

// Zestawienie pod kartami: jedna oferta w wierszu, tylko krótkie pola, bez przewijania w bok.
function QuoteSummaryTable({
  quotes,
  markedQuoteId,
  best,
}: {
  quotes: LargeOrderQuoteForAdmin[];
  markedQuoteId: string | null;
  best: { cheapest: Set<string>; fastest: Set<string> };
}) {
  const headClass = `p-brand-2 text-left ${LABEL_CLASS}`;
  return (
    <section
      aria-labelledby="platform-quote-summary-heading"
      className="flex flex-col gap-brand-2"
    >
      <h3
        id="platform-quote-summary-heading"
        className="text-body-l font-semibold"
      >
        Zestawienie ofert
      </h3>
      <div className="overflow-x-auto rounded-card border border-brand-steel">
        <table className="w-full border-collapse text-body">
          <thead>
            <tr className="border-b border-brand-steel bg-brand-steel/20">
              <th scope="col" className={headClass}>
                Producent
              </th>
              <th scope="col" className={`${headClass} text-right`}>
                Cena łączna
              </th>
              <th scope="col" className={`${headClass} text-right`}>
                Za sztukę
              </th>
              <th scope="col" className={headClass}>
                Produkcja i dostawa
              </th>
              <th scope="col" className={headClass}>
                Ważna do
              </th>
            </tr>
          </thead>
          <tbody>
            {quotes.map((quote) => {
              const isMarked =
                markedQuoteId === quote.id || quote.status === "accepted";
              return (
                <tr
                  key={quote.id}
                  className={`border-b border-brand-steel/50 align-top last:border-b-0 ${isMarked ? "bg-emerald-500/5" : ""}`}
                >
                  <th scope="row" className="p-brand-2 text-left font-medium">
                    <a
                      href={`#${anchorId(quote.id)}`}
                      className="underline-offset-2 hover:underline"
                    >
                      {quote.producerName}
                    </a>
                    {isMarked && (
                      <Check
                        className="ml-brand-1 inline size-4 text-emerald-700 dark:text-emerald-300"
                        aria-label="oznaczona"
                      />
                    )}
                    {quote.variantLabel && (
                      <span
                        className="block break-words text-data font-normal text-brand-technical-graphite"
                        style={{
                          display: "-webkit-box",
                          WebkitBoxOrient: "vertical",
                          WebkitLineClamp: 2,
                          overflow: "hidden",
                        }}
                        title={quote.variantLabel}
                      >
                        {quote.variantLabel}
                      </span>
                    )}
                  </th>
                  <td className="whitespace-nowrap p-brand-2 text-right tabular-nums">
                    {quote.totalPriceCents === null ? (
                      <span className="text-brand-technical-graphite">
                        Cena w PDF
                      </span>
                    ) : (
                      <>
                        <span
                          className={`block ${best.cheapest.has(quote.id) ? "font-semibold text-emerald-800 dark:text-emerald-300" : "font-medium"}`}
                        >
                          {formatMoney(quote.totalPriceCents, quote.currency)}
                        </span>
                        <span className="block text-data text-brand-technical-graphite">
                          {taxLabel(quote)}
                        </span>
                      </>
                    )}
                  </td>
                  <td className="whitespace-nowrap p-brand-2 text-right tabular-nums">
                    {quote.unitPriceCents ? (
                      formatMoney(quote.unitPriceCents, quote.currency)
                    ) : (
                      <Dash />
                    )}
                  </td>
                  <td className="whitespace-nowrap p-brand-2">
                    <span
                      className={`block ${best.fastest.has(quote.id) ? "font-semibold text-emerald-800 dark:text-emerald-300" : ""}`}
                    >
                      {leadTime(quote) ?? <Dash />}
                    </span>
                    {deliveryWindow(quote) && (
                      <span className="block text-data text-brand-technical-graphite">
                        {deliveryWindow(quote)}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap p-brand-2">
                    {formatDate(quote.validUntil) ?? <Dash />}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-data text-brand-technical-graphite">
        Waluty nie są przeliczane. Najniższą cenę wyróżniamy tylko między
        ofertami w tej samej walucie i tym samym trybie netto/brutto.
      </p>
    </section>
  );
}

function Dash() {
  return <span className="text-brand-technical-graphite">brak</span>;
}
