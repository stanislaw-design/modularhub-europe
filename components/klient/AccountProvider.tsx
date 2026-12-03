"use client";

import { useMemo, type ReactNode } from "react";
import {
  AccountContext,
  useAccountSessionState,
  type AccountContextValue,
} from "@/components/klient/useAccountSession";

// Spec 0078 AC-5: jedyne miejsce, które w przeglądarce ustala konto dla strony
// publicznej (jedno żądanie sesji dla nagłówka i formularzy). Spec 0090 AC-18: ulubione
// zniknęły ze strony, więc nie pobieramy ich już przy każdej wizycie; `favoriteIds`
// zostaje puste do kroku porządkowego, który usunie stary kod ulubionych.
export function AccountProvider({ children }: { children: ReactNode }) {
  const account = useAccountSessionState();
  const value = useMemo<AccountContextValue>(() => ({ account, favoriteIds: null }), [account]);

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}
