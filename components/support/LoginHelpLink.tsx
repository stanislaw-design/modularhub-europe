"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

interface LoginHelpLinkProps {
  locale: string;
  // "inbox": pod komunikatem „Sprawdź swoją skrzynkę”; "login": na stronie logowania.
  context: "inbox" | "login";
  className?: string;
}

// Spec 0087 AC-16: wejście do publicznej /help z logowania i z ekranów „Sprawdź swoją skrzynkę”.
export function LoginHelpLink({ locale, context, className }: LoginHelpLinkProps) {
  const t = useTranslations("LoginHelpLink");
  return (
    <Link
      href={`/${locale}/help`}
      className={`focus-ring w-fit rounded-data text-data font-medium text-brand-v5-muted underline underline-offset-4 hover:text-brand-v5-ink ${className ?? ""}`}
    >
      {t(context)}
    </Link>
  );
}
