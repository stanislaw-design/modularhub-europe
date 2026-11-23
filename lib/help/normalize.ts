// Spec 0091 AC-3: porównanie w wyszukiwarce Pomocy nie zależy od wielkości liter ani polskich
// znaków. NFD rozkłada „ó” na „o” + znak łączący, który usuwamy; „ł” nie rozkłada się w NFD,
// więc zamieniamy go jawnie. Wspólne dla indeksu (serwer) i wpisanej frazy (przeglądarka).
export function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ł/g, "l")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Kilka słów oznacza, że każde musi wystąpić (AC-3). Pusta fraza pasuje do wszystkiego.
export function matchesQuery(normalizedText: string, query: string): boolean {
  const words = normalizeSearchText(query).split(" ").filter(Boolean);
  return words.every((word) => normalizedText.includes(word));
}
