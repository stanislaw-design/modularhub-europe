"use client";

import { ClipboardList } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useState } from "react";

interface FloatingRequestButtonProps {
  locale: string;
}

// Spec 0090 AC-3: tylko na stronie głównej. Ukryty, dopóki znacznik #hero-end (Hero)
// nie zniknie nad ekranem, potem pływa w prawym dolnym rogu i prowadzi do zapytania.
// Schodzi z drogi, gdy widać stopkę (ciemny pas, na którym by się zgubił).
export function FloatingRequestButton({ locale }: FloatingRequestButtonProps) {
  const t = useTranslations("FloatingRequestButton");
  const [pastHero, setPastHero] = useState(false);
  const [footerInView, setFooterInView] = useState(false);

  useEffect(() => {
    const sentinel = document.getElementById("hero-end");
    if (!sentinel) return;
    // Tylko gdy znacznik jest nad ekranem: na wysokim hero telefonu startuje pod nim.
    const observer = new IntersectionObserver(([entry]) =>
      setPastHero(!entry.isIntersecting && entry.boundingClientRect.top < 0),
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const footer = document.getElementById("site-footer");
    if (!footer) return;
    const observer = new IntersectionObserver(([entry]) => setFooterInView(entry.isIntersecting));
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  const shown = pastHero && !footerInView;

  return (
    <div
      inert={!shown}
      className={`fixed right-brand-3 bottom-brand-3 z-40 transition-[opacity,transform] duration-300 ease-out ${
        shown ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
      }`}
    >
      <Link
        href={`/${locale}/project-request`}
        data-request-cta="floating"
        className="focus-ring inline-flex min-h-14 items-center gap-brand-1 rounded-v5-pill bg-brand-v5-amber px-brand-4 text-body font-semibold text-brand-v5-amber-foreground shadow-xl transition-colors hover:bg-brand-v5-amber-strong"
      >
        <ClipboardList className="size-5" aria-hidden="true" />
        {t("label")}
      </Link>
    </div>
  );
}
