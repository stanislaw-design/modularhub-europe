"use client";

import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type MouseEvent, useEffect, useRef } from "react";
// Importuje lib/observability/errors wprost, nie barrel: barrel ciągnie wrapper PostHog tylko
// dla serwera i zepsułby paczkę komponentu klienckiego (wzór z app/global-error.tsx).
import { captureError } from "@/lib/observability/errors";
import { helpHref } from "@/lib/support-ticket-specs";

interface PanelErrorViewProps {
  error: Error & { digest?: string };
  retry: () => void;
  role: "producer" | "client";
}

// Spec 0087 AC-23: przyjazny ekran błędu w panelu. Sam zgłasza błąd do Sentry, a zwrócony
// identyfikator wkłada do linku „Zgłoś problem” razem z bieżącą ścieżką.
export function PanelErrorView({ error, retry, role }: PanelErrorViewProps) {
  const t = useTranslations("PanelErrorPage");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const errorIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    errorIdRef.current = captureError(error, { path: pathname, role: role === "client" ? "klient" : "producent" });
  }, [error, pathname, role]);

  // Identyfikator powstaje w efekcie po renderze, więc dokleja go dopiero kliknięcie (bez
  // dodatkowego renderu); link bez niego nadal działa (np. otwarty w nowej karcie).
  function openReport(event: MouseEvent<HTMLAnchorElement>) {
    if (!errorIdRef.current || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    router.push(helpHref(locale, role, pathname, errorIdRef.current));
  }

  const v5 = role === "client";
  const primary = v5
    ? "bg-brand-v5-amber text-brand-v5-amber-foreground hover:bg-brand-v5-amber-strong"
    : "bg-brand-passage-blue text-brand-warm-white hover:opacity-90";
  const secondary = v5
    ? "border-brand-v5-line text-brand-v5-ink hover:bg-brand-v5-line/60"
    : "border-brand-steel text-brand-foundation-navy hover:bg-brand-steel/30";

  return (
    <div className="flex flex-col items-start gap-brand-3 py-brand-5">
      <h1 className={`text-h2 font-semibold ${v5 ? "text-brand-v5-ink" : "text-brand-foundation-navy"}`}>{t("heading")}</h1>
      <p className={`max-w-prose text-body ${v5 ? "text-brand-v5-muted" : "text-brand-technical-graphite"}`}>{t("body")}</p>
      <div className="flex flex-wrap gap-brand-2">
        <button type="button" onClick={() => retry()} className={`focus-ring rounded-data px-brand-4 py-brand-2 text-body font-semibold ${primary}`}>
          {t("retry")}
        </button>
        <Link
          href={helpHref(locale, role, pathname)}
          onClick={openReport}
          className={`focus-ring rounded-data border px-brand-4 py-brand-2 text-body font-semibold ${secondary}`}
        >
          {t("report")}
        </Link>
      </div>
    </div>
  );
}
