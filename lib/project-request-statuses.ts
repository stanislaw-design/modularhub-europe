// Spec 0094 AC-2: jedyne miejsce z listami statusów zapytania, które widzi producent i które
// są aktywne dla inwestora. Zapytanie `pending_review` czeka na zatwierdzenie admina i nie może
// trafić na żadną listę producenta. Dodanie go do PRODUCER_VISIBLE_STATUSES jest błędem; test
// strukturalny (project-request-statuses.test.ts) zawodzi na każdej innej literalnej liście.

export const PRODUCER_VISIBLE_STATUSES = ["open", "quoted", "published"] as const;

export const OWNER_ACTIVE_STATUSES = ["open", "quoted", "published", "pending_review"] as const;

export type ProducerVisibleStatus = (typeof PRODUCER_VISIBLE_STATUSES)[number];
export type OwnerActiveStatus = (typeof OWNER_ACTIVE_STATUSES)[number];

// Te same listy jako fragment SQL, dla surowych zapytań: `IN ('open', 'quoted', ...)`.
function sqlList(statuses: readonly string[]): string {
  return `(${statuses.map((status) => `'${status}'`).join(", ")})`;
}

export const PRODUCER_VISIBLE_STATUSES_SQL_LIST = sqlList(PRODUCER_VISIBLE_STATUSES);
export const OWNER_ACTIVE_STATUSES_SQL_LIST = sqlList(OWNER_ACTIVE_STATUSES);

// Spec 0094 AC-8, AC-10: termin ofert liczony od zatwierdzenia i granice notatki odrzucenia.
export const REVIEW_DEADLINE_DAYS = 14;
export const REVIEW_NOTE_MIN_LENGTH = 10;
export const REVIEW_NOTE_MAX_LENGTH = 1000;
