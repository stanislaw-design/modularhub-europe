import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Heading, ScrollReveal, Text } from "@/components/ui";
import type { Project } from "@/lib/data/types";
import { pickInspirationTeaser } from "@/lib/inspiration-teaser";
import { resolveProductHref } from "@/lib/product-family-groups";
import { PopularHomeCard } from "./PopularHomeCard";

interface InspirationTeaserProps {
  locale: string;
  projects: Project[];
}

// Spec 0090 AC-2: zapowiedź ściany inspiracji. Do czterech zdjęć z różnych rodzin,
// ta sama karta co na /results (zdjęcie, nazwa, rodzina, metraż), bez ceny i bez
// producenta. Pusta lista nie zostawia samego nagłówka (spec 0073 AC-9).
export async function InspirationTeaser({ locale, projects }: InspirationTeaserProps) {
  const shown = pickInspirationTeaser(projects);
  if (shown.length === 0) return null;
  const t = await getTranslations("InspirationTeaser");
  const [lead, ...rest] = shown;

  const renderCard = (project: Project, variant: "lead" | "compact") => (
    <PopularHomeCard
      key={project.id}
      project={project}
      variant={variant}
      inspiration
      countryName=""
      locale={locale}
      href={resolveProductHref(project.family, project.id, locale, project.slug, project.spaSubcategory)}
    />
  );

  return (
    <section className="full-bleed border-y border-brand-v5-line bg-brand-v5-line/10 py-brand-6">
      <div className="mx-auto flex max-w-[2000px] flex-col gap-brand-4 px-[3%]">
        <div className="flex flex-col gap-brand-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex max-w-2xl flex-col gap-1">
            <Heading level="h2" surface="v5">
              {t("heading")}
            </Heading>
            <Text tone="muted" surface="v5">
              {t("subheading")}
            </Text>
          </div>
          <Link
            href={`/${locale}/results`}
            className="focus-ring group inline-flex w-fit shrink-0 items-center gap-1 text-data font-semibold text-brand-v5-ink"
          >
            {t("viewAll")}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        </div>
        <ScrollReveal>
          <div className="grid grid-cols-1 gap-brand-3 lg:grid-cols-12">
            <div className={`flex ${rest.length === 0 ? "lg:col-span-12" : "lg:col-span-7"}`}>
              {renderCard(lead, "lead")}
            </div>
            {rest.length > 0 ? (
              <div className="flex flex-col gap-brand-3 lg:col-span-5 lg:[&>a]:flex-1">
                {rest.map((project) => renderCard(project, "compact"))}
              </div>
            ) : null}
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
