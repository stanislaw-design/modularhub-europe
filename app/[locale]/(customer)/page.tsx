import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ClosingDoors } from "@/components/klient/ClosingDoors";
import { EntryDoors } from "@/components/klient/EntryDoors";
import { Faq } from "@/components/klient/Faq";
import { FeaturedProjectShowcase } from "@/components/klient/FeaturedProjectShowcase";
import { FloatingRequestButton } from "@/components/klient/FloatingRequestButton";
import { Hero } from "@/components/klient/Hero";
import { HomeStructuredData } from "@/components/klient/HomeStructuredData";
import { InspirationTeaser } from "@/components/klient/InspirationTeaser";
import { MarketStats } from "@/components/klient/MarketStats";
import { ModularProjectsSteps } from "@/components/klient/ModularProjectsSteps";
import { ProducerInvite } from "@/components/klient/ProducerInvite";
import { getMarketStatsCached, getProjectsCached } from "@/lib/data/public-cache";
import { routing, type Locale } from "@/lib/i18n/routing";
import { captureError } from "@/lib/observability/errors";

const OG_IMAGE = "/images/og/home.jpg";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "HomePage" });
  const languageAlternates = Object.fromEntries(routing.locales.map((code) => [code, `/${code}`]));

  return {
    title: { absolute: t("metaTitle") },
    description: t("metaDescription"),
    alternates: {
      canonical: `/${locale}`,
      languages: { ...languageAlternates, "x-default": `/${routing.defaultLocale}` },
    },
    // Strona ustawia openGraph sama: płytkie scalenie metadanych zastępuje openGraph layoutu.
    openGraph: {
      title: t("metaTitle"),
      description: t("metaDescription"),
      url: `/${locale}`,
      locale,
      type: "website",
      images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: t("metaTitle") }],
    },
    twitter: {
      card: "summary_large_image",
      title: t("metaTitle"),
      description: t("metaDescription"),
      images: [{ url: OG_IMAGE, alt: t("metaTitle") }],
    },
  };
}

// Spec 0090 AC-1 do AC-3: strona główna inwestora. Dwoje drzwi (zapytanie albo
// inspiracje) w hero i na końcu, między nimi inspiracje, proces ModularProjects
// i liczby producentów bez nazw.
export default async function KlientHomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  // Awaria jednego zapytania (np. limit bazy) ukrywa tylko zależną od niego sekcję, nie całą
  // stronę (spec 0073 AC-8). Błąd idzie do Sentry z area/section, żeby ukrycie nie było ciche.
  const [housesResult, otherFamiliesResult, statsResult] = await Promise.allSettled([
    getProjectsCached({ locale: locale as Locale }),
    getProjectsCached({ locale: locale as Locale, family: "wiecej-niz-dom" }),
    getMarketStatsCached(),
  ]);
  if (housesResult.status === "rejected") {
    captureError(housesResult.reason, { area: "home", section: "projects" });
  }
  if (otherFamiliesResult.status === "rejected") {
    captureError(otherFamiliesResult.reason, { area: "home", section: "projects-more-than-house" });
  }
  if (statsResult.status === "rejected") {
    captureError(statsResult.reason, { area: "home", section: "market-stats" });
  }
  const inspirationProjects = [
    ...(housesResult.status === "fulfilled" ? housesResult.value : []),
    ...(otherFamiliesResult.status === "fulfilled" ? otherFamiliesResult.value : []),
  ];

  return (
    <div className="flex flex-col">
      <HomeStructuredData locale={locale} />
      <Hero locale={locale} stats={statsResult.status === "fulfilled" ? statsResult.value : undefined}>
        <EntryDoors locale={locale} location="hero" />
      </Hero>
      <FeaturedProjectShowcase locale={locale} />
      <InspirationTeaser locale={locale} projects={inspirationProjects} />
      <ModularProjectsSteps />
      {statsResult.status === "fulfilled" ? <MarketStats locale={locale} stats={statsResult.value} /> : null}
      <ProducerInvite locale={locale} />
      <ClosingDoors locale={locale} />
      <Faq />
      <FloatingRequestButton locale={locale} />
    </div>
  );
}
