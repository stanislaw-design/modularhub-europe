import type { Metadata } from "next";
import { Phone } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { RouteWidthMarker } from "@/components/RouteWidthMarker";
import { SupportTicketForm } from "@/components/support/SupportTicketForm";
import { Accordion, Card, Heading, Stack, Text } from "@/components/ui";
import { SUPPORT_PHONE } from "@/lib/notifications/templates/contact";
import { safeInternalPath } from "@/lib/safe-internal-path";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

type PageParams = { locale: string };

// Spec 0087 AC-16: strona pomocy bez konta, poza indeksem i poza sitemap.
export async function generateMetadata({ params }: { params: Promise<PageParams> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "PublicHelpPage" });
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

const LOGIN_ISSUES = ["noEmail", "expired", "wrongAddress"] as const;

// Publiczna pomoc (spec 0087 AC-16): kroki przy problemach z logowaniem, telefon i formularz gościa
// (e mail wymagany, tylko kategorie „logowanie” i „inne”, bez zrzutów). Zalogowany widzi link do
// Pomocy w swoim panelu. Zablokowany producent nie ma sesji panelu, więc trafia tutaj.
// Układ na pełną szerokość: pytania i telefon po lewej, formularz po prawej (na telefonie jeden pod drugim).
export default async function PublicHelpPage({
  params,
  searchParams,
}: {
  params: Promise<PageParams>;
  searchParams: Promise<{ from?: string; errorId?: string }>;
}) {
  const [{ locale }, { from, errorId }] = await Promise.all([params, searchParams]);
  const [t, session] = await Promise.all([getTranslations({ locale, namespace: "PublicHelpPage" }), auth()]);
  const role = session?.user.role;
  const panelHelp =
    role === "producer" ? `/${locale}/producer/panel/help` : role === "client" ? `/${locale}/panel/help` : null;

  const issues = LOGIN_ISSUES.map((key) => ({ id: key, question: t(`issues.${key}.question`), answer: t(`issues.${key}.answer`) }));

  return (
    // Bez własnego Container: kontener trasy (1440px) już daje szerokość i marginesy strony.
    <div className="py-brand-4">
      <RouteWidthMarker name="help-wide" />
      <Stack gap={5}>
        {/* Widoczny nagłówek strony usunięty (zajmował miejsce, nic nie wnosił); h1 zostaje dla
            czytników ekranu i wyszukiwarek. */}
        <h1 className="sr-only">{t("heading")}</h1>
        {panelHelp && (
          <Text surface="v5">
            <Link href={panelHelp} className="focus-ring rounded-data font-semibold underline underline-offset-4">
              {t("panelHelpLink")}
            </Link>
          </Text>
        )}

        <div className="grid items-start gap-brand-6 lg:grid-cols-2">
          <Stack gap={5}>
            <section className="flex flex-col gap-brand-3">
              <Heading level="h2" surface="v5">
                {t("loginHeading")}
              </Heading>
              <Accordion items={issues} variant="ruled" />
              <Text surface="v5">
                <Link href={`/${locale}/login`} className="focus-ring rounded-data font-semibold underline underline-offset-4">
                  {t("loginLink")}
                </Link>
              </Text>
            </section>

            <section className="flex flex-col gap-brand-2">
              <Heading level="h2" surface="v5">
                {t("phoneHeading")}
              </Heading>
              <a
                href={`tel:${SUPPORT_PHONE.replace(/\s/g, "")}`}
                className="focus-ring flex w-fit items-center gap-2 rounded-data text-body font-semibold text-brand-v5-ink underline underline-offset-4"
              >
                <Phone className="size-4" aria-hidden="true" />
                {SUPPORT_PHONE}
              </a>
              <Text surface="v5" tone="muted">
                {t("responsePromise")}
              </Text>
            </section>
          </Stack>

          <section id="report" className="flex scroll-mt-brand-6 flex-col gap-brand-3 lg:sticky lg:top-brand-6">
            <Heading level="h2" surface="v5">
              {t("reportHeading")}
            </Heading>
            <Card padding="lg" surface="v5">
              <SupportTicketForm
                actorKind="guest"
                locale={locale}
                phone={SUPPORT_PHONE}
                surface="v5"
                from={safeInternalPath(from, { stripQuery: true })}
                errorId={typeof errorId === "string" ? errorId.slice(0, 100) : undefined}
              />
            </Card>
          </section>
        </div>
      </Stack>
    </div>
  );
}
