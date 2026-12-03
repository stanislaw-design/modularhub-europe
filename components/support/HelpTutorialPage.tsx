import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Card, Heading, Stack, Text } from "@/components/ui";
import { type Tutorial, tutorialStepAnchor } from "@/lib/help/tutorials";
import { HelpRichText } from "./HelpRichText";
import { TutorialScreenshot } from "./TutorialScreenshot";

interface HelpTutorialPageProps {
  tutorial: Tutorial;
  locale: string;
  isFallbackLocale: boolean;
  // Bieżąca ścieżka, trafia do zgłoszenia jako `from` (spec 0087 AC-18).
  selfPath: string;
}

// Podstrona poradnika (spec 0091 AC-7): wstęp, spis kroków z kotwicami, kroki ze zrzutami,
// „Co dalej” i link do zgłoszenia. Treść jest po polsku, napisy interfejsu w języku panelu.
export async function HelpTutorialPage({ tutorial, locale, isFallbackLocale, selfPath }: HelpTutorialPageProps) {
  const t = await getTranslations("HelpTutorials");
  const helpHref = `/${locale}/producer/panel/help`;

  return (
    <Stack gap={5}>
      <Link
        href={helpHref}
        className="focus-ring inline-flex w-fit items-center gap-brand-1 rounded-data text-body text-brand-technical-graphite hover:text-brand-foundation-navy"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("backToHelp")}
      </Link>

      <Stack gap={2}>
        <div lang="pl" className="flex flex-col gap-brand-2">
          <Heading level="h1">{tutorial.title}</Heading>
          <Text tone="muted">
            {t("stepsCount", { count: tutorial.steps.length })} · {t("minutes", { minutes: tutorial.minutes })}
          </Text>
        </div>
        {isFallbackLocale && (
          <p role="note" className="w-fit rounded-data border border-status-conditional/40 bg-status-conditional/5 px-brand-2 py-brand-1 text-body">
            {t("fallbackNote")}
          </p>
        )}
        <div lang="pl">
          <Text measure>{tutorial.intro}</Text>
        </div>
      </Stack>

      <nav aria-labelledby="help-tutorial-steps-heading" lang="pl">
        <div id="help-tutorial-steps-heading">
          <Heading level="h2">{t("stepsListHeading")}</Heading>
        </div>
        <ol className="mt-brand-2 flex list-decimal flex-col gap-brand-1 pl-5 text-body">
          {tutorial.steps.map((step, index) => (
            <li key={step.id}>
              <a href={`#${tutorialStepAnchor(index)}`} className="focus-ring rounded-data underline underline-offset-4">
                {step.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div lang="pl" className="flex flex-col gap-brand-6">
        {tutorial.steps.map((step, index) => (
          <section key={step.id} id={tutorialStepAnchor(index)} className="flex scroll-mt-brand-6 flex-col gap-brand-3">
            <Heading level="h2">
              <span className="mr-brand-2 text-brand-technical-graphite">{t("stepLabel", { n: index + 1 })}.</span>
              {step.title}
            </Heading>
            <ol className="flex flex-col gap-brand-2">
              {step.actions.map((action, actionIndex) => (
                <li key={`${step.id}-${actionIndex}`} className="flex items-start gap-brand-2 text-body">
                  {action.marker ? (
                    <span
                      aria-hidden="true"
                      className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-passage-blue text-label font-bold text-brand-action-foreground"
                    >
                      {action.marker}
                    </span>
                  ) : (
                    <span aria-hidden="true" className="ml-2 mt-2.5 size-2 shrink-0 rounded-full bg-brand-steel" />
                  )}
                  <span>
                    {action.marker ? <span className="sr-only">{`${action.marker}. `}</span> : null}
                    <HelpRichText text={action.text} />
                  </span>
                </li>
              ))}
            </ol>
            {step.note && (
              <Text tone="muted">
                <HelpRichText text={step.note} />
              </Text>
            )}
            <TutorialScreenshot
              src={step.image.src}
              alt={step.image.alt}
              width={step.image.width}
              height={step.image.height}
              title={step.title}
              priority={index === 0}
            />
          </section>
        ))}
      </div>

      <div lang="pl">
        <Card padding="lg" as="section">
          <Stack gap={3}>
            <Heading level="h2">{t("nextHeading")}</Heading>
            <ul className="flex list-disc flex-col gap-brand-1 pl-5 text-body">
              {tutorial.next.map((item) => (
                <li key={item}>
                  <HelpRichText text={item} />
                </li>
              ))}
            </ul>
          </Stack>
        </Card>
      </div>

      <Link
        href={`${helpHref}?from=${encodeURIComponent(selfPath)}#report`}
        className="focus-ring w-fit rounded-data text-body underline underline-offset-4"
      >
        {t("reportLink")}
      </Link>
    </Stack>
  );
}
