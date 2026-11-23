import { getTranslations } from "next-intl/server";
import { Card, Heading, Stack, Text } from "@/components/ui";

const STEPS = ["request", "offers", "compare", "connect"] as const;

// „Jak to działa” dla inwestora w czterech krokach (spec 0087 AC-8, AC-15). Używany na stronie
// Pomocy inwestora i na stronie startowej panelu.
export async function ClientHowItWorks() {
  const t = await getTranslations("ClientHowItWorks");
  return (
    <section className="flex flex-col gap-brand-3">
      <Heading level="h2" surface="v5">
        {t("heading")}
      </Heading>
      <ol className="grid gap-brand-3 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step, index) => (
          <li key={step}>
            <Card padding="md" surface="v5" className="h-full">
              <Stack gap={1}>
                <Text surface="v5" tone="muted" variant="label">
                  {t("stepLabel", { number: index + 1 })}
                </Text>
                <Text surface="v5" className="font-semibold">
                  {t(`${step}.title`)}
                </Text>
                <Text surface="v5" tone="muted">
                  {t(`${step}.body`)}
                </Text>
              </Stack>
            </Card>
          </li>
        ))}
      </ol>
    </section>
  );
}
