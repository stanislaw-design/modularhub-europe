import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Heading, ScrollReveal, Text } from "@/components/ui";
import type { Project } from "@/lib/data/types";
import { pickInspirationTeaser } from "@/lib/inspiration-teaser";
import { ResultCard } from "./ResultCard";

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
          <ul className="grid grid-cols-1 gap-brand-3 sm:grid-cols-2 lg:grid-cols-4">
            {shown.map((project) => (
              <li key={project.id}>
                <ResultCard project={project} locale={locale} />
              </li>
            ))}
          </ul>
        </ScrollReveal>
      </div>
    </section>
  );
}
