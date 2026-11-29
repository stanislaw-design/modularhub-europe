import type { ProductFamily, SpaSubcategory } from "@/lib/data/types";

// Grupa, do której może należeć rodzina produktu w wyszukiwaniu (spec 0035):
// "dom" jest zarówno prawdziwą rodziną, jak i jednoelementową grupą samą w
// sobie; "wiecej-niz-dom" grupuje pod jednym przełącznikiem hero/wyników
// każdą rodzinę "stylu życia" (dziś spa-modulowe i kontenery-modulowe, spec 0039).
export type ProductFamilyGroup = "dom" | "wiecej-niz-dom";

// Jedyne źródło prawdy o tym, jakie rodziny należą do której grupy (spec 0035
// AC-4): dodanie kolejnej rodziny do "Więcej niż dom" w przyszłości to jedna
// linijka tutaj, nie osobna zmiana w SearchCard.tsx, FamilyTabs.tsx i
// lib/results-filters.ts każdym z osobna.
export const FAMILY_GROUPS: Record<ProductFamilyGroup, ProductFamily[]> = {
  dom: ["dom"],
  "wiecej-niz-dom": ["spa-modulowe", "kontenery-modulowe", "outdoor-tv", "outdoor-kitchen"],
};

// Tymczasowo (2026-11-16, decyzja właściciela): Outdoor TV pokazujemy wyłącznie jako ofertę
// komercyjną na /commercial-displays. Katalog prywatny (telewizory ogrodowe, szafki z podnośnikiem)
// znika z wyników i nawigacji, a /results?family=outdoor-tv przekierowuje proxy.ts. Strony
// pojedynczych produktów (/outdoor-tv/[slug]) dalej działają pod bezpośrednim linkiem. Powrót do
// katalogu prywatnego: opróżnić HIDDEN_RESULT_FAMILIES i przywrócić linki z OUTDOOR_TV_PATH.
export const OUTDOOR_TV_PATH = "/commercial-displays";
export const HIDDEN_RESULT_FAMILIES: readonly ProductFamily[] = ["outdoor-tv"];

// Wartość, jaką może przyjąć parametr URL/filtra `family`: dowolna prawdziwa
// rodzina, albo sentinel grupy "wiecej-niz-dom" oznaczający widok łączony.
export type FamilyFilterValue = ProductFamily | "wiecej-niz-dom";

const GROUP_BY_FAMILY = new Map<ProductFamily, ProductFamilyGroup>(
  (Object.entries(FAMILY_GROUPS) as [ProductFamilyGroup, ProductFamily[]][]).flatMap(([group, families]) =>
    families.map((family) => [family, group] as const),
  ),
);

// Do której grupy należy dana wartość filtra, do podświetlania zakładek
// (FamilyTabs, SearchCard): prawdziwa rodzina rozwiązuje się do swojej grupy
// (spa-modulowe/kontenery-modulowe -> wiecej-niz-dom), sentinel rozwiązuje się do siebie.
export function resolveFamilyGroup(value: FamilyFilterValue): ProductFamilyGroup {
  if (value === "wiecej-niz-dom") return "wiecej-niz-dom";
  return GROUP_BY_FAMILY.get(value) ?? "dom";
}

// Każda prawdziwa rodzina, jaką reprezentuje wartość filtra (getProjects()'s
// WHERE ... IN, matchesResultsFilter): sentinel rozwija się do każdej rodziny
// swojej grupy, prawdziwa rodzina rozwija się do samej siebie.
export function resolveFamilies(value: FamilyFilterValue): ProductFamily[] {
  // Kopia, nie referencja (przedistniejący bug, ujawniony przy dodaniu trzeciej
  // rodziny do grupy): zwracanie FAMILY_GROUPS["wiecej-niz-dom"] wprost pozwalało
  // wywołującemu, który zmutuje wynik (np. push), trwale zepsuć współdzieloną mapę.
  if (value === "wiecej-niz-dom") {
    return FAMILY_GROUPS["wiecej-niz-dom"].filter((family) => !HIDDEN_RESULT_FAMILIES.includes(family));
  }
  return [value];
}

