import { Suspense } from "react";
import { PageviewAttribution } from "@/components/analytics/PageviewAttribution";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { projectRequestHref } from "@/lib/project-request-href";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { Button, Card, DataText, Heading, Text } from "@/components/ui";
import { GalleryLightboxProvider } from "@/components/klient/ProjectGalleryLightbox";
import { ProjectGalleryTabs } from "@/components/klient/ProjectGalleryTabs";
import { ProjectDocumentsAndFaq } from "@/components/klient/ProjectDocumentsAndFaq";
import { ProjectLogistics } from "@/components/klient/ProjectLogistics";
import { ProjectOptionsConfigurator } from "@/components/klient/ProjectOptionsConfigurator";
import { ProjectFeatureTiles } from "@/components/klient/ProjectFeatureTiles";
import { ProjectSectionNav } from "@/components/klient/ProjectSectionNav";
import { ProjectVariantPicker } from "@/components/klient/ProjectVariantPicker";
import { ProjectVideoSection } from "@/components/klient/ProjectVideoSection";
import { OutdoorTvPartnerSection } from "@/components/klient/OutdoorTvPartnerSection";
import { SaunaTechnicalSpecs } from "@/components/klient/SaunaTechnicalSpecs";
import {
  flattenSelectedProductOptionIds,
  getDefaultProjectVariant,
  resolveSelectedProductOptions,
  toggleProductOption,
} from "@/lib/data/project-variants";
import { getProductAltSubject } from "@/lib/product-alt";
import {
  getProducerByIdCached,
  getProducerPhotoUrlCached,
  getProductOptionGroupsCached,
  getProjectBySlugOrIdCached,
} from "@/lib/data/public-cache";
import type { CompletionStandard } from "@/lib/data/types";
import { routing, type Locale } from "@/lib/i18n/routing";
import { resolveProductHref } from "@/lib/product-family-groups";
import { RouteWidthMarker } from "@/components/RouteWidthMarker";

// Spec 0078: strona szczegółów czyta searchParams (wariant, opcje, kraj) w całej treści,
// więc nie jest w pełni statyczna. Dane są z "use cache", sesja nie jest czytana na serwerze.
// Pełna statyka wymaga przeniesienia wyboru wariantu do wysp klienckich (osobna decyzja).
export const instant = false;

