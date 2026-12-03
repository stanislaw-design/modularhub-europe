import type { ReactNode } from "react";
import { FileText, ListChecks } from "lucide-react";
import { useTranslations } from "next-intl";
import { Heading, Stack, Text } from "@/components/ui";

// Spec 0095 AC-22: ekran wyboru na starcie nowej oferty, dwie duże karty.
export function QuoteStartChoice({ onPdf, onForm }: { onPdf: () => void; onForm: () => void }) {
  const t = useTranslations("QuoteWizard");
  return (
    <Stack gap={3}>
      <Heading level="h2">{t("choiceHeading")}</Heading>
      <div className="grid grid-cols-1 gap-brand-3 sm:grid-cols-2">
        <ChoiceCard
          icon={<FileText className="size-8" aria-hidden="true" />}
          title={t("choicePdfTitle")}
          body={t("choicePdfBody")}
          onClick={onPdf}
        />
        <ChoiceCard
          icon={<ListChecks className="size-8" aria-hidden="true" />}
          title={t("choiceFormTitle")}
          body={t("choiceFormBody")}
          onClick={onForm}
        />
      </div>
    </Stack>
  );
}

function ChoiceCard({ icon, title, body, onClick }: { icon: ReactNode; title: string; body: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="focus-ring flex flex-col items-start gap-brand-2 rounded-card border border-brand-steel bg-brand-warm-white p-brand-4 text-left transition-colors hover:border-brand-passage-blue"
    >
      <span className="text-brand-passage-blue">{icon}</span>
      <span className="font-display text-h3 font-semibold text-brand-foundation-navy">{title}</span>
      <Text as="span" tone="muted">
        {body}
      </Text>
    </button>
  );
}
