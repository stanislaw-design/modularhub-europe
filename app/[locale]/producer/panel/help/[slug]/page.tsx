import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HelpTutorialPage } from "@/components/support/HelpTutorialPage";
import { getTutorial } from "@/lib/help/tutorials";
import { trackEvent } from "@/lib/observability";
import { requirePanelProducerSession } from "@/lib/panel-session";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

const TUTORIAL_SOURCES = ["help", "board", "dashboard", "email"] as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  const found = await getTutorial(slug, locale);
  return { title: found?.tutorial.title ?? "Poradnik", robots: { index: false, follow: false } };
}

// Podstrona poradnika (spec 0091 AC-6, AC-7): wymaga sesji producenta jak Pomoc, ma noindex,
// nieznany slug daje 404. Zdarzenie `help_tutorial_opened` niesie tylko slug i źródło wejścia
// z parametru `src`, nigdy treść wpisaną w wyszukiwarce (AC-20).
export default async function ProducerHelpTutorialPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ src?: string }>;
}) {
  const [{ locale, slug }, { src }] = await Promise.all([params, searchParams]);
  const selfPath = `/${locale}/producer/panel/help/${slug}`;
  const session = await requirePanelProducerSession(locale, selfPath);

  const found = await getTutorial(slug, locale);
  if (!found || found.tutorial.role !== "producer") notFound();

  const source = TUTORIAL_SOURCES.find((value) => value === src) ?? "direct";
  trackEvent("help_tutorial_opened", { slug: found.tutorial.slug, source }, session.user.id);

  return <HelpTutorialPage tutorial={found.tutorial} locale={locale} isFallbackLocale={found.isFallbackLocale} selfPath={selfPath} />;
}
