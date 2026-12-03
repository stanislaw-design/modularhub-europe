"use client";

import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import { useTranslations } from "next-intl";
import { Button, Heading, Stack, Text } from "@/components/ui";

// Spec 0095 AC-13: potwierdzenie odrzucenia szkicu, wspólne dla kreatora i listy wycen. Ten sam
// wzorzec Headless UI co DeleteProductDialog.
export function DiscardDraftDialog({
  open,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  busy: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const t = useTranslations("QuoteWizard");
  return (
    <Dialog open={open} onClose={busy ? () => {} : onCancel} transition className="relative z-30">
      <DialogBackdrop
        transition
        className="fixed inset-0 bg-brand-foundation-navy/40 transition duration-150 ease-out data-[closed]:opacity-0"
      />
      <div className="fixed inset-0 flex w-screen items-center justify-center p-brand-2">
        <DialogPanel
          transition
          className="w-full max-w-md rounded-card border border-brand-steel bg-brand-warm-white p-brand-4 shadow-lg transition duration-150 ease-out data-[closed]:scale-95 data-[closed]:opacity-0"
        >
          <DialogTitle as="div">
            <Heading level="h3">{t("discardHeading")}</Heading>
          </DialogTitle>
          <Stack gap={4} className="mt-brand-3">
            <Text tone="muted">{t("discardBody")}</Text>
            {error && (
              <p role="alert" className="font-sans text-body text-status-blocked">
                {error}
              </p>
            )}
            <Stack direction="row" gap={2} className="justify-end">
              <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
                {t("discardCancel")}
              </Button>
              <Button type="button" variant="primary" onClick={onConfirm} disabled={busy}>
                {busy ? t("discarding") : t("discard")}
              </Button>
            </Stack>
          </Stack>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
