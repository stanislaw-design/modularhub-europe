"use client";

import { ArrowRight, Info, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { usedPositions } from "@/lib/request-cart";
import { REQUEST_CART_FULL_EVENT } from "./AddToRequestButton";
import { useBottomBarLeadingNode } from "./BottomBarSlot";
import { InspirationThumbnail } from "./InspirationThumbnail";
import { useHydrated, useRequestCart } from "./useRequestCart";

// Strony bez paska: kreator (pasek prowadziłby do siebie) i trasy poza częścią publiczną.
const HIDDEN_SEGMENTS = ["project-request"];

// Spec 0092 AC-5: stały pasek „Twoje zapytanie” od pierwszej inspiracji. Jeden pasek: przycisk
// strony (filtry ściany, „Dodaj” na stronie produktu) po lewej, koszyk po prawej. Pusty koszyk
// albo stan przed hydracją: brak paska, strona rysuje swój dzisiejszy przycisk.
export function RequestCartBar() {
  const t = useTranslations("RequestCart");
  const tOptions = useTranslations("ProjectOptions");
  const locale = useLocale();
  const pathname = usePathname() ?? "";
  const cart = useRequestCart();
  const hydrated = useHydrated();
  const leading = useBottomBarLeadingNode();
  const [fullNotice, setFullNotice] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onFull = () => {
      setFullNotice(true);
      clearTimeout(timer);
      timer = setTimeout(() => setFullNotice(false), 8000);
    };
    window.addEventListener(REQUEST_CART_FULL_EVENT, onFull);
    return () => {
      window.removeEventListener(REQUEST_CART_FULL_EVENT, onFull);
      clearTimeout(timer);
    };
  }, []);

  const segments = pathname.split("/").filter(Boolean);
  const hiddenHere = segments.some((segment) => HIDDEN_SEGMENTS.includes(segment));
  const positions = usedPositions(cart);
  if (!hydrated || hiddenHere || positions === 0) return null;

  const inspirationCount = cart.items.length;
  const label =
    inspirationCount > 0 ? t("barInspirations", { count: inspirationCount }) : t("barPositions", { count: positions });
  const shortLabel =
    inspirationCount > 0 ? t("barInspirationsShort", { count: inspirationCount }) : t("barPositionsShort", { count: positions });
  const familyCounts = new Map<string, number>();
  for (const item of cart.items) familyCounts.set(item.family, (familyCounts.get(item.family) ?? 0) + 1);
  const breakdown = [...familyCounts.entries()].map(([family, count]) => `${tOptions(`family.${family}`)} ${count}`).join(" · ");
  const thumbs = cart.items.slice(0, 3);
  const wizardHref = `/${locale}/project-request`;

  return (
    <>
      {/* Miejsce pod paskiem, żeby stopka nie chowała się pod nim. */}
      <div aria-hidden="true" className="h-24" />
      {fullNotice && (
        <div
          role="status"
          className="fixed inset-x-0 bottom-28 z-40 mx-auto flex w-[min(34rem,calc(100%-2rem))] items-start gap-brand-2 rounded-v5-card bg-brand-v5-night p-brand-3 text-body text-brand-v5-paper shadow-xl"
        >
          <Info className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <p className="flex-1">
            {t("fullNotice", { max: 10 })}{" "}
            <Link href={wizardHref} className="focus-ring font-semibold text-brand-v5-amber underline underline-offset-2">
              {t("fullNoticeLink")}
            </Link>
          </p>
          <button
            type="button"
            onClick={() => setFullNotice(false)}
            aria-label={t("closeNotice")}
            className="focus-ring -m-1 rounded-data p-1 opacity-80 hover:opacity-100"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
      <div
        role="region"
        aria-label={t("barRegion")}
        data-testid="request-cart-bar"
        className="request-cart-bar fixed inset-x-0 bottom-0 z-40 border-t border-brand-v5-line bg-brand-v5-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.18)]"
      >
        <div className="mx-auto flex min-h-[4.75rem] max-w-brand-max items-center gap-brand-3 px-[6%] py-brand-2">
          {leading && <div className="shrink-0 empty:hidden">{leading}</div>}
          {thumbs.length > 0 && (
            <div className="hidden shrink-0 items-center sm:flex" aria-hidden="true">
              {thumbs.map((item, index) => (
                <span
                  key={item.key}
                  className={`relative flex size-11 overflow-hidden rounded-[10px] border-2 border-brand-v5-surface bg-brand-v5-line/50 text-brand-v5-muted shadow-sm ${
                    index > 0 ? "-ml-3" : ""
                  }`}
                >
                  <InspirationThumbnail src={item.imageUrl ?? null} className="size-full rounded-none" />
                </span>
              ))}
              {cart.items.length > 3 && (
                <span className="-ml-3 flex size-11 items-center justify-center rounded-[10px] border-2 border-brand-v5-surface bg-brand-v5-line text-label font-bold text-brand-v5-ink tabular-nums">
                  +{cart.items.length - 3}
                </span>
              )}
            </div>
          )}
          <div className="flex min-w-0 flex-col">
            <strong key={positions} aria-live="polite" className="request-cart-count text-body font-semibold text-brand-v5-ink tabular-nums">
              <span className="sm:hidden">{shortLabel}</span>
              <span className="hidden sm:inline">{label}</span>
            </strong>
            {breakdown && <span className="hidden truncate text-data text-brand-v5-muted sm:block">{breakdown}</span>}
          </div>
          <Link
            href={wizardHref}
            data-request-cta="cart_bar"
            className="focus-ring ml-auto inline-flex h-12 shrink-0 items-center gap-brand-1 rounded-v5-pill bg-brand-v5-amber px-brand-3 text-body font-semibold text-brand-v5-amber-foreground transition-colors hover:bg-brand-v5-amber-strong sm:px-brand-4"
          >
            <span className="md:hidden">{t("next")}</span>
            <span className="hidden md:inline">{t("nextLong")}</span>
            <ArrowRight className="size-5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </>
  );
}
