import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { InternalSectionTabs } from "@/components/internal/InternalSectionTabs";
import { InternalSidebar } from "@/components/internal/InternalSidebar";
import { SessionHint } from "@/components/SessionHint";
import { SkipLink } from "@/components/SkipLink";
import { Container, Stack, ThemeProvider } from "@/components/ui";
import { auth } from "@/auth";
import { countNewSupportTickets } from "@/lib/db/support-ticket-queries";
import { captureError } from "@/lib/observability";
import { isTheme, THEME_COOKIE_NAME } from "@/lib/theme";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// Wspólna powłoka dla /internal/* (spec 0055 Build plan zadanie 1): boczna
// nawigacja spinająca dziś rozłączone ekrany panelu, wzorem
// app/[locale]/producer/panel/layout.tsx. Bramka sesji (brak sesji/zła rola)
// żyje w każdej podstronie osobno (patrz internal/products/AGENTS.md), ten
// layout tylko dokłada nawigację i motyw, dokładnie jak u producenta.
export default async function InternalLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  // Licznik nowych zgłoszeń przy „Zgłoszenia” (spec 0087 AC-22). Tylko dla admina; błąd odczytu
  // chowa sam licznik, nigdy nie psuje panelu.
  const session = await auth();
  let badges: Record<string, number> | undefined;
  if (session?.user.role === "admin") {
    try {
      badges = { support: await countNewSupportTickets() };
    } catch (error) {
      captureError(error, { path: "internal-layout:support-count", area: "internal", section: "support-badge" });
    }
  }

  // Trzeci, niezależny zakres trybu ciemnego (spec 0055 AC-3), obok
  // theme-klient (0043) i theme-producer (0046): ten sam mechanizm (cookie,
  // ThemeProvider, klasa CSS), sparametryzowany przez scopeClassName zamiast
  // osobnego providera.
  const cookieStore = await cookies();
  const themeCookie = cookieStore.get(THEME_COOKIE_NAME)?.value;
  const initialTheme = isTheme(themeCookie) ? themeCookie : null;

  return (
    <ThemeProvider initialTheme={initialTheme} scopeClassName="theme-internal">
      <SkipLink />
      <SessionHint />
      <div className="flex min-h-screen flex-col md:flex-row">
        <InternalSidebar
          locale={locale}
          badges={badges}
          account={session ? { personName: session.user.name ?? null, email: session.user.email ?? "" } : undefined}
        />
        <main id="main-content" className="min-w-0 flex-1">
          <Container className="py-brand-6">
            <Stack gap={4}>
              <InternalSectionTabs locale={locale} />
              {children}
            </Stack>
          </Container>
        </main>
      </div>
    </ThemeProvider>
  );
}