function firstParam(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

// Klon dzisiejszego search params (ten sam wzorzec co /project/[slug] i
// /outdoor-tv/[slug]): zachowuje cały ciąg zapytania przy przekierowaniu id ->
// slug (spec 0058 AC-4), zamiast go gubić.
function preserveQuery(searchParams: PageSearchParams): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    const resolved = firstParam(value);
    if (resolved) params.set(key, resolved);
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

type PageParams = { locale: string; slug: string };
type PageSearchParams = { [key: string]: string | string[] | undefined };

// Produkt musi być spa-modulowe/sauna, inaczej 404 (spec 0061 AC-11): żadna
// strona produktu nie renderuje cudzego produktu pod swoim adresem.
function isSaunaProduct(project: { family: string; spaSubcategory?: string | null }): boolean {
  return project.family === "spa-modulowe" && project.spaSubcategory === "sauna";
}

export async function generateMetadata({
  params,
}: {
  params: Promise<PageParams>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const project = await getProjectBySlugOrIdCached(slug, locale as Locale);
  if (!project || !isSaunaProduct(project)) return {};

  const altSubject = await getProductAltSubject(project, locale);
  const description = `${altSubject}.`;  // Spec 0090 AC-7: bez ceny.
  const canonicalSegment = project.slug ?? project.id;
  const canonicalPath = `/${locale}/sauna/${canonicalSegment}`;

  const languageAlternates = Object.fromEntries(
    routing.locales.map((code) => [code, `/${code}/sauna/${canonicalSegment}`]),
  );

  return {
    title: `${altSubject} | ModularHub Europe`,
    description,
    alternates: {
      canonical: canonicalPath,
      languages: { ...languageAlternates, "x-default": `/${routing.defaultLocale}/sauna/${canonicalSegment}` },
    },
    // Spec 0058 AC-7, spec 0061 AC-9: ten sam wzorzec co /project/[slug] i /outdoor-tv/[slug].
    ...(project.status !== "published" ? { robots: { index: false, follow: false } } : {}),
    openGraph: {
      title: project.name,
      description,
      url: canonicalPath,
      images: [{ url: project.coverImageUrl, alt: altSubject }],
    },
  };
}

export default async function SaunaPage({
  params,
  searchParams,
}: {
  params: Promise<PageParams>;
  searchParams: Promise<PageSearchParams>;
}) {
  const [{ locale, slug }, rawSearchParams, t, tGallery] = await Promise.all([
    params,
    searchParams,
    getTranslations("SaunaPage"),
    getTranslations("ProjectGallery"),
  ]);
  const project = await getProjectBySlugOrIdCached(slug, locale as Locale);
  if (!project) notFound();
  // Strażnik rodziny/podkategorii (spec 0061 AC-11): każdy stary lub błędny
  // link na inny produkt trafia na jego właściwy route zamiast renderować się
  // tutaj po cichu, na stronie zbudowanej wyłącznie pod sauny.
  if (!isSaunaProduct(project)) {
    redirect(resolveProductHref(project.family, project.id, locale, project.slug, project.spaSubcategory));
  }
  // Wejście po id, gdy produkt już ma slug, przekierowuje trwale (308) na
  // kanoniczny adres ze slugiem, z zachowaniem całego ciągu zapytania (spec
  // 0058 AC-4); produkt bez sluga jeszcze renderuje się normalnie pod
  // adresem z id, bez przekierowania (AC-5).
  if (project.slug && project.slug !== slug) {
    permanentRedirect(`/${locale}/sauna/${project.slug}${preserveQuery(rawSearchParams)}`);
  }

  const [producer, producerPhotoUrl, optionGroups] = await Promise.all([
    getProducerByIdCached(project.producerId, locale as Locale),
    getProducerPhotoUrlCached(project.producerId),
    getProductOptionGroupsCached(project.id, locale as Locale),
  ]);

  const altSubject = await getProductAltSubject(project);
  const galleryExtraImages = project.galleryImageUrls?.filter((url) => url.length > 0) ?? [];
  const lightboxImages = [
    { src: project.coverImageUrl, alt: altSubject },
    ...galleryExtraImages.map((url, index) => ({
      src: url,
      alt: tGallery("thumbnailAlt", { subject: altSubject, index: index + 2 }),
    })),
  ];

  const wariantParam = firstParam(rawSearchParams.wariant);
  // Dopasowanie po variant.id, nie completionStandard (ten sam powód co
  // komentarz w ProjectVariantPicker.tsx): sauna jest katalogowa, może mieć
  // wiele wariantów dzielących completionStandard = 'katalogowy' naraz.
  const selectedVariant =
    project.variants.find((variant) => variant.id === wariantParam) ?? getDefaultProjectVariant(project);

  // Spec 0059/0061 AC-4: piec, kolor impregnacji i panele podczerwieni żyją
  // jako opcje, nigdy w technicalSpecs — ten sam mechanizm cenowy co dziś dla
  // kontenerów Dampol, bez żadnej zmiany w logice.
  const resolvedOptions = resolveSelectedProductOptions(optionGroups, firstParam(rawSearchParams.opcje));
  const selectedOptionIds = flattenSelectedProductOptionIds(resolvedOptions);

  function hrefForVariant(variantId: string): string {
    const query = new URLSearchParams();
    query.set("wariant", variantId);
    return `/${locale}/sauna/${slug}?${query.toString()}`;
  }

  function hrefForOption(groupId: string, optionId: string): string {
    const query = new URLSearchParams();
    if (wariantParam) query.set("wariant", wariantParam);
    query.set("opcje", toggleProductOption(optionGroups, resolvedOptions, groupId, optionId));
    return `/${locale}/sauna/${slug}?${query.toString()}`;
  }

  // completionStandard jest tu tylko technicznym slotem wariantu (ten sam
  // wzorzec co /outdoor-tv/[slug]) — prawdziwa nazwa wariantu żyje w variantLabel.
  const standardLabel: Record<CompletionStandard, string> = {
    "surowy-zamkniety": t("variantFallbackLabel"),
    deweloperski: t("variantFallbackLabel"),
    "pod-klucz": t("variantFallbackLabel"),
    katalogowy: t("variantFallbackLabel"),
  };

  // Spec 0090 AC-8: zapytanie idzie do ModularProjects, ta strona jedzie jako inspiracja.
  const zapytanieHref = projectRequestHref(locale, `/${locale}/sauna/${project.slug ?? project.id}`);


  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: project.name,
    description: project.description || undefined,
    image: [project.coverImageUrl],
    brand: { "@type": "Organization", name: project.producerName },
    // Spec 0090 AC-7: bez Offer i ceny.
  };

  const hasOptionsSection = optionGroups.length > 0;
  const hasFeaturesSection = (project.features?.length ?? 0) > 0;
  const hasSpecsSection = Boolean(project.saunaTechnicalSpecs);
  const hasDzialkaSection =
    Boolean(project.externalDimensions) || Boolean(project.foundationOptions) || (project.clientRequirements?.length ?? 0) > 0;
  const hasPartnerSection = Boolean(producer && (producer.description || producerPhotoUrl));
  const hasDokumentySection =
    Boolean(project.documents.find((doc) => doc.purpose === "product_specification")) || (project.faq?.length ?? 0) > 0;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Suspense fallback={null}>
        <PageviewAttribution pageType="sauna" producerId={project.producerId} productId={project.id} family={project.family} />
      </Suspense>
      <GalleryLightboxProvider images={lightboxImages}>
        {/* Ten sam układ hero co /project/[slug]: od lg galeria do krawędzi
            ekranu po lewej, panel zakupowy przyklejony po prawej przez całą
            długość strony (cena i "Wyślij zapytanie" zawsze w zasięgu). Sauny
            nie mają rzutów, więc galeria bez zakładek. */}
        <div className="-mt-brand-5 pb-24 lg:mt-0 lg:grid lg:grid-cols-[minmax(0,1fr)_30rem] lg:pb-0 2xl:grid-cols-[minmax(0,1fr)_34rem]">
        <RouteWidthMarker name="project-wide" />
          <div className="lg:col-start-1 lg:row-start-1">
            <ProjectGalleryTabs
              projectName={project.name}
              altSubject={altSubject}
              coverImageUrl={project.coverImageUrl}
              galleryImageUrls={project.galleryImageUrls}
              floorPlans={[]}
              activeTab="wizualizacje"
              hrefFor={() => ""}
              showFloorPlanTab={false}
            />
          </div>

          {/* Panel rozciąga się na całą wysokość siatki (linia po lewej biegnie
              do końca strony), a sama treść zostaje przyklejona u góry, bo u
              sauny jest jej mało i wysoki panel świeciłby pustką. */}
          <aside className="mt-brand-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:border-l lg:border-brand-v5-line">
            <div className="flex flex-col gap-brand-3 lg:sticky lg:top-20 lg:p-brand-5">
                <Link
                  href={`/${locale}/sauna`}
                  className="focus-ring inline-flex w-fit items-center gap-1 rounded-data text-data font-semibold text-brand-v5-muted hover:text-brand-v5-ink"
                >
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  {t("backToSaunas")}
                </Link>
                <div className="flex items-start justify-between gap-brand-2">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <Heading level="h1" surface="v5">
                      {project.name}
                    </Heading>
                    <Text tone="muted" surface="v5">
                      {project.producerName}
                    </Text>
                  </div>
                </div>

                <ProjectVariantPicker
                  variants={project.variants}
                  selectedVariantId={selectedVariant?.id ?? ""}
                  hrefFor={hrefForVariant}
                  standardLabel={standardLabel}
                  ariaLabel={t("variantPickerAriaLabel")}
                  display="select"
                />

                <Card padding="lg" surface="v5" className="flex flex-col gap-brand-3 border-brand-v5-amber-strong/30">
                  <Button as="a" href={zapytanieHref} data-request-cta="product" size="lg" surface="v5" className="w-full">
                    {t("askInModularProjects")}
                  </Button>
                </Card>
              </div>
          </aside>

          <div className="mt-brand-6 flex flex-col gap-brand-6 lg:[&_h2]:text-h2 lg:col-start-1 lg:row-start-2 lg:mt-0 lg:px-10 lg:py-brand-6">
          {/* Spec 0061 AC-4: opcje dodatkowe konfiguratora (piec, kolor
              impregnacji, panele podczerwieni) zaraz po hero, przed sekcją
              wideo i specyfikacją — klient widzi dopłaty i decyduje o
              konfiguracji zanim przewinie do pozostałej treści, ten sam
              powód co /project/[slug] (spec 0059 follow-up). */}
          {hasOptionsSection && (
            <div id="opcje" className="scroll-mt-20">
              <ProjectOptionsConfigurator
                groups={optionGroups}
                selectedOptionIds={selectedOptionIds}
                hrefFor={hrefForOption}
                heading={t("optionsHeading")}
                ariaLabel={t("optionsAriaLabel")}
                showMoreLabel={t.raw("optionsShowMore") as string}
                showLessLabel={t.raw("optionsShowLess") as string}
              />
            </div>
          )}

          <ProjectVideoSection productName={project.name} videoUrl={project.videoUrl} usageNote={project.usageNote} />

          <div className="lg:sticky lg:top-20 lg:z-30 lg:-mx-10 lg:bg-background lg:px-10">
          <ProjectSectionNav
            items={[
              { id: "opcje", label: t("sectionNav.opcje"), disabled: !hasOptionsSection },
              { id: "cechy", label: t("sectionNav.cechy"), disabled: !hasFeaturesSection },
              { id: "specyfikacja", label: t("sectionNav.specyfikacja"), disabled: !hasSpecsSection },
              { id: "dzialka", label: t("sectionNav.dzialka"), disabled: !hasDzialkaSection },
              { id: "partner", label: t("sectionNav.partner"), disabled: !hasPartnerSection },
              { id: "dokumenty", label: t("sectionNav.dokumenty"), disabled: !hasDokumentySection },
            ]}
            ariaLabel={t("sectionNavAriaLabel")}
            scrollLeftLabel={t("sectionNavScrollLeft")}
            scrollRightLabel={t("sectionNavScrollRight")}
          />
          </div>

          {hasFeaturesSection && (
            <div id="cechy" className="scroll-mt-20">
              <ProjectFeatureTiles features={project.features} />
            </div>
          )}

          {hasSpecsSection && (
            <div id="specyfikacja" className="scroll-mt-20">
              <SaunaTechnicalSpecs specs={project.saunaTechnicalSpecs} />
            </div>
          )}

          {hasDzialkaSection && (
            <div id="dzialka" className="scroll-mt-20">
              <ProjectLogistics project={project} />
            </div>
          )}

          {hasPartnerSection && (
            <div id="partner" className="scroll-mt-20">
              <OutdoorTvPartnerSection
                producerName={project.producerName}
                description={producer?.description}
                photoUrl={producerPhotoUrl}
              />
            </div>
          )}

          {hasDokumentySection && (
            <div id="dokumenty" className="scroll-mt-20">
              <ProjectDocumentsAndFaq faq={project.faq} documents={project.documents} />
            </div>
          )}
          </div>
        </div>
      </GalleryLightboxProvider>
      {/* Sticky CTA na mobile (jak /project/[slug]): nazwa i "Zapytaj w
          ModularProjects" pod ręką (spec 0090: bez ceny i ulubionych); desktop ma je w przyklejonym panelu. */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-brand-2 border-t-2 border-brand-v5-ink bg-brand-v5-surface px-brand-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-brand-3 lg:hidden">
        <DataText surface="v5" className="min-w-0 truncate text-body-l font-semibold max-[420px]:hidden">
          {project.name}
        </DataText>
        <div className="flex shrink-0 items-center gap-brand-2 max-[420px]:w-full">
          <Button as="a" href={zapytanieHref} data-request-cta="product" size="md" surface="v5" className="shrink-0 max-[420px]:w-full">
            {t("askInModularProjects")}
          </Button>
        </div>
      </div>
    </>
  );
}
