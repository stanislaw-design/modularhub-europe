// Spec 0090 AC-14: adresy wyłączonej ścieżki klienta indywidualnego przekierowują na stałe
// (308) na nowy cel w tym samym języku, a parametry starego adresu są odrzucane (proxy.ts).
// Kolejność ma znaczenie: pierwszy pasujący prefiks wygrywa, a `null` znaczy "zostaw bez
// zmian"; `/inquiry/claim` musi być sprawdzone przed `/inquiry`, bo ma inny cel.
// Cel "" to strona główna języka. Adres dostaje wpis w tym samym kawałku, w którym znika
// ostatni link do niego (spec 0090 Build plan); test lib/retired-route-links.test.ts
// pilnuje, żeby żaden link w części publicznej i panelu inwestora nie prowadził pod adres
// z tej listy.
export const RETIRED_ROUTES: readonly [prefix: string, target: string | null][] = [
  ["inquiry/claim", "panel/quotes"],
  ["inquiry", "project-request"],
  // Kawałek 2: porównanie i ulubione.
  ["compare", "results"],
  ["panel/favorites", "panel/quotes"],
  // Kawałek 4: lista producentów i ich profile (nazwa producenta bez linku od kawałka 2)
  // oraz dawna lista zweryfikowanych producentów.
  ["producers", ""],
  ["verified-manufacturers", "results"],
  // Kawałek 5: sprawy doradcze w panelu, realizacja i analiza działki. Linki z dawnych maili
  // (sprawy, gość) trafiają na listę zapytań inwestora, która i tak wymaga sesji.
  ["panel/inquiries", "panel/quotes"],
  ["fulfillment", "panel/quotes"],
  ["plot", ""],
];

// Ścieżka bez prefiksu języka, np. "inquiry/sent". Zwraca cel albo null, gdy adres żyje.
export function retiredRouteTarget(restPath: string): string | null {
  for (const [prefix, target] of RETIRED_ROUTES) {
    if (restPath === prefix || restPath.startsWith(`${prefix}/`)) return target;
  }
  return null;
}
