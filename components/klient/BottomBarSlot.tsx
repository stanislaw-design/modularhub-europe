"use client";

import { createContext, useContext, useEffect, useState, type DependencyList, type ReactNode } from "react";

// Spec 0092 AC-5: na dole ekranu zawsze najwyżej jeden przypięty pasek. Strona, która ma własny
// przycisk na dole (filtry ściany, „Dodaj” na stronie produktu), przy niepustym koszyku nie rysuje
// swojego paska, tylko oddaje przycisk do tego slotu, a RequestCartBar rysuje go po lewej.
interface BottomBarSlotValue {
  leading: ReactNode;
  setLeading: (node: ReactNode) => void;
}

const BottomBarSlotContext = createContext<BottomBarSlotValue | null>(null);

export function BottomBarSlotProvider({ children }: { children: ReactNode }) {
  const [leading, setLeading] = useState<ReactNode>(null);
  return <BottomBarSlotContext.Provider value={{ leading, setLeading }}>{children}</BottomBarSlotContext.Provider>;
}

export function useBottomBarLeadingNode(): ReactNode {
  return useContext(BottomBarSlotContext)?.leading ?? null;
}

// Rejestruje przycisk, gdy `active`, i wyrejestrowuje przy odmontowaniu. `deps` to proste wartości,
// od których zależy wygląd przycisku (węzeł Reacta jest nowy przy każdym renderze).
export function useBottomBarLeading(node: ReactNode, active: boolean, deps: DependencyList) {
  const setLeading = useContext(BottomBarSlotContext)?.setLeading;
  useEffect(() => {
    if (!setLeading || !active) return;
    setLeading(node);
    return () => setLeading(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setLeading, active, ...deps]);
}
