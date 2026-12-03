// Filtry strony kategorii /sauna (spec 0068 AC-7 do AC-10). Ten sam wzorzec co
// lib/results-filters.ts: każde pole czyszczone osobno, zła wartość odrzucana po
// cichu (nigdy błąd), stan wyłącznie w URL. Osobny plik, bo filtry saun nie mogą
// przeciekać do ResultsFilter i parseResultsSearchParams (Key invariants).
// Spec 0090 AC-12: zostaje tylko filtr wielkości (liczba miejsc); stare parametry
// ceny, producenta i sortowania w adresie są ignorowane.

export const SAUNA_SEATING_THRESHOLDS = [2, 4, 6, 8] as const;
export type SaunaSeatingThreshold = (typeof SAUNA_SEATING_THRESHOLDS)[number];

export interface SaunaFilter {
  seatingMin?: SaunaSeatingThreshold;
}

function parseThreshold<T extends number>(raw: string | string[] | undefined, valid: readonly T[]): T | undefined {
  if (typeof raw !== "string") return undefined;
  const value = Number(raw);
  return (valid as readonly number[]).includes(value) ? (value as T) : undefined;
}

export function parseSaunaSearchParams(searchParams: Record<string, string | string[] | undefined>): SaunaFilter {
  return { seatingMin: parseThreshold(searchParams.seatingMin, SAUNA_SEATING_THRESHOLDS) };
}

export function hasActiveSaunaFilter(filter: SaunaFilter): boolean {
  return filter.seatingMin !== undefined;
}

// Jedno miejsce serializacji filtra do /{locale}/sauna?...
export function buildSaunaHref(locale: string, filter: SaunaFilter = {}): string {
  const params = new URLSearchParams();
  if (filter.seatingMin !== undefined) params.set("seatingMin", String(filter.seatingMin));
  const query = params.toString();
  return query ? `/${locale}/sauna?${query}` : `/${locale}/sauna`;
}
