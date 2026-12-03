import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ClientHowItWorks } from "@/components/support/ClientHowItWorks";
import { HelpPageContent } from "@/components/support/HelpPageContent";
import { requirePanelClientSession } from "@/lib/panel-session";
import { safeInternalPath } from "@/lib/safe-internal-path";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("HelpPage");
  return { title: t("heading"), robots: { index: false, follow: false } };
}

// Pomoc w panelu inwestora (spec 0087 AC-15): FAQ inwestora, „Jak to działa”, „Coś nie działa?”
// i formularz zgłoszenia.
export default async function ClientHelpPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ from?: string; errorId?: string }>;
}) {
  const [{ locale }, { from, errorId }] = await Promise.all([params, searchParams]);
  await requirePanelClientSession(locale, `/${locale}/panel/help`);

  return (
    <HelpPageContent
      role="client"
      locale={locale}
      surface="v5"
      from={safeInternalPath(from, { stripQuery: true })}
      errorId={typeof errorId === "string" ? errorId.slice(0, 100) : undefined}
      extra={<ClientHowItWorks />}
    />
  );
}
