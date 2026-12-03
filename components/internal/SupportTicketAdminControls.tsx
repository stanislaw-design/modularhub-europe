"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Label, Textarea } from "@/components/ui";
import { updateSupportTicket } from "@/lib/support-ticket-admin-actions";
import { SUPPORT_STATUSES, type SupportStatus } from "@/lib/support-ticket-specs";
import { SUPPORT_STATUS_LABEL } from "./SupportStatusPill";

interface SupportTicketAdminControlsProps {
  ticketId: string;
  status: SupportStatus;
  adminNote: string | null;
}

// Zmiana statusu (w każdą stronę, także powrót z „Rozwiązane”) i notatka wewnętrzna (spec 0087 AC-22).
export function SupportTicketAdminControls({ ticketId, status, adminNote }: SupportTicketAdminControlsProps) {
  const router = useRouter();
  const [note, setNote] = useState(adminNote ?? "");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function save(input: { status?: SupportStatus; adminNote?: string }) {
    setMessage(null);
    startTransition(async () => {
      const result = await updateSupportTicket({ id: ticketId, ...input });
      if (result.ok) {
        setMessage({ ok: true, text: "Zapisano." });
        router.refresh();
      } else {
        setMessage({ ok: false, text: "Nie udało się zapisać. Spróbuj ponownie." });
      }
    });
  }

  return (
    <div className="flex flex-col gap-brand-3">
      <div className="flex flex-col gap-1">
        <span className="text-label text-brand-technical-graphite">Zmień status</span>
        <div className="flex flex-wrap gap-brand-1">
          {SUPPORT_STATUSES.filter((s) => s !== status).map((s) => (
            <Button key={s} type="button" variant="secondary" size="sm" disabled={isPending} onClick={() => save({ status: s })}>
              {SUPPORT_STATUS_LABEL[s]}
            </Button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="support-admin-note">Notatka wewnętrzna</Label>
        <Textarea id="support-admin-note" rows={4} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} />
        <div>
          <Button type="button" size="sm" disabled={isPending} onClick={() => save({ adminNote: note })}>
            Zapisz notatkę
          </Button>
        </div>
      </div>
      {message && (
        <p role={message.ok ? "status" : "alert"} className={`text-data ${message.ok ? "text-brand-technical-graphite" : "text-status-blocked"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
