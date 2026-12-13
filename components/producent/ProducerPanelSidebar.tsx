"use client";

import { Box, ClipboardList, Factory, Inbox, LayoutDashboard, Package, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { PanelAccountMenu } from "@/components/panel/PanelAccountMenu";
import { PanelHelpMenu } from "@/components/panel/PanelHelpMenu";
import { PanelSidebarShell, type PanelNavEntry } from "@/components/panel/PanelSidebarShell";
import { setProducerCommunicationLocale } from "@/lib/producer-communication-locale-actions";

export interface ProducerPanelNavCounts {
  // Zapytania czekające na ofertę plus decyzje klienta jeszcze nieobejrzane (spec 0074 AC-2, 0088 AC-17).
  inquiries: number;
  // Spec 0088 AC-14: dopasowane ogłoszenia bez wyceny, których zalogowany użytkownik jeszcze nie otworzył.
  board: number;
}

export interface ProducerPanelAccount {
  // producer.name; bez profilu producenta null i przycisk pokazuje e-mail (AC-18).
  companyName: string | null;
  email: string;
}

export interface ProducerPanelSidebarProps {
  locale: string;
  counts?: ProducerPanelNavCounts;
  account?: ProducerPanelAccount;
  // Status weryfikacji wolumenowej; kropka przy „Moce produkcyjne” dla not_submitted i rejected (AC-13).
  volumeStatus?: "not_submitted" | "pending" | "approved" | "rejected" | null;
}

interface ItemDef {
  key: string;
  // Segment ścieżki pod /producer/panel (pusty = pulpit).
  path: string;
  // Dodatkowe segmenty, na których pozycja też jest aktywna.
  alsoActiveOn?: string[];
  label: string;
  icon: LucideIcon;
}

// Spec 0088: pasek panelu producenta. Nawigacja Pulpit, ModularProjects, Zapytania, linia,
// Produkty, Moce produkcyjne (AC-11); dół to przycisk konta i „?” (AC-1); bez zwijania (AC-6).
export function ProducerPanelSidebar({ locale, counts, account, volumeStatus }: ProducerPanelSidebarProps) {
  const t = useTranslations("ProducerPanelSidebar");
  const tMenu = useTranslations("PanelMenu");
  const pathname = usePathname();
  const base = `/${locale}/producer/panel`;

  const inquiriesCount = counts?.inquiries ?? 0;
  const boardCount = counts?.board ?? 0;

  const isCurrent = (item: ItemDef) => {
    if (item.path === "") return pathname === base;
    return [item.path, ...(item.alsoActiveOn ?? [])].some((segment) => {
      const href = `${base}/${segment}`;
      // /inquiries/[id] i /board/[id] to podstrony pozycji: startsWith podświetla ją także tam.
      return pathname === href || pathname.startsWith(`${href}/`);
    });
  };

  const toEntry = (item: ItemDef, extra?: Partial<PanelNavEntry>): PanelNavEntry => ({
    key: item.key,
    href: `${base}${item.path ? `/${item.path}` : ""}`,
    label: item.label,
    icon: item.icon,
    isCurrent: isCurrent(item),
    ...extra,
  });

  const capacityAttention =
    volumeStatus === "not_submitted"
      ? t("capacityNotSubmittedLabel")
      : volumeStatus === "rejected"
        ? t("capacityRejectedLabel")
        : undefined;

  const groups: PanelNavEntry[][] = [
    [
      toEntry({ key: "dashboard", path: "", label: t("dashboard"), icon: LayoutDashboard }),
      toEntry(
        { key: "board", path: "board", alsoActiveOn: ["board-quotes"], label: t("board"), icon: ClipboardList },
        { count: { value: boardCount, ariaLabel: t("boardBadgeLabel", { count: boardCount }) } },
      ),
      toEntry(
        { key: "inquiries", path: "inquiries", alsoActiveOn: ["product-inquiries"], label: t("inquiries"), icon: Inbox },
        { count: { value: inquiriesCount, ariaLabel: t("inquiriesBadgeLabel", { count: inquiriesCount }) } },
      ),
    ],
    [
      toEntry({ key: "products", path: "products", label: t("products"), icon: Package }),
      toEntry({ key: "studio", path: "studio", label: t("studio"), icon: Box }),
      toEntry({ key: "capacity", path: "capacity", label: t("capacity"), icon: Factory }, { attentionLabel: capacityAttention }),
    ],
  ];

  const settingsHref = `${base}/settings`;
  const isSettingsCurrent = pathname === settingsHref || pathname.startsWith(`${settingsHref}/`);
  const isHelpCurrent = pathname === `${base}/help`;
  const mobileTitle =
    groups.flat().find((entry) => entry.isCurrent)?.label ??
    (isSettingsCurrent ? tMenu("settingsProducer") : isHelpCurrent ? tMenu("helpMenuLabel") : null);

  const email = account?.email ?? "";
  const label = account?.companyName?.trim() || email;

  return (
    <PanelSidebarShell
      surface="producer"
      logoHref={base}
      navAriaLabel={t("navAriaLabel")}
      groups={groups}
      mobileTitle={mobileTitle}
      footer={(onNavigate) => (
        <>
          <PanelAccountMenu
            surface="producer"
            locale={locale}
            label={label}
            settingsHref={settingsHref}
            settingsLabel={tMenu("settingsProducer")}
            settingsCurrent={isSettingsCurrent}
            showLanguage
            languageNote={tMenu("languageNoteProducer")}
            onLanguageChange={setProducerCommunicationLocale}
            onNavigate={onNavigate}
          />
          <PanelHelpMenu surface="producer" panel="producer" locale={locale} onNavigate={onNavigate} />
        </>
      )}
    />
  );
}
