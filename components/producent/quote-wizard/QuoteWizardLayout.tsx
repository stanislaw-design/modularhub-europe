import type { ComponentProps } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { Heading, Stack, Text } from "@/components/ui";
import { QuoteRequestSummary } from "./QuoteRequestSummary";
import { QuoteWizard, type QuoteWizardProps } from "./QuoteWizard";

// Spec 0095 AC-1, AC-6: wspólny układ obu stron kreatora (tablica i zapytanie o produkt). Nagłówek,
// podsumowanie zapytania po prawej (na węższym ekranie zwinięte nad formularzem) i kreator albo,
// gdy oferty nie da się teraz złożyć, sam powód z linkiem powrotnym.
export function QuoteWizardLayout({
  eyebrow,
  title,
  summary,
  blockedReason,
  wizard,
}: {
  eyebrow: string;
  title: string;
  summary: Omit<ComponentProps<typeof QuoteRequestSummary>, "title" | "fullRequestHref">;
  blockedReason: string | null;
  wizard: QuoteWizardProps;
}) {
  const t = useTranslations("QuoteWizard");
  const { backHref } = wizard;

  return (
    <Stack gap={5}>
      <Link
        href={backHref}
        className="focus-ring inline-flex w-fit items-center gap-brand-1 rounded-data text-body text-brand-technical-graphite hover:text-brand-foundation-navy"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("backToRequest")}
      </Link>
      <Stack gap={1}>
        <Text variant="label" tone="muted">
          {eyebrow}
        </Text>
        <Heading level="h1">{title}</Heading>
      </Stack>

      <div className="flex flex-col gap-brand-4 xl:grid xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
        <aside className="min-w-0 xl:order-2">
          <QuoteRequestSummary {...summary} title={title} fullRequestHref={backHref} />
        </aside>
        <div className="min-w-0 xl:order-1">
          {blockedReason ? (
            <div role="alert" className="flex flex-col gap-brand-2 rounded-card border border-brand-steel p-brand-4">
              <Text className="font-medium">{blockedReason}</Text>
              <Link href={backHref} className="focus-ring w-fit rounded-data font-medium text-brand-passage-blue hover:underline">
                {t("backToRequest")}
              </Link>
            </div>
          ) : (
            <QuoteWizard {...wizard} />
          )}
        </div>
      </div>
    </Stack>
  );
}
