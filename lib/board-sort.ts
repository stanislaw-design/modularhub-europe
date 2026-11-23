// Sortowanie listy ModularProjects (parametr `sort` w adresie). Osobny moduł bez importów bazy,
// bo czyta go też komponent kliencki z filtrami.
export const BOARD_SORTS = ["newest", "oldest", "deadline-soon", "deadline-late"] as const;
export type BoardSort = (typeof BOARD_SORTS)[number];
export const DEFAULT_BOARD_SORT: BoardSort = "newest";

export function parseBoardSort(value: string | null | undefined): BoardSort {
  return BOARD_SORTS.find((sort) => sort === value) ?? DEFAULT_BOARD_SORT;
}
