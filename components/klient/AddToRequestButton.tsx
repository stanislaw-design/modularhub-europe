"use client";

import { Check, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { trackClientEvent, type InspirationSource } from "@/lib/observability/analytics-client";
import { addCartItem, removeCartItem, type CartItem } from "@/lib/request-cart";
import { useHydrated, useRequestCart } from "./useRequestCart";

export const REQUEST_CART_FULL_EVENT = "mh:request-cart-full";

interface AddToRequestButtonProps {
  item: CartItem;
  // card: pigułka na zdjęciu karty ściany; product: główna akcja strony produktu;
  // compact: przycisk w dolnym pasku strony produktu na telefonie.
  variant?: "card" | "product" | "compact";
  source?: InspirationSource;
  className?: string;
}

// Spec 0092 AC-2, AC-3: dodaje model do koszyka bez zmiany strony, ponowne kliknięcie usuwa.
// Do hydracji przycisk jest w stanie neutralnym („Dodaj”), żeby „W zapytaniu” nie mignęło źle.
export function AddToRequestButton({ item, variant = "card", source = "card", className = "" }: AddToRequestButtonProps) {
  const t = useTranslations("RequestCart");
  const cart = useRequestCart();
  const hydrated = useHydrated();
  const inCart = hydrated && cart.items.some((existing) => existing.key === item.key);

  function toggle() {
    if (inCart) {
      removeCartItem(item.key);
      trackClientEvent({ name: "inspiration_removed", properties: { family: item.family, source } });
      return;
    }
    const result = addCartItem(item);
    if (result === "full") {
      window.dispatchEvent(new Event(REQUEST_CART_FULL_EVENT));
      return;
    }
    if (result === "added") trackClientEvent({ name: "inspiration_added", properties: { family: item.family, source } });
  }

  const ariaLabel = inCart ? t("removeAria", { name: item.name }) : t("addAria", { name: item.name });
  const Icon = inCart ? Check : Plus;

  if (variant === "card") {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-pressed={inCart}
        aria-label={ariaLabel}
        data-add-to-request={item.key}
        className={`focus-ring absolute top-brand-2 right-brand-2 z-10 inline-flex items-center gap-1.5 rounded-v5-pill py-1.5 pr-3.5 pl-2.5 text-data font-semibold shadow-md transition-colors duration-150 ease-out ${
          inCart
            ? "bg-brand-v5-night text-brand-v5-paper hover:bg-brand-v5-night/85"
            : "bg-brand-v5-paper text-brand-v5-night hover:bg-brand-v5-amber"
        } ${className}`}
      >
        <Icon className="size-4" strokeWidth={2.5} aria-hidden="true" />
        {inCart ? t("inRequest") : t("addShort")}
      </button>
    );
  }

  const size = variant === "product" ? "h-12 px-brand-4 text-body-l" : "h-11 px-brand-3 text-body";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={inCart}
      aria-label={ariaLabel}
      data-add-to-request={item.key}
      className={`focus-ring inline-flex items-center justify-center gap-brand-1 rounded-v5-pill font-semibold transition-colors duration-150 ease-out ${size} ${
        inCart
          ? "border border-brand-v5-ink bg-brand-v5-surface text-brand-v5-ink hover:bg-brand-v5-line/40"
          : "bg-brand-v5-amber text-brand-v5-amber-foreground hover:bg-brand-v5-amber-strong"
      } ${className}`}
    >
      <Icon className="size-5" strokeWidth={2.5} aria-hidden="true" />
      {inCart ? t("inRequestRemovable") : t("addLong")}
    </button>
  );
}
