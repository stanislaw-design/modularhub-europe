import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { HelpPageContent } from "@/components/support/HelpPageContent";
import { requirePanelProducerSession } from "@/lib/panel-session";
import { safeInternalPath } from "@/lib/safe-internal-path";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("HelpPage");
  return { title: t("heading"), robots: { index: false, follow: false } };
}

// Pomoc w panelu producenta (spec 0087 AC-15): FAQ producenta, „Coś nie działa?” i formularz
// zgłoszenia. `from` i `errorId` przychodzą z linków w panelu i z error.tsx (AC-18, AC-23).
export default async function ProducerHelpPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ from?: string; errorId?: string }>;
}) {
  const [{ locale }, { from, errorId }] = await Promise.all([params, searchParams]);
  await requirePanelProducerSession(locale, `/${locale}/producer/panel/help`);

  return (
    <HelpPageContent
      role="producer"
      locale={locale}
      from={safeInternalPath(from, { stripQuery: true })}
      errorId={typeof errorId === "string" ? errorId.slice(0, 100) : undefined}
    />
  );
}
