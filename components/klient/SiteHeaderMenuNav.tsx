"use client";

import { ChefHat, Flame, House, Tv, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { OUTDOOR_TV_PATH } from "@/lib/product-family-groups";
import { usePathname, useSearchParams } from "next/navigation";

type Role = "client" | "producer" | "admin";

interface MenuItem {
  key: string;
  labelKey: string;
  path: string;
  icon?: LucideIcon;
  // Dla linków do /results: rodzina z parametru `family`. Brak parametru
  // w adresie liczy się jak domyślna rodzina filtra ("dom"), tak jak robi to
  // parseResultsSearchParams (lib/results-filters.ts).
  family?: string;
  // Kotwica (#…): taki link nigdy nie jest oznaczany jako aktywny.
  hash?: string;
  // Aktywny także na podstronach (np. karta produktu pod /sauna).
  prefix?: boolean;
  // Spec 0090 AC-20: link zapytania liczony jako request_cta_clicked (source "menu").
  requestCta?: boolean;
  // Jak w grupie: brak sesji liczy się jako "anonymous".
  audience?: Array<Role | "anonymous">;
}

interface MenuGroup {
  key: string;
  // Grupa bez tytułu to zwykła lista głównych pozycji menu.
  titleKey?: string;
  items: MenuItem[];
  // Wyciszona grupa stoi na końcu listy i nie przyciąga wzroku (AC-5).
  muted?: boolean;
  roles?: Role[];
  // Brak sesji też się liczy jako "anonymous".
  audience?: Array<Role | "anonymous">;
}

const DEFAULT_FAMILY = "dom";

// Stała kolejność grup, role ją tylko filtrują (spec 0072 Key invariants). Układ
// według spec 0090 AC-18: Inspiracje z podmenu, potem zapytanie, realizacje,
// producenci i kontakt; zalogowany inwestor dostaje swoje zapytania i ustawienia.
const GROUPS: MenuGroup[] = [
  {
    key: "inspirations",
    titleKey: "nav.groups.inspirations",
    items: [
      { key: "houses", labelKey: "nav.inspirations.houses", path: "/results", family: "dom", icon: House },
      { key: "saunas", labelKey: "nav.inspirations.saunas", path: "/sauna", prefix: true, icon: Flame },
      // Spec 0086 AC-15: aktywny także na stronach produktów /outdoor-kitchen/[slug].
      {
        key: "outdoorKitchen",
        labelKey: "nav.inspirations.outdoorKitchen",
        path: "/outdoor-kitchen",
        prefix: true,
        icon: ChefHat,
      },
      // Tymczasowo tylko oferta komercyjna (OUTDOOR_TV_PATH, lib/product-family-groups.ts).
      { key: "displays", labelKey: "nav.inspirations.displays", path: OUTDOOR_TV_PATH, icon: Tv },
    ],
  },
  {
    key: "main",
    items: [
      { key: "request", labelKey: "nav.main.request", path: "/project-request", requestCta: true },
      { key: "realizations", labelKey: "nav.main.realizations", path: "/modularprojects", prefix: true },
      // Strona dla producentów, nie sam formularz: najpierw powód, potem rejestracja.
      { key: "producers", labelKey: "nav.main.producers", path: "/producer", audience: ["anonymous", "client"] },
      { key: "contact", labelKey: "nav.main.contact", path: "/contact" },
    ],
  },
  {
    key: "clientPanel",
    titleKey: "nav.groups.clientPanel",
    audience: ["client"],
    items: [
      { key: "quotes", labelKey: "nav.clientPanel.quotes", path: "/panel/quotes", prefix: true },
      { key: "settings", labelKey: "nav.clientPanel.settings", path: "/panel/settings", prefix: true },
    ],
  },
  {
    key: "producerPanel",
    titleKey: "nav.groups.producerPanel",
    audience: ["producer"],
    items: [
      { key: "home", labelKey: "nav.producerPanel.home", path: "/producer/panel" },
      { key: "products", labelKey: "nav.producerPanel.products", path: "/producer/panel/products", prefix: true },
      { key: "inquiries", labelKey: "nav.producerPanel.inquiries", path: "/producer/panel/inquiries", prefix: true },
    ],
  },
];

interface SiteHeaderMenuNavProps {
  locale: string;
  role: Role | null;
  onNavigate: () => void;
}

export function SiteHeaderMenuNav({ locale, role, onNavigate }: SiteHeaderMenuNavProps) {
  const t = useTranslations("SiteHeader");
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const audience = role ?? "anonymous";

  function isActive(item: MenuItem) {
    if (item.hash) return false;
    const target = `/${locale}${item.path}`;
    const onPath = item.prefix
      ? pathname === target || pathname.startsWith(`${target}/`)
      : pathname === target;
    if (!onPath) return false;
    if (item.family) return (searchParams.get("family") ?? DEFAULT_FAMILY) === item.family;
    return true;
  }

  function hrefFor(item: MenuItem) {
    const query = item.family ? `?family=${item.family}` : "";
    const hash = item.hash ? `#${item.hash}` : "";
    return `/${locale}${item.path}${query}${hash}`;
  }

  const visible = (entry: { audience?: Array<Role | "anonymous"> }) => !entry.audience || entry.audience.includes(audience);
  const groups = GROUPS.filter(visible).map((group) => ({ ...group, items: group.items.filter(visible) }));

  return (
    <nav aria-label={t("mainNav")} className="flex flex-col gap-brand-4">
      {groups.map((group) => (
        <div key={group.key}>
          {group.titleKey ? (
            <h2 className="mb-brand-1 text-body font-semibold text-brand-v5-muted">{t(group.titleKey)}</h2>
          ) : null}
          <ul className="flex flex-col">
            {group.items.map((item) => {
              const active = isActive(item);
              const Icon = item.icon;
              const tone = active
                ? "text-brand-v5-amber-strong"
                : group.muted
                  ? "text-brand-v5-muted hover:text-brand-v5-amber-strong"
                  : "text-brand-v5-ink hover:text-brand-v5-amber-strong";
              return (
                <li key={item.key}>
                  <Link
                    href={hrefFor(item)}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    data-request-cta={item.requestCta ? "menu" : undefined}
                    className={`focus-ring flex min-h-11 items-center gap-brand-1 rounded-data text-body font-medium ${tone}`}
                  >
                    {Icon && <Icon className="size-4 shrink-0" aria-hidden="true" />}
                    <span className="min-w-0 break-words">{t(item.labelKey)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
