import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FamilyTabs } from "@/components/klient/FamilyTabs";
import { ResultsFilterBar } from "@/components/klient/ResultsFilterBar";
import { ResultsSelection } from "@/components/klient/ResultsSelection";
import { Stack } from "@/components/ui";
import { getProjectsForRequestCached } from "@/lib/data/public-cache";
import { routing, type Locale } from "@/lib/i18n/routing";
import {
  familyHasSizeFilter,
  hasSearchFilterParams,
  parseInspirationSearchParams,
  sortResults,
} from "@/lib/results-filters";
import { RouteWidthMarker } from "@/components/RouteWidthMarker";

type PageParams = { locale: string };

interface ResultsPageProps {
  params: Promise<PageParams>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

// Spec 0090 AC-10: własny tytuł, opis i canonical w czterech językach. Canonical
// zawsze bez parametrów; noindex dla widoku z filtrem ustawia sama strona
// znacznikiem <meta robots>, bo metadane nie czytają searchParams (spec 0078).
export async function generateMetadata({ params }: { params: Promise<PageParams> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "ResultsPage" });
  const canonicalPath = `/${locale}/results`;
  const languageAlternates = Object.fromEntries(routing.locales.map((code) => [code, `/${code}/results`]));

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: {
      canonical: canonicalPath,
      languages: { ...languageAlternates, "x-default": `/${routing.defaultLocale}/results` },
    },
    openGraph: { title: t("metaTitle"), description: t("metaDescription"), url: canonicalPath },
  };
}

// Spec 0078: szkielet strony jest statyczny, a wyniki (zależne od searchParams)
// strumieniują się za Suspense.
export default function WynikiPage(props: ResultsPageProps) {
  return (
    <Suspense fallback={<div className="results-shell min-h-[60vh]" aria-busy="true"><RouteWidthMarker name="results-wide" /></div>}>
      <WynikiResults {...props} />
    </Suspense>
  );
}

// Ściana inspiracji (spec 0090 AC-11): filtry to tylko rodzina i metraż, każdy
// inny parametr adresu jest ignorowany bez błędu.
async function WynikiResults({ params, searchParams }: ResultsPageProps) {
  const [{ locale }, rawSearchParams] = await Promise.all([params, searchParams]);
  const filter = parseInspirationSearchParams(rawSearchParams);
  const projects = await getProjectsForRequestCached({ ...filter, locale: locale as Locale });
  const sortedProjects = sortResults(projects);
  const showSizeFields = familyHasSizeFilter(filter.family);

  // Rodzina renderowana dwa razy: w lewym panelu / arkuszu filtrów na telefonie
  // (wewnątrz ResultsFilterBar) i w kolumnie treści między `sm` a `lg`. Zwykły
  // server component sterowany adresem, więc obie kopie pokazują ten sam stan.
  const familyFilter = (
    <FamilyTabs locale={locale} family={filter.family} sizeMin={filter.sizeMin} sizeMax={filter.sizeMax} />
  );

  return (
    <>
      {hasSearchFilterParams(rawSearchParams) && <meta name="robots" content="noindex, follow" />}
      <div className="results-shell grid gap-x-brand-5 gap-y-brand-5 lg:px-brand-4 lg:pt-brand-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
        <RouteWidthMarker name="results-wide" />
        <ResultsFilterBar
          locale={locale}
          filter={filter}
          showSizeFields={showSizeFields}
          mobileFilters={familyFilter}
          sidebarFilters={familyFilter}
        />
        <Stack gap={5} className="lg:col-start-2 lg:row-start-1">
          <div className="hidden sm:contents lg:hidden">{familyFilter}</div>
          <ResultsSelection
            locale={locale}
            family={filter.family}
            serverItems={sortedProjects.map((project) => ({ project }))}
          />
        </Stack>
      </div>
    </>
  );
}
