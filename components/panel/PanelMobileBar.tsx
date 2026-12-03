"use client";

import { Menu } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { surfaceClasses, type PanelSurface } from "./panel-surface";

interface PanelMobileBarProps {
  surface: PanelSurface;
  logoHref: string;
  /** Tytuł bieżącej pozycji menu (na podstronach pozycji nadrzędnej). */
  title: string | null;
  /** Którykolwiek licznik > 0 albo świeci kropka stanu (AC-9). */
  hasNews: boolean;
  isOpen: boolean;
  onOpen: () => void;
}

// Spec 0088 AC-9: belka poniżej `md`: logo, tytuł i przycisk menu z kropką nowości.
export function PanelMobileBar({ surface, logoHref, title, hasNews, isOpen, onOpen }: PanelMobileBarProps) {
  const t = useTranslations("PanelMenu");
  const c = surfaceClasses(surface);

  return (
    <div className={`flex items-center gap-brand-2 border-b p-brand-2 md:hidden ${c.border}`}>
      <Link href={logoHref} aria-label="ModularHub Europe" className="focus-ring inline-flex min-h-11 shrink-0 items-center rounded-data">
        <BrandLogo className="text-[0.68rem]" />
      </Link>
      <span className={`min-w-0 flex-1 truncate text-center text-body font-semibold ${c.text}`}>{title}</span>
      <button
        type="button"
        onClick={onOpen}
        aria-label={hasNews ? t("openMenuWithNews") : t("openMenu")}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className={`focus-ring relative flex size-11 shrink-0 items-center justify-center rounded-data hover:opacity-70 ${c.text}`}
      >
        <Menu className="size-6" aria-hidden="true" />
        {hasNews && (
          <span aria-hidden="true" className="absolute right-2 top-2 size-2.5 rounded-full bg-status-blocked ring-2 ring-[var(--background)]" />
        )}
      </button>
    </div>
  );
}
