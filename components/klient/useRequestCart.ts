"use client";

import { useSyncExternalStore } from "react";
import { getRequestCart, getServerRequestCart, subscribeRequestCart, type RequestCart } from "@/lib/request-cart";

// Spec 0092: jeden stan koszyka dla przycisków, paska i kreatora. Serwer i pierwszy render w
// przeglądarce widzą pusty koszyk (bez błędu hydracji), prawdziwy koszyk wchodzi zaraz po nim.
export function useRequestCart(): RequestCart {
  return useSyncExternalStore(subscribeRequestCart, getRequestCart, getServerRequestCart);
}

const subscribeNothing = () => () => {};

// true dopiero po hydracji: przycisk i pasek do tej chwili renderują się w stanie neutralnym.
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
}
