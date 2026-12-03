"use client";

import { ClipboardList } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usedPositions } from "@/lib/request-cart";
import { useHydrated, useRequestCart } from "./useRequestCart";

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
    // Zdarzenie scroll zamiast IntersectionObserver: obserwator nie odpala się,
    // gdy znacznik przeskakuje z "nad ekranem" na "pod ekranem" bez przecięcia
    // (klawisz Home, kliknięcie logo, przywrócony scroll), i przycisk zostawał
    // widoczny na hero, zasłaniając kartę.
    let frame = 0;
    const update = () => {
      frame = 0;
      setPastHero(sentinel.getBoundingClientRect().top < 0);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    const footer = document.getElementById("site-footer");
    if (!footer) return;
    const observer = new IntersectionObserver(([entry]) => setFooterInView(entry.isIntersecting));
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  // Spec 0092 AC-5: przy niepustym koszyku zamiast pływającego przycisku jest pasek koszyka.
  const cart = useRequestCart();
  const hydrated = useHydrated();
  if (hydrated && usedPositions(cart) > 0) return null;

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
