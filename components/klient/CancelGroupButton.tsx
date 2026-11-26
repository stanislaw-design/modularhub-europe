"use client";

import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Text } from "@/components/ui";
import { cancelGroup } from "@/lib/project-request-group-actions";

interface CancelGroupButtonProps {
  groupId: string;
}

// Spec 0092 AC-25: inwestor anuluje całą inwestycję po potwierdzeniu. Wynik („zamknięto X,
// pominięto Y”) zostaje w oknie, dopóki inwestor go nie zamknie; dopiero wtedy lista się
// odświeża (karta po zamknięciu wszystkich pozycji przechodzi do zamkniętych).
export function CancelGroupButton({ groupId }: CancelGroupButtonProps) {
  const t = useTranslations("CancelGroupDialog");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ closed: number; skipped: number } | null>(null);
  const [isPending, startTransition] = useTransition();

  function close() {
    if (isPending) return;
    setOpen(false);
    if (result) {
      setResult(null);
      router.refresh();
    }
  }

  function handleConfirm() {
    setError(null);
    startTransition(async () => {
      const response = await cancelGroup(groupId);
      if (!response.ok) {
        setError(t("genericError"));
        return;
      }
      setResult({ closed: response.closed ?? 0, skipped: response.skipped ?? 0 });
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        surface="v5"
        size="sm"
        onClick={() => {
          setError(null);
          setResult(null);
          setOpen(true);
        }}
      >
        {t("trigger")}
      </Button>
      <Dialog open={open} onClose={close} transition className="relative z-20">
        <DialogBackdrop transition className="fixed inset-0 bg-black/40 transition duration-150 ease-out data-[closed]:opacity-0" />
        <div className="fixed inset-0 flex items-center justify-center p-brand-3">
          <DialogPanel
            transition
            className="w-full max-w-md rounded-v5-card border border-brand-v5-line bg-brand-v5-surface p-brand-4 shadow-lg transition duration-150 ease-out data-[closed]:scale-95 data-[closed]:opacity-0"
          >
            <DialogTitle as="h2" className="font-sans text-lg font-semibold text-brand-v5-ink">
              {t("title")}
            </DialogTitle>
            {result ? (
              <p className="mt-brand-2 font-sans text-body text-brand-v5-ink" role="status">
                {t("result", { closed: result.closed, skipped: result.skipped })}
              </p>
            ) : (
              <Text surface="v5" tone="muted" className="mt-brand-2">
                {t("description")}
              </Text>
            )}
            {error && (
              <p className="mt-brand-2 font-sans text-body text-status-blocked" role="alert">
                {error}
              </p>
            )}
            <div className="mt-brand-4 flex flex-wrap justify-end gap-brand-2">
              {result ? (
                <Button type="button" surface="v5" onClick={close}>
                  {t("done")}
                </Button>
              ) : (
                <>
                  <Button type="button" variant="secondary" surface="v5" onClick={close} disabled={isPending}>
                    {t("keep")}
                  </Button>
                  <Button type="button" surface="v5" onClick={handleConfirm} disabled={isPending}>
                    {isPending ? t("closing") : t("confirm")}
                  </Button>
                </>
              )}
            </div>
          </DialogPanel>
        </div>
      </Dialog>
    </>
  );
}
