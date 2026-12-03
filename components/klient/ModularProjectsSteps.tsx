import { FileText, Handshake, PencilLine, Scale } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Heading, ScrollReveal, Text } from "@/components/ui";

// Spec 0090 AC-2: cztery kroki procesu ModularProjects (spec 0070). Jedna szyna
// z czterema węzłami, każdy mówi, kto działa. Kotwica jak-to-dziala zostaje, bo
// prowadzą tu stare linki.
export async function ModularProjectsSteps() {
  const t = await getTranslations("ModularProjectsSteps");
  const steps = [
    { icon: PencilLine, actor: t("actorYou") },
    { icon: Scale, actor: t("actorProducers") },
    { icon: FileText, actor: t("actorUs") },
    { icon: Handshake, actor: t("actorUs") },
  ].map((step, index) => ({
    ...step,
    number: `0${index + 1}`,
    title: t(`step${index + 1}Title`),
    description: t(`step${index + 1}Description`),
  }));

  return (
    <section id="jak-to-dziala" className="full-bleed scroll-mt-brand-6 py-brand-7">
      <div className="mx-auto flex max-w-[2000px] flex-col gap-brand-5 px-[3%]">
        <div className="flex max-w-3xl flex-col gap-brand-2">
          <Heading level="h2" surface="v5" className="text-[clamp(2rem,3.4vw,3.5rem)] leading-[1.05]">
            {t("heading")}
          </Heading>
          <Text tone="muted" surface="v5" className="text-body-l">
            {t("subheading")}
          </Text>
        </div>
        <ol className="relative grid grid-cols-1 gap-brand-4 before:absolute before:top-7 before:bottom-7 before:left-7 before:w-px before:bg-brand-v5-line lg:grid-cols-4 lg:gap-brand-3 lg:before:inset-x-0 lg:before:top-7 lg:before:bottom-auto lg:before:h-px lg:before:w-auto">
          {steps.map((step, index) => {
            const Icon = step.icon;
            return (
              <ScrollReveal
                key={step.number}
                as="li"
                className="relative flex gap-brand-3 lg:flex-col lg:gap-brand-4"
                style={{ transitionDelay: `${Math.min(index * 90, 270)}ms` }}
              >
                <span className="relative z-10 flex size-14 shrink-0 items-center justify-center rounded-full bg-brand-v5-amber text-brand-v5-amber-foreground ring-8 ring-background">
                  <Icon className="size-6" aria-hidden="true" />
                </span>
                <div className="flex flex-col gap-1 lg:pr-brand-2">
                  <span className="font-mono text-data font-semibold text-brand-v5-muted">
                    {step.number} · {step.actor}
                  </span>
                  <Text as="span" surface="v5" className="text-[clamp(1.25rem,1.6vw,1.75rem)] leading-tight font-semibold">
                    {step.title}
                  </Text>
                  <Text tone="muted" surface="v5">
                    {step.description}
                  </Text>
                </div>
              </ScrollReveal>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