// Jedyne miejsce, które wie, pod jakim route'em żyje strona produktu danej
// rodziny (spec 0056 AC-5): outdoor-tv ma własną, katalogową stronę produktu
// (/outdoor-tv/[slug]), sauna (spa-modulowe/sauna, spec 0061 AC-3) ma swoją
// własną (/sauna/[slug]), każda inna rodzina/podkategoria używa strony domu
// (/project/[slug]). Każde miejsce budujące link do produktu (lista wyników,
// ulubione, porównywarka) przechodzi przez tę funkcję zamiast składać ścieżkę
// samemu, żeby dodanie kolejnej rodziny katalogowej w przyszłości było jedną
// zmianą tutaj, nie zmianą we wszystkich miejscach linkujących.
//
// slug wstawiany zamiast id, gdy produkt go ma (spec 0058 AC-6): czytelny
// adres wszędzie tam, gdzie jest dostępny, z id jako trwałym fallbackiem dla
// produktów bez jeszcze wyliczonego sluga (kreator w toku, bez nazwy).
//
// spaSubcategory (spec 0061 AC-3): opcjonalny w typach (reszta rodzin go nie
// ma), ale każde miejsce wywołujące tę funkcję dla produktu, który może być
// spa-modulowe, musi odczytać tę wartość wprost z rekordu produktu (nigdy jej
// nie zgadywać ani zostawiać pominiętej) — pominięcie po cichu linkuje saunę
// pod /project/... zamiast /sauna/..., bez błędu kompilacji ani wykonania.
export function resolveProductHref(
  family: ProductFamily,
  id: string,
  locale: string,
  slug?: string | null,
  spaSubcategory?: SpaSubcategory | null,
): string {
  return `/${locale}/${productSegment(family, spaSubcategory)}/${slug ?? id}`;
}

function productSegment(family: ProductFamily, spaSubcategory?: SpaSubcategory | null): string {
  if (family === "outdoor-tv") return "outdoor-tv";
  // Kuchnie ogrodowe (spec 0086): własna strona katalogowa /outdoor-kitchen/[slug].
  if (family === "outdoor-kitchen") return "outdoor-kitchen";
  if (family === "spa-modulowe" && spaSubcategory === "sauna") return "sauna";
  return "project";
}

// Czy producent sam zarządza produktami tej rodziny w panelu (spec 0086 AC-19). Kuchnie
// ogrodowe są tylko do prezentacji: dane wgrywa skrypt importu, a każda akcja serwera
// zmieniająca produkt producenta odmawia dla tej rodziny.
export function isProducerManagedFamily(family: ProductFamily): boolean {
  return family !== "outdoor-kitchen";
}

// Spec 0092 AC-1: strona ściany dla jednej rodziny (te same adresy co FamilyTabs bez metrażu),
// dokąd „Pokaż inspiracje” w kreatorze prowadzi po wyborze w „Co planujesz?”.
export function familyBrowsePath(locale: string, family: ProductFamily): string {
  if (family === "spa-modulowe") return `/${locale}/sauna`;
  if (family === "outdoor-tv") return `/${locale}${OUTDOOR_TV_PATH}`;
  if (family === "outdoor-kitchen") return `/${locale}/outdoor-kitchen`;
  if (family === "dom") return `/${locale}/results`;
  return `/${locale}/results?family=${family}`;
}

// Rodziny, które inwestor może wybrać w „Co planujesz?” i przy własnym projekcie (bez rodzin
// ukrytych na ścianie, dziś Outdoor TV).
export const PLANNABLE_FAMILIES: readonly ProductFamily[] = (["dom", ...FAMILY_GROUPS["wiecej-niz-dom"]] as ProductFamily[]).filter(
  (family) => !HIDDEN_RESULT_FAMILIES.includes(family),
);
