"use client";

import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { setTargetGroup } from "@/lib/request-cart";

interface AddGroupPositionButtonProps {
  groupId: string;
  // Grupa ma najwyżej 10 pozycji łącznie z zamkniętymi (AC-26).
  disabled?: boolean;
}

// Spec 0092 AC-26: „Dodaj pozycję” przypisuje koszyk do tej inwestycji i otwiera ścianę. Kreator
// pomija wtedy informacje ogólne i kontakt, a nowe pozycje dopisuje do istniejącej grupy.
export function AddGroupPositionButton({ groupId, disabled = false }: AddGroupPositionButtonProps) {
  const t = useTranslations("RequestCart");
  const locale = useLocale();
  const router = useRouter();
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        setTargetGroup(groupId);
        router.push(`/${locale}/results`);
      }}
      className="focus-ring inline-flex h-10 items-center gap-brand-1 rounded-v5-pill border border-brand-v5-line bg-brand-v5-surface px-brand-3 text-body font-semibold text-brand-v5-ink hover:border-brand-v5-ink disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Plus className="size-4" aria-hidden="true" />
      {t("addPositionToGroup")}
    </button>
  );
}
