import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { auth } from "@/auth";
import { SessionHint } from "@/components/SessionHint";
import { SkipLink } from "@/components/SkipLink";
import { ClientPanelSidebar } from "@/components/klient/ClientPanelSidebar";
import { Container, Stack, ThemeProvider } from "@/components/ui";
import { getUnseenPublishedQuotesCount } from "@/lib/client-panel-summary";
import { getClientB2bDetails, getClientIdForUser, getUnreadOfferInquiryIds } from "@/lib/db/queries";
import { isTheme, THEME_COOKIE_NAME } from "@/lib/theme";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// Layout panelu klienta /panel/* — boczna kolumna nawigacji zamiast dawnego
// górnego nagłówka (SiteHeader) + paska zakładek (PanelTabs), analogicznie do
// panelu producenta.
export default async function PanelLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  // Liczniki przy ModularProjects (spec 0088 AC-24: nowe opublikowane wyceny) i Zapytaniach
  // (nieprzeczytane oferty, spec 0033 AC-11) oraz dane przycisku konta z kropką weryfikacji
  // firmy (AC-27). Odczyt bez własnego przekierowania, bramka sesji żyje w każdej podstronie.
  const session = await auth();
  const isClient = session?.user.role === "client";
  const clientId = isClient && session ? await getClientIdForUser(session.user.id) : null;
  const [unreadOffers, unseenQuotes, b2b] = await Promise.all([
    clientId ? getUnreadOfferInquiryIds(clientId) : Promise.resolve(new Set<string>()),
    clientId ? getUnseenPublishedQuotesCount(clientId) : Promise.resolve(0),
    isClient && session ? getClientB2bDetails(session.user.id) : Promise.resolve(null),
  ]);
  const counts = { quotes: unseenQuotes, inquiries: unreadOffers.size };
  const account =
    session && isClient
      ? {
          companyName: b2b?.companyName ?? null,
          personName: session.user.name ?? null,
          email: session.user.email ?? "",
          b2bStatus: b2b?.status ?? "not_submitted",
        }
      : undefined;

  const cookieStore = await cookies();
  const themeCookie = cookieStore.get(THEME_COOKIE_NAME)?.value;
  const initialTheme = isTheme(themeCookie) ? themeCookie : null;

  return (
    <ThemeProvider initialTheme={initialTheme} scopeClassName="theme-klient">
      <SkipLink />
      <SessionHint />
      <div className="flex min-h-screen flex-col md:flex-row">
        <ClientPanelSidebar locale={locale} counts={counts} account={account} />
        <main id="main-content" className="min-w-0 flex-1">
          <Container className="py-brand-6">
            <Stack gap={4}>{children}</Stack>
          </Container>
        </main>
      </div>
    </ThemeProvider>
  );
}
