import { FileText, SendHorizontal, ShieldCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Image from "next/image";
import type { ReactNode } from "react";
import { Container } from "@/components/ui";
import { MARKET_COUNTRY_CODES } from "@/lib/countries";
import type { MarketStats } from "@/lib/data/producers";

interface HeroProps {
  children?: ReactNode;
  locale?: string;
  /** Liczby z bazy (getMarketStatsCached). Bez nich pas dowodów pokazuje tylko odznaki procesu. */
  stats?: Pick<MarketStats, "verifiedProducers" | "publishedModels">;
}

// Full-bleed photo under the transparent overlay header (SiteHeader's
// isHomeRoute branch), content anchored bottom-left (spec 0025).
// Investor direction (2026-11-23): the photo shows a whole holiday park, not a
// single villa, so the first glance says "investment", not "buy a house".
// Reading order: eyebrow → heading → one sentence of value → the two doors →
// a hairline proof strip (numbers + process). The scrim is directional so the
// text column stays legible over a bright daylight render while the right side
// of the photo stays vivid.
// -mt-brand-5 fully cancels RouteShell's pt-brand-5 so the photo reaches the
// true top of the viewport; SiteHeader floats over it via fixed positioning.
export async function Hero({ children, locale = "pl", stats }: HeroProps) {
  const t = await getTranslations("Hero");
  const format = new Intl.NumberFormat(locale);
  const trustBadges = [
    { icon: ShieldCheck, label: t("trustVerified") },
    // Spec 0090: bez cen i bez oceny zgodności, więc odznaki mówią o samym procesie.
    { icon: SendHorizontal, label: t("trustOneRequest") },
    { icon: FileText, label: t("trustSummary") },
  ];
  const statItems = stats
    ? ([
        { key: "statProducers", value: stats.verifiedProducers },
        { key: "statModels", value: stats.publishedModels },
        { key: "statCountries", value: MARKET_COUNTRY_CODES.length },
      ] as const)
    : [];

  return (
    <section className="full-bleed -mt-brand-5 relative isolate flex min-h-[680px] flex-col justify-end overflow-hidden pt-28 pb-brand-5 text-brand-v5-paper lg:min-h-[min(100svh,960px)] lg:pb-brand-6">
      <Image
        src="/images/hero/inwestycja-park.webp"
        alt=""
        fill
        priority
        sizes="100vw"
        className="-z-10 object-cover object-[60%_55%]"
      />
      <Container className="mx-0 flex max-w-none flex-col items-start gap-brand-5 px-5 text-left sm:px-10 lg:gap-brand-6">
        <div className="flex max-w-4xl flex-col items-start gap-brand-3">
          {/* Phones show only the service name; the tagline would wrap. */}
          <p className="flex items-center gap-brand-2 text-data font-semibold tracking-[0.16em] text-brand-v5-amber uppercase">
            <span aria-hidden="true" className="h-px w-8 bg-brand-v5-amber" />
            <span>
              {t("eyebrowService")}
              <span className="hidden sm:inline"> · {t("eyebrowTagline")}</span>
            </span>
          </p>
          {/* hero-heading-mask (globals.css) clips only for the entrance's
              duration, then reverts to visible, so descenders/diacritics/the
              underline are never clipped once the heading settles. */}
          <div className="hero-heading-mask">
            <h1 className="hero-heading-in font-display text-[clamp(2.75rem,6.4vw,6.5rem)] leading-[0.95] font-bold tracking-[-0.045em] text-brand-v5-paper [text-shadow:0_2px_24px_rgba(0,0,0,0.35)]">
              <span className="block">
                {t("headingLine1")} {t("headingUnderline1")}
              </span>{" "}
              <span className="block">
                {t("headingLine2")} <span className="hero-underline">{t("headingUnderline2")}</span>
              </span>
            </h1>
          </div>
          <p className="max-w-[52ch] text-body-l text-brand-v5-paper/80">{t("subheading")}</p>
        </div>
        {children ? <div className="w-full max-w-3xl">{children}</div> : null}
        {/* Proof strip: the numbers when the database answered; the process
            badges only as a fallback, since the subheading already says the
            same thing and both together wrapped into a cluttered double row. */}
        <div className="w-full border-t border-brand-v5-paper/15 pt-brand-4">
          {statItems.length > 0 ? (
            <dl className="grid grid-cols-3 gap-brand-3 sm:flex sm:flex-wrap sm:gap-x-brand-6 sm:gap-y-brand-2">
              {statItems.map(({ key, value }) => (
                // dt before dd in the DOM (valid dl), number shown first visually:
                // stacked in three columns on phones, inline from sm up.
                <div
                  key={key}
                  className="flex flex-col-reverse justify-end gap-1 sm:flex-row-reverse sm:items-baseline sm:justify-end sm:gap-brand-2"
                >
                  <dt className="text-data text-brand-v5-paper/70 sm:whitespace-nowrap">{t(key, { count: value })}</dt>
                  <dd className="font-display text-[1.75rem] leading-none font-bold tracking-[-0.03em] text-brand-v5-paper tabular-nums sm:text-[2rem]">
                    {format.format(value)}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
          <ul className="flex flex-col items-start gap-brand-2 sm:flex-row sm:flex-wrap sm:gap-x-brand-4">
            {trustBadges.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="flex items-center gap-brand-1 text-data font-medium text-brand-v5-paper/85"
              >
                <Icon className="size-4 shrink-0 text-brand-v5-amber" aria-hidden="true" />
                {label}
              </li>
            ))}
          </ul>
          )}
        </div>
      </Container>
      {/* Directional scrim: darkest behind the text column and along the
          bottom proof strip, a light band at the top for the overlay header,
          and the right half of the park left almost untouched. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,rgba(8,12,10,0.82)_0%,rgba(8,12,10,0.6)_32%,rgba(8,12,10,0.12)_62%,transparent_80%),linear-gradient(to_top,rgba(8,12,10,0.85)_0%,rgba(8,12,10,0.35)_30%,transparent_55%),linear-gradient(to_bottom,rgba(8,12,10,0.55)_0%,transparent_22%)]"
      />
      {/* Sentinel FloatingRequestButton observes to know when the hero has
          scrolled out of view, a plain marker rather than watching Hero's
          own root, so its visibility threshold doesn't shift if Hero's
          height/padding changes later. */}
      <div id="hero-end" aria-hidden="true" className="absolute right-0 bottom-0 left-0 h-px" />
    </section>
  );
}
