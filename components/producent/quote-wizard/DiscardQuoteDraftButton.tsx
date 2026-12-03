"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui";
import type { QuoteDraftLink } from "@/lib/db/queries";
import { discardQuoteDraft } from "@/lib/quote-draft-actions";
import { DiscardDraftDialog } from "./DiscardDraftDialog";

// Spec 0095 AC-13, AC-16: „Odrzuć” przy szkicu w „Moich wycenach”, z potwierdzeniem.
export function DiscardQuoteDraftButton({
  link,
  variantKey,
  title,
}: {
  link: QuoteDraftLink;
  variantKey: string;
  // Do dostępnej nazwy przycisku, bo na liście stoi ich kilka.
  title: string;
}) {
  const t = useTranslations("QuoteWizard");
  const router = useRouter();
  const [state, setState] = useState({ open: false, busy: false, failed: false });

  async function confirm() {
    setState({ open: true, busy: true, failed: false });
    let ok = false;
    try {
      ok = (await discardQuoteDraft({ ...link, variantKey })).ok;
    } catch {
      ok = false;
    }
    if (!ok) {
      setState({ open: true, busy: false, failed: true });
      return;
    }
    setState({ open: false, busy: false, failed: false });
    router.refresh();
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        aria-label={t("discardNamed", { title })}
        onClick={() => setState({ open: true, busy: false, failed: false })}
      >
        {t("discardShort")}
      </Button>
      <DiscardDraftDialog
        open={state.open}
        busy={state.busy}
        error={state.failed ? t("discardFailed") : null}
        onCancel={() => setState({ open: false, busy: false, failed: false })}
        onConfirm={() => void confirm()}
      />
    </>
  );
}
