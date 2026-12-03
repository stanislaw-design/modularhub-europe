import { z } from "zod";

// Spec 0093 AC-16, AC-17: „Zakres i teren” całej inwestycji. Jeden dokument jsonb w
// project_request_group.site_scope i kopia w każdym project_request.site_scope. Bez importów
// serwerowych: kreator w przeglądarce i akcja serwera używają tego samego schematu.

export const SITE_OFFER_INCLUDES = ["transport", "assembly", "foundations", "utilities-connection"] as const;
export const SITE_ACCESS = ["crane-ok", "difficult", "unknown"] as const;
export const SITE_UTILITIES = ["electricity", "water", "sewage"] as const;

export type SiteOfferInclude = (typeof SITE_OFFER_INCLUDES)[number];
export type SiteAccess = (typeof SITE_ACCESS)[number];
export type SiteUtility = (typeof SITE_UTILITIES)[number];

export interface SiteScope {
  offerIncludes?: SiteOfferInclude[];
  access?: SiteAccess;
  // „nie wiem” wyłącza pozostałe, więc to albo lista, albo sam znacznik.
  utilities?: SiteUtility[] | "unknown";
}

// Lista bez powtórzeń; pusta lista znaczy to samo co brak klucza („bez preferencji”).
function uniqueList<T extends readonly [string, ...string[]]>(values: T) {
  return z
    .array(z.enum(values))
    .max(values.length)
    .transform((list) => {
      const unique = [...new Set(list)];
      return unique.length ? unique : undefined;
    });
}

// Wejście z przeglądarki i odczyt z bazy. Wynik bez żadnej wartości to null (AC-17: wiersz pusty
// zapisuje NULL), więc dokument w bazie nigdy nie jest pustym obiektem.
export const siteScopeSchema = z
  .object({
    offerIncludes: uniqueList(SITE_OFFER_INCLUDES).optional(),
    access: z.enum(SITE_ACCESS).optional(),
    utilities: z.union([z.literal("unknown"), uniqueList(SITE_UTILITIES)]).optional(),
  })
  .transform((value): SiteScope | null => {
    const result: SiteScope = {};
    if (value.offerIncludes) result.offerIncludes = value.offerIncludes;
    if (value.access) result.access = value.access;
    if (value.utilities) result.utilities = value.utilities;
    return Object.keys(result).length ? result : null;
  });

export type SiteScopeInput = z.input<typeof siteScopeSchema>;

// --- kreator: czyste zmiany wiersza -----------------------------------------------------------

function withoutEmpty(scope: SiteScope): SiteScope {
  const next: SiteScope = {};
  if (scope.offerIncludes?.length) next.offerIncludes = scope.offerIncludes;
  if (scope.access) next.access = scope.access;
  if (scope.utilities === "unknown" || scope.utilities?.length) next.utilities = scope.utilities;
  return next;
}

// Kolejność w zapisie zawsze jak w stałej, bez względu na kolejność klikania.
function toggleIn<T extends string>(order: readonly T[], list: readonly T[] | undefined, value: T): T[] {
  const set = new Set(list ?? []);
  if (set.has(value)) set.delete(value);
  else set.add(value);
  return order.filter((one) => set.has(one));
}

export function toggleOfferInclude(scope: SiteScope, value: SiteOfferInclude): SiteScope {
  return withoutEmpty({ ...scope, offerIncludes: toggleIn(SITE_OFFER_INCLUDES, scope.offerIncludes, value) });
}

// Ponowne kliknięcie wybranego dojazdu wraca do „bez preferencji”.
export function setAccess(scope: SiteScope, value: SiteAccess): SiteScope {
  return withoutEmpty({ ...scope, access: scope.access === value ? undefined : value });
}

// AC-16: „nie wiem” wyłącza prąd, wodę i kanalizację; wybranie któregoś z nich wyłącza „nie wiem”.
export function toggleUtility(scope: SiteScope, value: SiteUtility | "unknown"): SiteScope {
  if (value === "unknown") {
    return withoutEmpty({ ...scope, utilities: scope.utilities === "unknown" ? undefined : "unknown" });
  }
  const current = scope.utilities === "unknown" ? [] : scope.utilities;
  return withoutEmpty({ ...scope, utilities: toggleIn(SITE_UTILITIES, current, value) });
}

export function isSiteScopeEmpty(scope: SiteScope): boolean {
  return Object.keys(withoutEmpty(scope)).length === 0;
}

// AC-26 (kawałek 4): odczyt z bazy zawsze przez safeParse. `ok: false` znaczy zepsuty dokument
// (widok go pomija, wołający zgłasza błąd do Sentry); `value: null` to brak danych.
export function parseStoredSiteScope(raw: unknown): { ok: true; value: SiteScope | null } | { ok: false } {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  const parsed = siteScopeSchema.safeParse(raw);
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false };
}
