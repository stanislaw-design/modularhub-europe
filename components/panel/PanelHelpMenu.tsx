"use client";

import { Menu, MenuButton, MenuItem, MenuItems, MenuSeparator } from "@headlessui/react";
import { CircleHelp, LifeBuoy, MessageSquareWarning, Phone } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { trackSupportPhoneClicked } from "@/lib/panel-seen-actions";
import { SUPPORT_CONTACT_NAME, SUPPORT_PHONE, SUPPORT_PHONE_HREF } from "@/lib/support-contact";
import { helpHref } from "@/lib/support-ticket-specs";
import { surfaceClasses, type PanelSurface } from "./panel-surface";

interface PanelHelpMenuProps {
  surface: Exclude<PanelSurface, "internal">;
  panel: "producer" | "client";
  locale: string;
  onNavigate?: () => void;
}

const ITEM = "focus-ring flex min-h-11 w-full items-center gap-2 rounded-data px-brand-2 text-left text-body font-medium";

// Spec 0088 AC-5: przycisk „?” z menu Pomocy. Same linki, więc Menu (nawigacja strzałkami).
// Telefon zawsze widoczny; kliknięcie wysyła zdarzenie PostHog przez akcję serwera.
export function PanelHelpMenu({ surface, panel, locale, onNavigate }: PanelHelpMenuProps) {
  const t = useTranslations("PanelMenu");
  const pathname = usePathname();
  const c = surfaceClasses(surface);
  const helpPath = panel === "producer" ? `/${locale}/producer/panel/help` : `/${locale}/panel/help`;
  const isHelpCurrent = pathname === helpPath;
  // Na samej stronie Pomocy `from` wskazywałoby na nią samą, więc zostaje czysty adres.
  const reportHref = isHelpCurrent ? `${helpPath}#report` : helpHref(locale, panel, pathname);
  const faqHref = reportHref.replace(/#report$/, "");

  return (
    <Menu as="div" className="relative shrink-0">
      <MenuButton
        aria-label={t("helpMenuLabel")}
        aria-current={isHelpCurrent ? "page" : undefined}
        title={t("helpMenuLabel")}
        className={`focus-ring flex size-11 items-center justify-center rounded-data transition-colors ${
          isHelpCurrent ? c.current : c.idle
        }`}
      >
        <CircleHelp className="size-5" aria-hidden="true" />
      </MenuButton>
      <MenuItems
        transition
        anchor={{ to: "top end", gap: 8, padding: 8 }}
        className={`z-50 flex w-64 max-w-[calc(100vw-1rem)] flex-col gap-1 rounded-data border p-brand-2 shadow-lg transition duration-100 ease-out focus:outline-none data-[closed]:scale-95 data-[closed]:opacity-0 motion-reduce:transition-none ${c.border} ${c.panel}`}
      >
        <MenuItem>
          <Link href={faqHref} onClick={onNavigate} className={`${ITEM} ${c.idle} ${c.focusItem}`}>
            <LifeBuoy className="size-4 shrink-0" aria-hidden="true" />
            {t("helpAndFaq")}
          </Link>
        </MenuItem>
        <MenuItem>
          <Link href={reportHref} onClick={onNavigate} className={`${ITEM} ${c.idle} ${c.focusItem}`}>
            <MessageSquareWarning className="size-4 shrink-0" aria-hidden="true" />
            {t("reportProblem")}
          </Link>
        </MenuItem>
        <MenuSeparator className={`my-1 h-px ${c.border} border-t`} />
        <MenuItem>
          <a
            href={SUPPORT_PHONE_HREF}
            onClick={() => void trackSupportPhoneClicked(panel)}
            aria-label={t("callAriaLabel", { name: SUPPORT_CONTACT_NAME, phone: SUPPORT_PHONE })}
            className={`${ITEM} ${c.idle} ${c.focusItem}`}
          >
            <Phone className="size-4 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">{`${SUPPORT_CONTACT_NAME} · ${SUPPORT_PHONE}`}</span>
          </a>
        </MenuItem>
      </MenuItems>
    </Menu>
  );
}
