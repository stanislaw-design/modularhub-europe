"use client";

import { ArrowUpRight, FileText, Heart, Inbox, LayoutGrid } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { PanelAccountMenu } from "@/components/panel/PanelAccountMenu";
import { PanelHelpMenu } from "@/components/panel/PanelHelpMenu";
import { PanelSidebarShell, type PanelNavEntry } from "@/components/panel/PanelSidebarShell";

export interface ClientPanelNavCounts {
  // Spec 0088 AC-24: opublikowane wyceny ModularProjects, których klient jeszcze nie obejrzał.
  quotes: number;
  // Zapytania z nieprzeczytaną ofertą (spec 0033 AC-11), jako liczba zamiast dawnej kropki.
  inquiries: number;
}

export interface ClientPanelAccount {
  companyName: string | null;
  personName: string | null;
  email: string;
  b2bStatus: "not_submitted" | "pending" | "approved" | "rejected" | null;
}

export interface ClientPanelSidebarProps {
  locale: string;
  counts?: ClientPanelNavCounts;
  account?: ClientPanelAccount;
}

// Spec 0088: pasek panelu inwestora. ModularProjects, Zapytania, Ulubione, linia, „Przeglądaj
// katalog” (AC-22); dół to przycisk konta z kropką weryfikacji firmy i „?” (AC-1, AC-27).
export function ClientPanelSidebar({ locale, counts, account }: ClientPanelSidebarProps) {
  const t = useTranslations("ClientPanelSidebar");
  const tMenu = useTranslations("PanelMenu");
  const pathname = usePathname();
  const base = `/${locale}/panel`;

  const isUnder = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const quotesCount = counts?.quotes ?? 0;
  const inquiriesCount = counts?.inquiries ?? 0;

  const groups: PanelNavEntry[][] = [
    [
      {
        key: "quotes",
        href: `${base}/quotes`,
        label: t("quotes"),
        icon: FileText,
        isCurrent: isUnder(`${base}/quotes`),
        count: { value: quotesCount, ariaLabel: t("quotesBadgeLabel", { count: quotesCount }) },
      },
      {
        key: "inquiries",
        href: `${base}/inquiries`,
        label: t("zapytania"),
        icon: Inbox,
        isCurrent: isUnder(`${base}/inquiries`),
        count: { value: inquiriesCount, ariaLabel: t("inquiriesBadgeLabel", { count: inquiriesCount }) },
      },
      {
        key: "favorites",
        href: `${base}/favorites`,
        label: t("ulubione"),
        icon: Heart,
        isCurrent: isUnder(`${base}/favorites`),
      },
    ],
    [
      {
        key: "catalog",
        href: `/${locale}/results`,
        label: t("catalog"),
        icon: LayoutGrid,
        isCurrent: false,
        trailingIcon: ArrowUpRight,
      },
    ],
  ];

  const settingsHref = `${base}/settings`;
  const isSettingsCurrent = isUnder(settingsHref);
  const isHelpCurrent = pathname === `${base}/help`;
  const mobileTitle =
    groups.flat().find((entry) => entry.isCurrent)?.label ??
    (isSettingsCurrent ? tMenu("settingsClient") : isHelpCurrent ? tMenu("helpMenuLabel") : null);

  const email = account?.email ?? "";
  const personName = account?.personName?.trim() || null;
  const label = account?.companyName?.trim() || personName || email;
  const attentionLabel =
    account?.b2bStatus === "not_submitted"
      ? t("verificationNotSubmittedLabel")
      : account?.b2bStatus === "rejected"
        ? t("verificationRejectedLabel")
        : undefined;

  return (
    <PanelSidebarShell
      surface="client"
      logoHref={`${base}/quotes`}
      navAriaLabel={t("navAriaLabel")}
      groups={groups}
      mobileTitle={mobileTitle}
      extraNews={Boolean(attentionLabel)}
      footer={(onNavigate) => (
        <>
          <PanelAccountMenu
            surface="client"
            locale={locale}
            label={label}
            settingsHref={settingsHref}
            settingsLabel={tMenu("settingsClient")}
            settingsCurrent={isSettingsCurrent}
            showLanguage
            attentionLabel={attentionLabel}
            onNavigate={onNavigate}
          />
          <PanelHelpMenu surface="client" panel="client" locale={locale} onNavigate={onNavigate} />
        </>
      )}
    />
  );
}
