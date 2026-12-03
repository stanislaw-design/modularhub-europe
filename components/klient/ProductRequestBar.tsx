"use client";

import { usedPositions, type CartItem } from "@/lib/request-cart";
import { AddToRequestButton } from "./AddToRequestButton";
import { useBottomBarLeading } from "./BottomBarSlot";
import { useHydrated, useRequestCart } from "./useRequestCart";

interface ProductRequestBarProps {
  item: CartItem;
}

// Dolny pasek strony produktu na telefonie (spec 0090 AC-7, spec 0092 AC-2, AC-5): nazwa modelu i
// „Dodaj do zapytania”. Przy niepustym koszyku przycisk przechodzi do paska koszyka, więc na dole
// zostaje jeden pasek. Desktop ma przycisk w panelu po prawej.
export function ProductRequestBar({ item }: ProductRequestBarProps) {
  const cart = useRequestCart();
  const hydrated = useHydrated();
  const cartActive = hydrated && usedPositions(cart) > 0;

  useBottomBarLeading(
    <AddToRequestButton item={item} variant="compact" source="product" className="lg:hidden" />,
    cartActive,
    [item.key],
  );

  if (cartActive) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-brand-2 border-t-2 border-brand-v5-ink bg-brand-v5-surface px-brand-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-brand-3 lg:hidden">
      <span className="min-w-0 truncate font-mono text-body-l font-semibold text-brand-v5-ink max-[420px]:hidden">{item.name}</span>
      <AddToRequestButton item={item} variant="compact" source="product" className="shrink-0 max-[420px]:w-full" />
    </div>
  );
}
