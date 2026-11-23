import { Phone } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Accordion, Card, Heading, Stack, Text } from "@/components/ui";
import { SUPPORT_PHONE } from "@/lib/notifications/templates/contact";
import type { SupportActorKind } from "@/lib/support-ticket-specs";
import { SupportTicketForm } from "./SupportTicketForm";

const FAQ_COUNT = 8;
const TROUBLESHOOT_STEPS = ["refresh", "relogin", "otherBrowser", "fileFormat"] as const;

interface HelpPageContentProps {
  role: "producer" | "client";
  locale: string;
  from?: string;
  errorId?: string;
  surface?: "v3" | "v5";
  // Bloki specyficzne dla roli między FAQ a „Coś nie działa?” (np. „Jak to działa” inwestora).
  extra?: ReactNode;
}

// Strona Pomoc w panelu (spec 0087 AC-15): FAQ roli, „Coś nie działa?” z telefonem, formularz
// „Zgłoś problem”. Treść w `messages/*` (namespace ProducerHelpFaq / ClientHelpFaq, HelpPage).
export async function HelpPageContent({ role, locale, from, errorId, surface = "v3", extra }: HelpPageContentProps) {
  const t = await getTranslations("HelpPage");
  const faqT = await getTranslations(role === "producer" ? "ProducerHelpFaq" : "ClientHelpFaq");
  const faqItems = Array.from({ length: FAQ_COUNT }, (_, index) => ({
    id: `faq-${index + 1}`,
    question: faqT(`q${index + 1}`),
    answer: faqT(`a${index + 1}`),
  }));
  const actorKind: SupportActorKind = role;

  return (
    <Stack gap={5}>
      <Stack gap={2}>
        <Heading level="h1" surface={surface}>{t("heading")}</Heading>
        <Text tone="muted" surface={surface}>{t(role === "producer" ? "introProducer" : "introClient")}</Text>
      </Stack>

      <section className="flex flex-col gap-brand-3">
        <Heading level="h2" surface={surface}>
          {t("faqHeading")}
        </Heading>
        <Accordion items={faqItems} variant={surface === "v5" ? "ruled" : "card"} surface={surface} />
      </section>

      {extra}

      <section className="flex flex-col gap-brand-3">
        <Heading level="h2" surface={surface}>
          {t("troubleshootHeading")}
        </Heading>
        <Card padding="lg" surface={surface}>
          <Stack gap={3}>
            <ol className="flex list-decimal flex-col gap-brand-1 pl-5 text-body">
              {TROUBLESHOOT_STEPS.map((step) => (
                <li key={step}>{t(`troubleshoot.${step}`)}</li>
              ))}
            </ol>
            <Text surface={surface}>{t("troubleshoot.stillBroken")}</Text>
            <a
              href={`tel:${SUPPORT_PHONE.replace(/\s/g, "")}`}
              className="focus-ring flex w-fit items-center gap-2 rounded-data text-body font-semibold underline underline-offset-4"
            >
              <Phone className="size-4" aria-hidden="true" />
              {SUPPORT_PHONE}
              <span className="font-normal no-underline">{t("phoneUrgent")}</span>
            </a>
            <Text tone="muted" surface={surface}>{t("responsePromise")}</Text>
          </Stack>
        </Card>
      </section>

      <section id="report" className="flex scroll-mt-brand-6 flex-col gap-brand-3">
        <Heading level="h2" surface={surface}>
          {t("reportHeading")}
        </Heading>
        <Card padding="lg" surface={surface}>
          <SupportTicketForm actorKind={actorKind} locale={locale} phone={SUPPORT_PHONE} from={from} errorId={errorId} surface={surface} />
        </Card>
      </section>
    </Stack>
  );
}
