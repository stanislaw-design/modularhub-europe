"use client";

import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { helpHref } from "@/lib/support-ticket-specs";

interface SupportHelpLinkProps {
  role: "producer" | "client";
  className?: string;
}

// Spec 0087 AC-23: link do Pomocy danej roli przy komunikatach „Skontaktuj się z ModularHub”,
// z bieżącą ścieżką w `from`, prowadzący prosto do formularza zgłoszenia.
export function SupportHelpLink({ role, className }: SupportHelpLinkProps) {
  const t = useTranslations("SupportHelpLink");
  const locale = useLocale();
  const pathname = usePathname();
  return (
    <Link
      href={helpHref(locale, role, pathname)}
      className={`focus-ring inline-block w-fit rounded-data font-medium underline underline-offset-4 ${className ?? ""}`}
    >
      {t("label")}
    </Link>
  );
}
