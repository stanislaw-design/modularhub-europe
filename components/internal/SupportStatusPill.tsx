import { CheckCircle2, CircleDot, Clock } from "lucide-react";
import type { SupportStatus } from "@/lib/support-ticket-specs";

export const SUPPORT_STATUS_LABEL: Record<SupportStatus, string> = {
  new: "Nowe",
  in_progress: "W toku",
  resolved: "Rozwiązane",
};

const STYLE: Record<SupportStatus, { className: string; Icon: typeof CircleDot }> = {
  new: { className: "bg-brand-passage-blue/10 text-brand-passage-blue", Icon: CircleDot },
  in_progress: { className: "bg-status-conditional/15 text-brand-foundation-navy", Icon: Clock },
  resolved: { className: "bg-status-approved/15 text-brand-foundation-navy", Icon: CheckCircle2 },
};

// Status zgłoszenia jako plakietka: kolor i ikona razem z tekstem, nigdy sam kolor (spec 0087 AC-22).
export function SupportStatusPill({ status }: { status: SupportStatus }) {
  const { className, Icon } = STYLE[status];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-label font-medium ${className}`}>
      <Icon className="size-3.5" aria-hidden="true" />
      {SUPPORT_STATUS_LABEL[status]}
    </span>
  );
}
