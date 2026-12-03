"use client";

import { Moon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { useTheme } from "@/components/ui";
import { surfaceClasses, type PanelSurface } from "./panel-surface";

const subscribeNever = () => () => {};

// Motyw w menu konta: jeden rząd z przełącznikiem „Ciemny motyw” (decyzja właściciela produktu
// 2026-11-21, zamiast trzech opcji z AC-3). Zapis jak dawny ThemeToggle: cookie, bez błysku.
export function ThemeSwitchRow({ surface }: { surface: PanelSurface }) {
  const t = useTranslations("PanelMenu");
  const { theme, serverTheme, setTheme } = useTheme();
  const c = surfaceClasses(surface);
  // Do hydracji pokazujemy to, co wyrenderował serwer (jak ThemeToggle), inaczej React zgłosi niezgodność.
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false);
  const isDark = (hydrated ? theme : serverTheme) === "dark";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className={`focus-ring flex min-h-11 w-full items-center gap-2 rounded-data px-brand-2 text-left text-body font-medium ${c.idle}`}
    >
      <Moon className="size-4 shrink-0" aria-hidden="true" />
      <span className="flex-1">{t("darkTheme")}</span>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border transition-colors motion-reduce:transition-none ${
          isDark ? "border-transparent bg-brand-passage-blue" : `${c.border} bg-transparent`
        }`}
      >
        <span
          className={`absolute size-4 rounded-full transition-transform motion-reduce:transition-none ${
            isDark ? "translate-x-5 bg-brand-action-foreground" : `translate-x-1 ${c.avatar}`
          }`}
        />
      </span>
    </button>
  );
}
