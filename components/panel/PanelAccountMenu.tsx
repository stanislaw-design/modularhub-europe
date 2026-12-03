"use client";

import { CloseButton, Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { Check, ChevronDown, ChevronRight, ChevronUp, LogOut, Settings } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, useTransition } from "react";
import { signOutAction } from "@/lib/auth-session-actions";
import { usePathname, useRouter } from "@/lib/i18n/navigation";
import { routing, type Locale } from "@/lib/i18n/routing";
import { ATTENTION_DOT, initialOf, surfaceClasses, type PanelSurface } from "./panel-surface";
import { ThemeSwitchRow } from "./ThemeSwitchRow";

export interface PanelAccountMenuProps {
  surface: PanelSurface;
  locale: string;
  /** Nazwa na przycisku: firma producenta, firma albo osoba inwestora, osoba admina (AC-18, AC-27, AC-30). */
  label: string;
  /** Mniejszy podpis pod nazwą (admin: „Admin”). */
  caption?: string;
  settingsHref?: string;
  settingsLabel?: string;
  /** Pozycja ustawień jest bieżącą stroną (aria-current). */
  settingsCurrent?: boolean;
  showLanguage?: boolean;
  /** Dopisek pod listą języków (producent: maile firmy). */
  languageNote?: string;
  /** Zapis przed zmianą adresu (producent, AC-19). Błąd zostawia menu otwarte z komunikatem. */
  onLanguageChange?: (locale: string) => Promise<{ ok: boolean }>;
  /** Kropka na przycisku konta (AC-27) z opisem dla czytników ekranu. */
  attentionLabel?: string;
  /** Zwinięty pasek admina: sam inicjał, menu otwiera się obok paska (AC-30). */
  collapsed?: boolean;
  /** Menu w szufladzie mobilnej zamyka też szufladę po wyborze linku. */
  onNavigate?: () => void;
}

const MENU_ROW = "focus-ring flex min-h-11 w-full items-center gap-2 rounded-data px-brand-2 text-left text-body font-medium";

// Spec 0088 AC-1, AC-2, AC-30: przycisk konta (kwadrat z inicjałem, nazwa, strzałka) i jego
// menu. Bez nagłówka z imieniem i e-mailem (decyzja właściciela produktu 2026-11-21: nazwa jest
// już na przycisku). Popover, nie Menu: treść miesza linki, przełącznik motywu, rozwijaną listę języków
// i formularz wylogowania. Escape i kliknięcie poza menu zamykają je, fokus wraca na przycisk.
export function PanelAccountMenu(props: PanelAccountMenuProps) {
  const {
    surface,
    label,
    caption,
    settingsHref,
    settingsLabel,
    settingsCurrent,
    showLanguage,
    attentionLabel,
    collapsed = false,
    onNavigate,
  } = props;
  const t = useTranslations("PanelMenu");
  const c = surfaceClasses(surface);
  const initial = initialOf(label);

  return (
    <Popover className={collapsed ? "relative" : "relative min-w-0 flex-1"}>
      <PopoverButton
        aria-haspopup="true"
        aria-label={t("accountMenuLabel", { name: label })}
        title={label}
        className={`focus-ring group flex min-h-11 w-full min-w-0 items-center gap-2 rounded-data text-left transition-colors ${c.hover} ${
          collapsed ? "justify-center p-1" : "px-1 py-1"
        }`}
      >
        <span className="relative shrink-0">
          <span
            aria-hidden="true"
            className={`flex size-9 items-center justify-center rounded-data text-body font-semibold ${c.avatar}`}
          >
            {initial}
          </span>
          {attentionLabel && (
            <span role="img" aria-label={attentionLabel} className={`${ATTENTION_DOT} absolute -right-0.5 -top-0.5 ring-2 ring-[var(--background)]`} />
          )}
        </span>
        {!collapsed && (
          <>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className={`truncate text-body font-medium ${c.text}`}>{label}</span>
              {caption && <span className={`truncate text-label ${c.muted}`}>{caption}</span>}
            </span>
            <ChevronUp
              className={`size-4 shrink-0 transition-transform group-data-[open]:rotate-180 motion-reduce:transition-none ${c.muted}`}
              aria-hidden="true"
            />
          </>
        )}
      </PopoverButton>
      <PopoverPanel
        transition
        anchor={{ to: collapsed ? "right end" : "top start", gap: 8, padding: 8 }}
        className={`z-50 flex w-72 max-w-[calc(100vw-1rem)] flex-col gap-1 rounded-data border p-brand-2 shadow-lg transition duration-100 ease-out focus:outline-none data-[closed]:scale-95 data-[closed]:opacity-0 motion-reduce:transition-none ${c.border} ${c.panel}`}
      >
        {settingsHref && settingsLabel && (
          <CloseButton
            as={Link}
            href={settingsHref}
            onClick={onNavigate}
            aria-current={settingsCurrent ? "page" : undefined}
            className={`${MENU_ROW} ${settingsCurrent ? c.current : c.idle}`}
          >
            <Settings className="size-4 shrink-0" aria-hidden="true" />
            {settingsLabel}
          </CloseButton>
        )}

        {showLanguage && (
          <Suspense fallback={<LanguageRowFallback {...props} />}>
            <LanguageSection {...props} />
          </Suspense>
        )}

        <ThemeSwitchRow surface={surface} />

        <form action={signOutAction} className={`border-t pt-1 ${c.border}`}>
          <button type="submit" className={`${MENU_ROW} ${c.idle}`}>
            <LogOut className="size-4 shrink-0" aria-hidden="true" />
            {t("signOut")}
          </button>
        </form>
      </PopoverPanel>
    </Popover>
  );
}

