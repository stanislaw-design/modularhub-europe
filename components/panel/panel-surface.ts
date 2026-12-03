// Spec 0088: tokeny kolorów trzech paneli w jednym miejscu. Producent i admin to paleta v3
// (theme-producer, theme-internal), inwestor to v5 (theme-klient). Licznik to pomarańczowe tło
// z przypiętym czarnym tekstem (kontrast AA w obu motywach), kropka to kolor statusu „blocked”,
// który ma własną wartość w ciemnym motywie.
export type PanelSurface = "producer" | "client" | "internal";

export interface PanelSurfaceClasses {
  text: string;
  muted: string;
  border: string;
  hover: string;
  panel: string;
  current: string;
  idle: string;
  badge: string;
  avatar: string;
  backdrop: string;
  focusItem: string;
}

const V3: PanelSurfaceClasses = {
  text: "text-brand-foundation-navy",
  muted: "text-brand-technical-graphite",
  border: "border-brand-steel",
  hover: "hover:bg-brand-steel/30 hover:text-brand-foundation-navy",
  panel: "bg-brand-warm-white",
  current: "bg-brand-passage-blue/10 text-brand-foundation-navy",
  idle: "text-brand-technical-graphite hover:bg-brand-steel/30 hover:text-brand-foundation-navy",
  badge: "bg-brand-passage-blue text-brand-action-foreground",
  avatar: "bg-brand-foundation-navy text-brand-warm-white",
  backdrop: "bg-brand-foundation-navy/40",
  focusItem: "data-[focus]:bg-brand-steel/30",
};

const V5: PanelSurfaceClasses = {
  text: "text-brand-v5-ink",
  muted: "text-brand-v5-muted",
  border: "border-brand-v5-line",
  hover: "hover:bg-brand-v5-line/30 hover:text-brand-v5-ink",
  panel: "bg-brand-v5-surface",
  current: "bg-brand-v5-amber-strong/10 font-semibold text-brand-v5-ink",
  idle: "text-brand-v5-muted hover:bg-brand-v5-line/30 hover:text-brand-v5-ink",
  badge: "bg-brand-v5-amber text-brand-v5-amber-foreground",
  avatar: "bg-brand-v5-ink text-brand-v5-surface",
  backdrop: "bg-brand-v5-night/40",
  focusItem: "data-[focus]:bg-brand-v5-line/30",
};

export function surfaceClasses(surface: PanelSurface): PanelSurfaceClasses {
  return surface === "client" ? V5 : V3;
}

// Kropka stanu wymagającego działania (AC-8): zawsze z aria-label, nigdy sam kolor.
export const ATTENTION_DOT = "inline-block size-2.5 shrink-0 rounded-full bg-status-blocked";

// Pierwsza litera do kwadratu z inicjałem (AC-1).
export function initialOf(label: string): string {
  const first = label.trim().charAt(0);
  return first ? first.toLocaleUpperCase() : "?";
}
