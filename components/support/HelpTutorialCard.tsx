import { ChevronRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Heading, Text } from "@/components/ui";
import type { Tutorial } from "@/lib/help/tutorials";

// Karta poradnika na stronie Pomoc (spec 0091 AC-1): tytuł, jedno zdanie, liczba kroków i czas.
// Cała karta jest linkiem do podstrony poradnika.
export async function HelpTutorialCard({ tutorial, locale }: { tutorial: Tutorial; locale: string }) {
  const t = await getTranslations("HelpTutorials");
  return (
    <Link
      href={`/${locale}/producer/panel/help/${tutorial.slug}?src=help`}
      data-help-card={tutorial.slug}
      className="focus-ring group flex items-start justify-between gap-brand-3 rounded-card border border-brand-steel bg-brand-warm-white p-brand-3 transition-colors hover:border-brand-technical-graphite"
    >
      <div className="flex flex-col gap-brand-1" lang="pl">
        <Heading level="h3">{tutorial.title}</Heading>
        <Text tone="muted">{tutorial.summary}</Text>
        <Text variant="label" tone="muted">
          {t("stepsCount", { count: tutorial.steps.length })} · {t("minutes", { minutes: tutorial.minutes })}
        </Text>
      </div>
      <ChevronRight
        className="mt-1 size-5 shrink-0 text-brand-technical-graphite transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
        aria-hidden="true"
      />
    </Link>
  );
}