function LanguageRowFallback({ surface, locale }: PanelAccountMenuProps) {
  const t = useTranslations("PanelMenu");
  const tLang = useTranslations("LanguageSwitcher");
  const c = surfaceClasses(surface);
  return (
    <div aria-hidden="true" className={`${MENU_ROW} opacity-50 ${c.muted}`}>
      <span className="flex-1">{t("language")}</span>
      <span>{tLang(locale as Locale)}</span>
      <ChevronRight className="size-4 shrink-0" />
    </div>
  );
}

// AC-4, AC-19, AC-29: jeden rząd z nazwą bieżącego języka, który rozwija w tym samym menu listę
// czterech języków. Wybór przenosi na ten sam adres (ścieżka i parametry) w nowym języku; u
// producenta najpierw zapis communication_locale, a przy błędzie język się nie zmienia.
function LanguageSection({ surface, locale, languageNote, onLanguageChange }: PanelAccountMenuProps) {
  const t = useTranslations("PanelMenu");
  const tLang = useTranslations("LanguageSwitcher");
  const c = surfaceClasses(surface);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isPending, startTransition] = useTransition();

  const query = searchParams.toString();
  const target = query ? `${pathname}?${query}` : pathname;
  const listId = "panel-language-list";

  function choose(next: Locale) {
    if (next === locale) return;
    setHasError(false);
    startTransition(async () => {
      if (onLanguageChange) {
        const result = await onLanguageChange(next).catch(() => ({ ok: false }));
        if (!result.ok) {
          setHasError(true);
          return;
        }
      }
      router.replace(target, { locale: next, scroll: false });
    });
  }

  return (
    <div className="flex flex-col">
      <button
        type="button"
        onClick={() => setIsOpen((value) => !value)}
        aria-expanded={isOpen}
        aria-controls={listId}
        className={`${MENU_ROW} ${c.idle}`}
      >
        <span className="flex-1">{t("language")}</span>
        <span className={c.muted}>{tLang(locale as Locale)}</span>
        <ChevronDown
          className={`size-4 shrink-0 transition-transform motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>
      {isOpen && (
        <div id={listId} className="flex flex-col gap-0.5 pb-1 pl-brand-3">
          <ul className="flex flex-col">
            {routing.locales.map((code) => (
              <li key={code}>
                <button
                  type="button"
                  lang={code}
                  disabled={isPending}
                  onClick={() => choose(code)}
                  aria-current={code === locale ? "true" : undefined}
                  className={`${MENU_ROW} disabled:opacity-60 ${code === locale ? c.text : c.idle}`}
                >
                  <span className="flex-1">{tLang(code)}</span>
                  {code === locale && <Check className="size-4 shrink-0" aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
          {languageNote && <p className={`px-brand-2 text-label ${c.muted}`}>{languageNote}</p>}
          {hasError && (
            <p role="alert" className="px-brand-2 text-label font-medium text-status-blocked">
              {t("languageError")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
