import { getTranslations } from "next-intl/server";
import { ClientB2bDetailsForm } from "@/components/klient/ClientB2bDetailsForm";
import { ProfileForm } from "@/components/klient/ProfileForm";
import { Heading, Stack } from "@/components/ui";
import { getClientB2bDetails } from "@/lib/db/queries";
import { requirePanelClientSession } from "@/lib/panel-session";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// Spec 0088 AC-26: „Ustawienia konta” inwestora zastępują osobne strony Profil i Zweryfikuj
// konto. Sekcja „Ty” to dawny ProfileForm, sekcja „Firma” (kotwica #firma) to dane B2B ze
// statusem weryfikacji (spec 0070 AC-6). Stare adresy przekierowują tutaj.
export default async function ClientSettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const selfHref = `/${locale}/panel/settings`;
  const [session, t] = await Promise.all([
    requirePanelClientSession(locale, selfHref),
    getTranslations("ClientSettingsPage"),
  ]);

  const b2b = await getClientB2bDetails(session.user.id);

  return (
    <Stack gap={5}>
      <Heading level="h1" surface="v5">
        {t("heading")}
      </Heading>
      <section className="flex flex-col gap-brand-3">
        <Heading level="h2" surface="v5">
          {t("sectionYou")}
        </Heading>
        <ProfileForm
          email={session.user.email ?? ""}
          initialName={session.user.name ?? ""}
          initialPhone={session.user.phone}
        />
      </section>
      <section id="firma" className="flex scroll-mt-brand-4 flex-col gap-brand-3">
        <Heading level="h2" surface="v5">
          {t("sectionCompany")}
        </Heading>
        <ClientB2bDetailsForm
          initialNip={b2b?.nip ?? ""}
          initialCompanyName={b2b?.companyName ?? ""}
          status={b2b?.status ?? "not_submitted"}
        />
      </section>
    </Stack>
  );
}
