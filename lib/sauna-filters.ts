// Filtry strony kategorii /sauna (spec 0068 AC-7 do AC-10). Ten sam wzorzec co
// lib/results-filters.ts: każde pole czyszczone osobno, zła wartość odrzucana po
// cichu (nigdy błąd), stan wyłącznie w URL. Osobny plik, bo filtry saun nie mogą
// przeciekać do ResultsFilter i parseResultsSearchParams (Key invariants).
// Spec 0090 AC-22: bez filtra ceny; stare priceMin/priceMax w adresie są ignorowane.

export const SAUNA_SEATING_THRESHOLDS = [2, 4, 6, 8] as const;
export type SaunaSeatingThreshold = (typeof SAUNA_SEATING_THRESHOLDS)[number];

export const SAUNA_SORT_OPTIONS = ["price-asc", "price-desc"] as const;
export type SaunaSortOption = (typeof SAUNA_SORT_OPTIONS)[number];

export interface SaunaFilter {
  seatingMin?: SaunaSeatingThreshold;
  /** Id producenta (uuid, bo kolumna product.producer_id jest typu uuid). */
  producer?: string;
  sort?: SaunaSortOption;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseThreshold<T extends number>(raw: string | string[] | undefined, valid: readonly T[]): T | undefined {
  if (typeof raw !== "string") return undefined;
  const value = Number(raw);
  return (valid as readonly number[]).includes(value) ? (value as T) : undefined;
}

export function parseSaunaSearchParams(searchParams: Record<string, string | string[] | undefined>): SaunaFilter {
  const seatingMin = parseThreshold(searchParams.seatingMin, SAUNA_SEATING_THRESHOLDS);


  const rawProducer = searchParams.producer;
  const producer = typeof rawProducer === "string" && UUID_PATTERN.test(rawProducer) ? rawProducer : undefined;

  const rawSort = searchParams.sort;
  const sort =
    typeof rawSort === "string" && (SAUNA_SORT_OPTIONS as readonly string[]).includes(rawSort)
      ? (rawSort as SaunaSortOption)
      : undefined;

  return { seatingMin, producer, sort };
}

export function hasActiveSaunaFilter(filter: SaunaFilter): boolean {
  return (
    filter.seatingMin !== undefined ||
    filter.producer !== undefined ||
    filter.sort !== undefined
  );
}

// Jedno miejsce serializacji filtra do /{locale}/sauna?..., dla każdego linku
// chipa, który musi zachować resztę filtra przy zmianie jednego wymiaru.
export function buildSaunaHref(locale: string, filter: SaunaFilter = {}): string {
  const params = new URLSearchParams();
  if (filter.seatingMin !== undefined) params.set("seatingMin", String(filter.seatingMin));
  if (filter.producer !== undefined) params.set("producer", filter.producer);
  if (filter.sort !== undefined) params.set("sort", filter.sort);
  const query = params.toString();
  return query ? `/${locale}/sauna?${query}` : `/${locale}/sauna`;
}
