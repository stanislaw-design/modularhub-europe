"use client";

import { Dialog, DialogBackdrop, DialogPanel } from "@headlessui/react";
import { X, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Fragment, useState, type ReactNode } from "react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { ATTENTION_DOT, surfaceClasses, type PanelSurface } from "./panel-surface";
import { PanelMobileBar } from "./PanelMobileBar";

export interface PanelNavEntry {
  key: string;
  href: string;
  label: string;
  icon: LucideIcon;
  isCurrent: boolean;
  /** Licznik (AC-8): liczba w kółku, przy zerze go nie ma. */
  count?: { value: number; ariaLabel: string };
  /** Kropka stanu wymagającego działania (AC-8, AC-13). */
  attentionLabel?: string;
  /** Ikona po prawej (np. wyjście do katalogu, AC-22). */
  trailingIcon?: LucideIcon;
}

interface PanelSidebarShellProps {
  surface: Exclude<PanelSurface, "internal">;
  logoHref: string;
  navAriaLabel: string;
  /** Grupy pozycji; między grupami sama linia (AC-7). */
  groups: PanelNavEntry[][];
  /** Tytuł w belce mobilnej (AC-9). */
  mobileTitle: string | null;
  /** Dodatkowa kropka na przycisku menu, gdy coś poza nawigacją woła o uwagę (np. przycisk konta). */
  extraNews?: boolean;
  /** Dolny rząd: konto i „?” (AC-1, AC-10). Dostaje funkcję zamykającą szufladę. */
  footer: (onNavigate?: () => void) => ReactNode;
}

// Spec 0088: wspólna rama paska producenta i inwestora. Bez zwijania, stała szerokość 17rem
// na `md` (AC-6), na telefonie belka i szuflada z tą samą zawartością (AC-9, AC-10).
export function PanelSidebarShell({ surface, logoHref, navAriaLabel, groups, mobileTitle, extraNews, footer }: PanelSidebarShellProps) {
  const t = useTranslations("PanelMenu");
  const c = surfaceClasses(surface);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const close = () => setIsMenuOpen(false);

  const entries = groups.flat();
  const hasNews = Boolean(extraNews) || entries.some((entry) => (entry.count?.value ?? 0) > 0 || Boolean(entry.attentionLabel));

  const renderNav = (onNavigate?: () => void) => (
    <nav aria-label={navAriaLabel} className="flex flex-col">
      {groups.map((group, index) => (
        <Fragment key={group[0]?.key ?? index}>
          {index > 0 && <div aria-hidden="true" className={`mx-brand-3 my-brand-2 border-t ${c.border}`} />}
          {group.map((entry) => {
            const Icon = entry.icon;
            const Trailing = entry.trailingIcon;
            const count = entry.count && entry.count.value > 0 ? entry.count : undefined;
            return (
              <Link
                key={entry.key}
                href={entry.href}
                onClick={onNavigate}
                aria-current={entry.isCurrent ? "page" : undefined}
                className={`focus-ring flex min-h-11 items-center gap-2 px-brand-3 py-brand-2 text-body font-medium transition-colors ${
                  entry.isCurrent ? c.current : c.idle
                }`}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                {count && (
                  <span
                    role="img"
                    aria-label={count.ariaLabel}
                    className={`inline-flex min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-label font-semibold leading-5 ${c.badge}`}
                  >
                    <span aria-hidden="true">{count.value}</span>
                  </span>
                )}
                {entry.attentionLabel && <span role="img" aria-label={entry.attentionLabel} className={ATTENTION_DOT} />}
                {Trailing && <Trailing className={`size-4 shrink-0 ${c.muted}`} aria-hidden="true" />}
              </Link>
            );
          })}
        </Fragment>
      ))}
    </nav>
  );

  const renderFooter = (onNavigate?: () => void) => (
    <div className={`flex items-center gap-1 border-t px-brand-2 pt-brand-2 ${c.border}`}>{footer(onNavigate)}</div>
  );

  return (
    <>
      <aside
        className={`hidden shrink-0 flex-col justify-between gap-brand-4 overflow-y-auto border-r py-brand-3 md:sticky md:top-0 md:flex md:h-screen md:w-[17rem] md:self-start ${c.border}`}
      >
        <div className="flex flex-col gap-brand-4">
          <div className="flex min-h-11 items-center px-brand-3">
            <Link href={logoHref} aria-label="ModularHub Europe" className="focus-ring flex min-h-11 w-fit items-center rounded-data">
              <BrandLogo className="text-[0.72rem]" />
            </Link>
          </div>
          {renderNav()}
        </div>
        {renderFooter()}
      </aside>

      <PanelMobileBar
        surface={surface}
        logoHref={logoHref}
        title={mobileTitle}
        hasNews={hasNews}
        isOpen={isMenuOpen}
        onOpen={() => setIsMenuOpen(true)}
      />

      <Dialog open={isMenuOpen} onClose={setIsMenuOpen} className="relative z-50 md:hidden">
        <DialogBackdrop
          transition
          className={`fixed inset-0 transition-opacity duration-200 ease-out data-[closed]:opacity-0 ${c.backdrop}`}
        />
        <div className="fixed inset-0 flex">
          <DialogPanel
            transition
            className={`flex h-full w-full max-w-xs flex-col justify-between gap-brand-4 overflow-y-auto py-brand-3 shadow-xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] data-[closed]:-translate-x-full motion-reduce:transition-none ${c.panel}`}
          >
            <div className="flex flex-col gap-brand-3">
              <div className="flex items-center justify-between px-brand-3">
                <span className={`text-body font-medium ${c.text}`}>{t("menu")}</span>
                <button
                  type="button"
                  onClick={close}
                  aria-label={t("closeMenu")}
                  className={`focus-ring flex size-11 items-center justify-center rounded-data hover:opacity-70 ${c.text}`}
                >
                  <X className="size-6" aria-hidden="true" />
                </button>
              </div>
              {renderNav(close)}
            </div>
            {renderFooter(close)}
          </DialogPanel>
        </div>
      </Dialog>
    </>
  );
}
