// Spec 0087: stałe i reguły zgłoszeń problemów, wspólne dla akcji serwerowych, formularza w
// przeglądarce i ekranu admina. Bez importów serwerowych.

export const SUPPORT_CATEGORIES = [
  "login",
  "products",
  "orders_offers",
  "profile_verification",
  "inquiries",
  "offers_comparison",
  "company_verification",
  "files",
  "other",
] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export type SupportActorKind = "producer" | "client" | "guest";

// Dozwolony podzbiór kategorii per rola (spec 0087 Data model). Kolejność = kolejność na liście.
export const CATEGORIES_BY_ACTOR: Record<SupportActorKind, readonly SupportCategory[]> = {
  producer: ["login", "products", "orders_offers", "profile_verification", "files", "other"],
  client: ["login", "inquiries", "offers_comparison", "company_verification", "files", "other"],
  guest: ["login", "other"],
};

export const SUPPORT_STATUSES = ["new", "in_progress", "resolved"] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];

export const SUPPORT_LOCALES = ["pl", "en", "de", "nl"] as const;
export type SupportLocale = (typeof SUPPORT_LOCALES)[number];

export const DESCRIPTION_MIN = 10;
export const DESCRIPTION_MAX = 4000;
export const PAGE_PATH_MAX = 500;
export const ERROR_ID_MAX = 100;
export const USER_AGENT_MAX = 500;

// Zrzuty ekranu (AC-17, AC-20).
export const SCREENSHOT_MAX_COUNT = 3;
export const SCREENSHOT_MAX_BYTES = 5 * 1024 * 1024;
export const SCREENSHOT_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type ScreenshotMimeType = (typeof SCREENSHOT_MIME_TYPES)[number];
// Okno na dołączenie zrzutów od utworzenia zgłoszenia.
export const SCREENSHOT_WINDOW_MS = 60 * 60 * 1000;
export const SCREENSHOT_URL_TTL_SECONDS = 10 * 60;

// Limity zgłoszeń na godzinę (AC-21).
export const RATE_LIMITS = {
  guestPerEmail: 3,
  guestPerIp: 10,
  guestTotal: 30,
  userPerAccount: 10,
} as const;

export type CreateSupportTicketErrorCode = "invalid" | "rate_limited" | "generic";
export type SupportAttachmentErrorCode =
  | "no_access"
  | "too_large"
  | "invalid_type"
  | "limit_count"
  | "expired"
  | "not_uploaded"
  | "file_rejected"
  | "storage_failed"
  | "generic";

// Numer dla ludzi: `ZG-` i pierwsze 8 znaków identyfikatora wielkimi literami.
export function supportReference(id: string): string {
  return `ZG-${id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

export function isSupportCategory(value: unknown): value is SupportCategory {
  return typeof value === "string" && (SUPPORT_CATEGORIES as readonly string[]).includes(value);
}

export function isSupportStatus(value: unknown): value is SupportStatus {
  return typeof value === "string" && (SUPPORT_STATUSES as readonly string[]).includes(value);
}

// Link do Pomocy danej roli z bieżącą ścieżką (AC-18, AC-23). `errorId` tylko wtedy, gdy jest.
export function helpHref(
  locale: string,
  role: "producer" | "client" | "public",
  from?: string,
  errorId?: string,
): string {
  const base =
    role === "producer" ? `/${locale}/producer/panel/help` : role === "client" ? `/${locale}/panel/help` : `/${locale}/help`;
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (errorId) params.set("errorId", errorId);
  const query = params.toString();
  return `${base}${query ? `?${query}` : ""}#report`;
}
