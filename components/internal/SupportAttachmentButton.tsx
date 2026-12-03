"use client";

import { ImageIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { getSupportAttachmentUrl } from "@/lib/support-ticket-admin-actions";

// Zrzut ekranu zgłoszenia przez krótko ważny podpisany link, pobierany przy kliknięciu (spec 0087 AC-22).
export function SupportAttachmentButton({ attachmentId, fileName }: { attachmentId: string; fileName: string }) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function open() {
    setError(null);
    startTransition(async () => {
      const result = await getSupportAttachmentUrl(attachmentId);
      if (result.ok) window.open(result.url, "_blank", "noopener,noreferrer");
      else setError(result.errorCode === "purged" ? "Plik został już usunięty po okresie retencji." : "Nie udało się otworzyć pliku.");
    });
  }

  return (
    <span className="flex flex-col gap-1">
      <button
        type="button"
        onClick={open}
        disabled={isPending}
        className="focus-ring flex w-fit items-center gap-2 rounded-data text-body font-medium text-brand-passage-blue hover:underline disabled:opacity-60"
      >
        <ImageIcon className="size-4" aria-hidden="true" />
        {fileName}
      </button>
      {error && (
        <span role="alert" className="text-data text-status-blocked">
          {error}
        </span>
      )}
    </span>
  );
}
