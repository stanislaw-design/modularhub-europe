import { getTranslations } from "next-intl/server";
import { Heading } from "@/components/ui";
import { MARKET_COUNTRY_CODES } from "@/lib/countries";
import type { MarketStats as MarketStatsData } from "@/lib/data/producers";

interface MarketStatsProps {
  locale: string;
  stats: MarketStatsData;
}

// Spec 0090 AC-2: trzy liczby bez nazw producentów. Liczby z bazy podaje strona
// (getMarketStatsCached); przy błędzie bazy strona tej sekcji nie renderuje.
export async function MarketStats({ locale, stats }: MarketStatsProps) {
  const t = await getTranslations("MarketStats");
  const format = new Intl.NumberFormat(locale);
  const items = [
    { key: "producers", value: stats.verifiedProducers },
    { key: "models", value: stats.publishedModels },
    { key: "countries", value: MARKET_COUNTRY_CODES.length },
  ] as const;

  return (
    <section className="full-bleed border-t border-brand-v5-line py-brand-6">
      <div className="mx-auto flex max-w-[2000px] flex-col gap-brand-4 px-[3%] lg:flex-row lg:items-end lg:justify-between">
        <Heading level="h2" surface="v5" className="max-w-xl">
          {t("heading")}
        </Heading>
        <dl className="grid grid-cols-1 gap-brand-4 sm:grid-cols-3 sm:gap-brand-5">
          {items.map(({ key, value }) => (
            <div key={key} className="flex flex-col-reverse gap-1">
              <dt className="max-w-[22ch] text-body text-brand-v5-muted">{t(`${key}Label`, { count: value })}</dt>
              <dd className="font-display text-[clamp(2.5rem,4vw,4rem)] leading-none font-bold tracking-[-0.03em] text-brand-v5-ink tabular-nums">
                {format.format(value)}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
