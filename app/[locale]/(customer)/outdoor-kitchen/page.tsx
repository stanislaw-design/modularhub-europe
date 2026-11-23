import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { CategoryHeading } from "@/components/klient/CategoryHeading";
import { FamilyTabs } from "@/components/klient/FamilyTabs";
import { ResultCard } from "@/components/klient/ResultCard";
import { Heading, Stack, Text } from "@/components/ui";
import { RouteWidthMarker } from "@/components/RouteWidthMarker";
import { getOutdoorKitchensCached } from "@/lib/data/public-cache";
import { routing, type Locale } from "@/lib/i18n/routing";
import { splitOutdoorKitchenSections } from "@/lib/outdoor-kitchen-sections";
import { resolveProductHref } from "@/lib/product-family-groups";

type PageParams = { locale: string };

interface OutdoorKitchenCategoryPageProps {
  params: Promise<PageParams>;
}

// Strona kategorii kuchni ogrodowych (spec 0086 AC-12 do AC-14): dwie sekcje (w obudowie, modułowe) z kartami
// ResultCard i lewy panel jak na /sauna. Spec 0090 AC-12: ściana inspiracji z ustaloną rodziną i wstępem dla
// inwestora. Kuchnie nie mają wymiaru wielkości, więc nie zostaje żaden filtr (typ i tak dzieli listę na sekcje),
// a stare parametry adresu (typ, cena, sortowanie) są ignorowane. Canonical zawsze bez parametrów.
export async function generateMetadata({ params }: { params: Promise<PageParams> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "OutdoorKitchenCategoryPage" });
  const canonicalPath = `/${locale}/outdoor-kitchen`;
  const languageAlternates = Object.fromEntries(routing.locales.map((code) => [code, `/${code}/outdoor-kitchen`]));

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: {
      canonical: canonicalPath,
      languages: { ...languageAlternates, "x-default": `/${routing.defaultLocale}/outdoor-kitchen` },
    },
    openGraph: { title: t("metaTitle"), description: t("metaDescription"), url: canonicalPath },
  };
}

// Lista z bazy stoi za Suspense, tak jak na /sauna (spec 0078).
export default function OutdoorKitchenCategoryPage(props: OutdoorKitchenCategoryPageProps) {
  return (
    <Suspense
      fallback={
        <div className="results-shell min-h-[60vh]" aria-busy="true">
          <RouteWidthMarker name="results-wide" />
        </div>
      }
    >
      <OutdoorKitchenCategoryContent {...props} />
    </Suspense>
  );
}

async function OutdoorKitchenCategoryContent({ params }: OutdoorKitchenCategoryPageProps) {
  const { locale } = await params;
  const [t, projects] = await Promise.all([
    getTranslations({ locale, namespace: "OutdoorKitchenCategoryPage" }),
    getOutdoorKitchensCached(locale as Locale),
  ]);
  const sections = splitOutdoorKitchenSections(projects);
  const listed = sections.flatMap((section) => section.projects);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: t("heading"),
    itemListElement: listed.map((project, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: resolveProductHref(project.family, project.id, locale, project.slug),
      name: project.name,
    })),
  };

  return (
    <>
      {listed.length > 0 && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      )}
      {/* Jak /sauna: od `lg` przełącznik rodziny w lewym, przyklejonym panelu, wyniki w drugiej kolumnie. */}
      <div className="results-shell grid gap-x-brand-5 gap-y-brand-5 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start lg:px-brand-4 lg:pt-brand-4">
        <RouteWidthMarker name="results-wide" />
        <div className="flex flex-col gap-brand-3 lg:sticky lg:top-24 lg:col-start-1 lg:row-start-1">
          <FamilyTabs locale={locale} family="outdoor-kitchen" />
        </div>
        <Stack gap={5} className="lg:col-start-2 lg:row-start-1">
          <Stack gap={2}>
            <CategoryHeading locale={locale} title={t("heading")} count={listed.length} />
            <Text tone="muted" surface="v5" measure>
              {t("intro")}
            </Text>
          </Stack>

          {sections.length === 0 ? (
            // AC-13: brak produktów to pusty stan z drogą dalej, nigdy 404.
            <Stack gap={2} className="rounded-v5-card border border-brand-v5-line p-brand-5">
              <Text surface="v5" className="font-semibold">
                {t("emptyHeading")}
              </Text>
              <Link
                href={`/${locale}/results`}
                className="focus-ring w-fit rounded-data text-data font-semibold text-brand-v5-ink underline underline-offset-2"
              >
                {t("emptyLink")}
              </Link>
            </Stack>
          ) : (
            sections.map((section) => (
              <section
                key={section.kitchenType}
                aria-labelledby={`sekcja-${section.kitchenType}`}
                className="flex flex-col gap-brand-3"
              >
                <Stack gap={1}>
                  <Heading level="h2" surface="v5" className="text-h3">
                    <span id={`sekcja-${section.kitchenType}`}>{t(`sections.${section.kitchenType}.heading`)}</span>
                  </Heading>
                  <Text tone="muted" surface="v5" measure>
                    {t(`sections.${section.kitchenType}.intro`)}
                  </Text>
                </Stack>
                <ul className="grid gap-brand-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  {section.projects.map((project) => (
                    <li key={project.id}>
                      <ResultCard project={project} locale={locale} />
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </Stack>
      </div>
    </>
  );
}
