const DAY_MS = 86_400_000;

// Pełne dni od daty do teraz (wiek zapytania na pulpicie i liście zapytań producenta).
// Osobna funkcja, bo strony serwerowe nie wołają `Date.now` w samym renderze (reguła react-hooks/purity).
export function ageInDays(since: Date): number {
  return Math.max(0, Math.floor((Date.now() - since.getTime()) / DAY_MS));
}

// Spec 0089 AC-3, AC-7: pełne dni od teraz do terminu (odwrotny kierunek ageInDays).
// 0 znaczy „dziś” albo „już minął”: termin po czasie odróżnia isPast.
export function daysUntil(until: Date): number {
  return Math.max(0, Math.floor((until.getTime() - Date.now()) / DAY_MS));
}

// Czy termin już minął (daysUntil zwraca wtedy 0, więc sam nie odróżni „dziś” od „po terminie”).
export function isPast(date: Date): boolean {
  return date.getTime() < Date.now();
}
