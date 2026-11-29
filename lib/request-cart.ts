import type { ProductFamily } from "@/lib/data/types";
import { siteScopeSchema, type SiteScope } from "@/lib/project-request-site-scope";
import { POSITION_KINDS, type PositionKind, type SpecValue, type SpecValues } from "@/lib/project-request-position-specs";

// Spec 0092 AC-3, AC-4: koszyk zapytania i szkic kreatora w pamięci przeglądarki. Wyjątek od
// zasady „stan w adresie” z AGENTS.md: koszyk to prywatny szkic inwestora, który musi przeżyć
// każdą nawigację i odświeżenie. Kontakt żyje osobno w sessionStorage (do zamknięcia karty).
// Każdy odczyt i zapis jest w try/catch: bez dostępu do localStorage koszyk działa w pamięci
// karty (sessionStorage, a gdy i tego nie ma, w zmiennej), a strona nie pokazuje błędu.

export const REQUEST_CART_KEY = "mh.requestCart.v1";
export const REQUEST_CONTACT_KEY = "mh.requestContact.v1";
export const REQUEST_CART_EVENT = "mh:request-cart";
export const REQUEST_CART_MAX_POSITIONS = 10;
export const REQUEST_CART_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface CartItem {
  // productId, a gdy go nie ma (strona ekranów komercyjnych), ścieżka strony.
  key: string;
  productId?: string;
  path?: string;
  family: ProductFamily;
  name: string;
  imageUrl?: string;
}

export interface GeneralDraft {
  countryCode: string | null;
  locationDetail: string;
  projectType: string | null;
  // Kwartały w postaci "2027-Q2" (kreator zamienia je na daty przy wysyłce).
  startFrom: string | null;
  startTo: string | null;
  deliveryFrom: string | null;
  deliveryTo: string | null;
  intendedUse: "year_round" | "seasonal" | null;
  intendedUseMonths: string;
  note: string;
  // Spec 0093 AC-16: „Zakres i teren”, pusty obiekt znaczy bez preferencji.
  siteScope: SiteScope;
}

export interface PositionDraft {
  id: string;
  // Pozycja z inspiracji wskazuje pozycję koszyka; własny projekt ma null.
  itemKey: string | null;
  ownFamily: ProductFamily | null;
  unitCount: number | null;
  customUnits: boolean;
  // Spec 0093 AC-2: metraż (dom, kontener) i standard (dom) są zawsze własne pozycji.
  areaMin: string;
  areaMax: string;
  completionStandard: string | null;
  overrideWindows: boolean;
  startFrom: string | null;
  startTo: string | null;
  deliveryFrom: string | null;
  deliveryTo: string | null;
  note: string;
  noteOpen: boolean;
  // Nazwy plików wybranych przed odświeżeniem: same pliki nie przeżywają odświeżenia.
  fileNames: string[];
  // Spec 0093 AC-7: podkategoria z kafelków (własny projekt, brak produktu w katalogu).
  subcategory: string | null;
  // Spec 0093 AC-9, AC-10: wartości inwestora w wierszach rodziny (klucz pominięty = bez preferencji).
  specs: SpecValues;
  // Rodzaj, dla którego kreator wpisał wartości startowe z modelu. Brak: jeszcze nie wpisane.
  specKind?: PositionKind;
}

export interface RequestCart {
  version: 1;
  updatedAt: string;
  plannedFamilies: ProductFamily[];
  // AC-26: dodawanie pozycji do istniejącej inwestycji z panelu.
  targetGroupId?: string;
  items: CartItem[];
  draft: { general: GeneralDraft; generalFileNames: string[]; positions: PositionDraft[] };
}

export interface RequestContactDraft {
  name: string;
  email: string;
  phone: string;
}

export const EMPTY_GENERAL: GeneralDraft = {
  countryCode: null,
  locationDetail: "",
  projectType: null,
  startFrom: null,
  startTo: null,
  deliveryFrom: null,
  deliveryTo: null,
  intendedUse: null,
  intendedUseMonths: "",
  note: "",
  siteScope: {},
};

export const EMPTY_CART: RequestCart = Object.freeze({
  version: 1,
  updatedAt: new Date(0).toISOString(),
  plannedFamilies: [],
  items: [],
  draft: { general: EMPTY_GENERAL, generalFileNames: [], positions: [] },
}) as RequestCart;

const FAMILIES: readonly ProductFamily[] = ["dom", "spa-modulowe", "kontenery-modulowe", "outdoor-tv", "outdoor-kitchen"];
const isFamily = (value: unknown): value is ProductFamily => typeof value === "string" && (FAMILIES as readonly string[]).includes(value);
const str = (value: unknown, max = 4000): string => (typeof value === "string" ? value.slice(0, max) : "");
const strOrNull = (value: unknown): string | null => (typeof value === "string" && value ? value.slice(0, 200) : null);

export function newPositionId(): string {
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function emptyPosition(itemKey: string | null, ownFamily: ProductFamily | null = null): PositionDraft {
  return {
    id: newPositionId(),
    itemKey,
    ownFamily,
    unitCount: null,
    customUnits: false,
    areaMin: "",
    areaMax: "",
    completionStandard: null,
    overrideWindows: false,
    startFrom: null,
    startTo: null,
    deliveryFrom: null,
    deliveryTo: null,
    note: "",
    noteOpen: false,
    fileNames: [],
    subcategory: null,
    specs: {},
  };
}

// Wartości wierszy ze szkicu: tylko liczby, teksty, przełączniki i listy tekstów (kształt sprawdza
// dopiero schemat rodzaju przy wysyłce). Szkic ze starszej wersji strony nie ma tego pola.
function parseSpecs(raw: unknown): SpecValues {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const specs: SpecValues = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>).slice(0, 30)) {
    if (key.length > 40) continue;
    let parsed: SpecValue | undefined;
    if (typeof value === "number" && Number.isFinite(value)) parsed = value;
    else if (typeof value === "boolean") parsed = value;
    else if (typeof value === "string") parsed = value.slice(0, 60);
    else if (Array.isArray(value)) parsed = value.filter((v): v is string => typeof v === "string").map((v) => v.slice(0, 60)).slice(0, 20);
    if (parsed !== undefined) specs[key] = parsed;
  }
  return specs;
}

function parseItem(raw: unknown): CartItem | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const key = str(item.key, 300);
  if (!key || !isFamily(item.family)) return null;
  return {
    key,
    productId: strOrNull(item.productId) ?? undefined,
    path: strOrNull(item.path) ?? undefined,
    family: item.family,
    name: str(item.name, 120),
    imageUrl: typeof item.imageUrl === "string" && item.imageUrl ? item.imageUrl.slice(0, 2000) : undefined,
  };
}

// Szkic ze starszej wersji strony nie ma tego pola; zły kształt daje pusty wiersz.
function parseSiteScope(raw: unknown): SiteScope {
  const parsed = siteScopeSchema.safeParse(raw ?? {});
  return parsed.success ? (parsed.data ?? {}) : {};
}

function parseGeneral(raw: unknown): GeneralDraft {
  if (!raw || typeof raw !== "object") return EMPTY_GENERAL;
  const g = raw as Record<string, unknown>;
  return {
    countryCode: strOrNull(g.countryCode),
    locationDetail: str(g.locationDetail, 300),
    projectType: strOrNull(g.projectType),
    startFrom: strOrNull(g.startFrom),
    startTo: strOrNull(g.startTo),
    deliveryFrom: strOrNull(g.deliveryFrom),
    deliveryTo: strOrNull(g.deliveryTo),
    intendedUse: g.intendedUse === "year_round" || g.intendedUse === "seasonal" ? g.intendedUse : null,
    intendedUseMonths: str(g.intendedUseMonths, 4),
    note: str(g.note),
    siteScope: parseSiteScope(g.siteScope),
  };
}

// Spec 0093 AC-4: szkic sprzed zmiany ma domyślny metraż i standard w informacjach ogólnych, a
// pozycja bez własnych (overrideSize różne od true) je dziedziczyła. Przy odczycie przenosimy je
// raz do pozycji: standard tylko do domu, metraż do domu i kontenera; inne rodziny je gubią. Po
// pierwszym zapisie szkic nie ma już tych pól w informacjach ogólnych, więc nic się nie powtarza.
interface LegacyGeneralSize {
  areaMin: string;
  areaMax: string;
  completionStandard: string | null;
}

function legacyGeneralSize(raw: unknown): LegacyGeneralSize | null {
  if (!raw || typeof raw !== "object") return null;
  const g = raw as Record<string, unknown>;
  if (!("areaMin" in g) && !("areaMax" in g) && !("completionStandard" in g)) return null;
  return { areaMin: str(g.areaMin, 10), areaMax: str(g.areaMax, 10), completionStandard: strOrNull(g.completionStandard) };
}

function parsePosition(
  raw: unknown,
  legacy: LegacyGeneralSize | null,
  familyOf: (itemKey: string | null, ownFamily: ProductFamily | null) => ProductFamily | null,
): PositionDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  const id = str(p.id, 60);
  if (!id) return null;
  const unit = typeof p.unitCount === "number" && Number.isInteger(p.unitCount) && p.unitCount > 0 ? p.unitCount : null;
  const itemKey = strOrNull(p.itemKey);
  const ownFamily = isFamily(p.ownFamily) ? p.ownFamily : null;
  let areaMin = str(p.areaMin, 10);
  let areaMax = str(p.areaMax, 10);
  let completionStandard = strOrNull(p.completionStandard);
  if (legacy) {
    const family = familyOf(itemKey, ownFamily);
    if (p.overrideSize !== true) {
      areaMin = legacy.areaMin;
      areaMax = legacy.areaMax;
      completionStandard = legacy.completionStandard;
    }
    if (family !== "dom" && family !== "kontenery-modulowe") {
      areaMin = "";
      areaMax = "";
    }
    if (family !== "dom") completionStandard = null;
  }
  return {
    id,
    itemKey,
    ownFamily,
    unitCount: unit,
    customUnits: p.customUnits === true,
    areaMin,
    areaMax,
    completionStandard,
    overrideWindows: p.overrideWindows === true,
    startFrom: strOrNull(p.startFrom),
    startTo: strOrNull(p.startTo),
    deliveryFrom: strOrNull(p.deliveryFrom),
    deliveryTo: strOrNull(p.deliveryTo),
    note: str(p.note),
    noteOpen: p.noteOpen === true,
    fileNames: Array.isArray(p.fileNames) ? p.fileNames.filter((n): n is string => typeof n === "string").slice(0, 10) : [],
    subcategory: strOrNull(p.subcategory),
    specs: parseSpecs(p.specs),
    specKind: (POSITION_KINDS as readonly unknown[]).includes(p.specKind) ? (p.specKind as PositionKind) : undefined,
  };
}

// Tekst z pamięci na koszyk. Uszkodzony, z innej wersji albo starszy niż 30 dni od ostatniej
// zmiany daje pusty koszyk (AC-4).
export function parseCart(raw: string | null, now: number = Date.now()): RequestCart {
  if (!raw) return EMPTY_CART;
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (!data || data.version !== 1 || typeof data.updatedAt !== "string") return EMPTY_CART;
    const updated = Date.parse(data.updatedAt);
    if (!Number.isFinite(updated) || now - updated > REQUEST_CART_TTL_MS) return EMPTY_CART;
    const items = (Array.isArray(data.items) ? data.items : [])
      .map(parseItem)
      .filter((item): item is CartItem => item !== null)
      .filter((item, index, all) => all.findIndex((other) => other.key === item.key) === index)
      .slice(0, REQUEST_CART_MAX_POSITIONS);
    const draft = (data.draft ?? {}) as Record<string, unknown>;
    const legacy = legacyGeneralSize(draft.general);
    // Pozycja z inspiracji, której nie ma już w koszyku, ma rodzinę null: przy przeniesieniu
    // gubi metraż i standard, ale i tak zniknie w reconcilePositions.
    const familyOf = (itemKey: string | null, ownFamily: ProductFamily | null): ProductFamily | null =>
      itemKey === null ? ownFamily : (items.find((item) => item.key === itemKey)?.family ?? null);
    const positions = (Array.isArray(draft.positions) ? draft.positions : [])
      .map((raw) => parsePosition(raw, legacy, familyOf))
      .filter((p): p is PositionDraft => p !== null)
      .slice(0, REQUEST_CART_MAX_POSITIONS);
    return {
      version: 1,
      updatedAt: data.updatedAt,
      plannedFamilies: (Array.isArray(data.plannedFamilies) ? data.plannedFamilies : []).filter(isFamily),
      targetGroupId: typeof data.targetGroupId === "string" && data.targetGroupId ? data.targetGroupId : undefined,
      items,
      draft: {
        general: parseGeneral(draft.general),
        generalFileNames: Array.isArray(draft.generalFileNames)
          ? draft.generalFileNames.filter((n): n is string => typeof n === "string").slice(0, 10)
          : [],
        positions,
      },
    };
  } catch {
    return EMPTY_CART;
  }
}

// Pozycje kreatora zgodne z koszykiem: pozycja wskazująca usunięty model znika, każdy model bez
// pozycji dostaje jedną (na końcu listy). Własne projekty i powielone pozycje zostają.
export function reconcilePositions(cart: RequestCart): PositionDraft[] {
  const keys = new Set(cart.items.map((item) => item.key));
  const kept = cart.draft.positions.filter((p) => p.itemKey === null || keys.has(p.itemKey));
  const covered = new Set(kept.map((p) => p.itemKey));
  // Stałe id pozycji dodanej z koszyka: kolejne odczyty (przed pierwszym zapisem szkicu) dają tę
  // samą pozycję, więc zmiana wpisana w nią nie ginie.
  const added = cart.items
    .filter((item) => !covered.has(item.key))
    .map((item) => ({ ...emptyPosition(item.key), id: `auto-${item.key}`.slice(0, 60) }));
  return [...kept, ...added].slice(0, REQUEST_CART_MAX_POSITIONS);
}

// Ile miejsc zajmuje koszyk: pozycje kreatora (z powielonymi i własnymi projektami).
export function usedPositions(cart: RequestCart): number {
  return reconcilePositions(cart).length;
}

// ---------------------------------------------------------------------------
// Pamięć: localStorage, a bez niego sessionStorage, a bez niego zmienna w karcie.
// ---------------------------------------------------------------------------

let memoryCart: string | null = null;
let memoryContact: string | null = null;

type StorageKind = "local" | "session";

function storage(kind: StorageKind): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function safeGet(kind: StorageKind, key: string): string | null | undefined {
  try {
    const s = storage(kind);
    return s ? s.getItem(key) : undefined;
  } catch {
    return undefined;
  }
}

function safeSet(kind: StorageKind, key: string, value: string | null): boolean {
  try {
    const s = storage(kind);
    if (!s) return false;
    if (value === null) s.removeItem(key);
    else s.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function readCartRaw(): string | null {
  const local = safeGet("local", REQUEST_CART_KEY);
  if (local !== undefined && local !== null) return local;
  const session = safeGet("session", REQUEST_CART_KEY);
  if (session !== undefined && session !== null) return session;
  return memoryCart;
}

function writeCartRaw(value: string | null) {
  memoryCart = value;
  if (safeSet("local", REQUEST_CART_KEY, value)) return;
  safeSet("session", REQUEST_CART_KEY, value);
}

function notify() {
  try {
    window.dispatchEvent(new Event(REQUEST_CART_EVENT));
  } catch {
    // Bez okna (testy na serwerze) nikt nie słucha.
  }
}

let cachedRaw: string | null | undefined;
let cachedCart: RequestCart = EMPTY_CART;
let clock: () => number = () => Date.now();

// Tylko dla testów: wstrzyknięty zegar (AC-4, wygasanie po 30 dniach).
export function setRequestCartClock(next: () => number) {
  clock = next;
  cachedRaw = undefined;
}

// Zapamiętany obiekt, parsowany ponownie tylko po zmianie surowego tekstu (useSyncExternalStore
// zapętla się, gdy getSnapshot zwraca za każdym razem nowy obiekt).
export function getRequestCart(): RequestCart {
  const raw = readCartRaw();
  if (raw === cachedRaw) return cachedCart;
  cachedRaw = raw;
  cachedCart = parseCart(raw, clock());
  return cachedCart;
}

export function getServerRequestCart(): RequestCart {
  return EMPTY_CART;
}

export function subscribeRequestCart(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === REQUEST_CART_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(REQUEST_CART_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(REQUEST_CART_EVENT, callback);
  };
}

export function updateRequestCart(change: (current: RequestCart) => RequestCart): RequestCart {
  const next = { ...change(getRequestCart()), version: 1 as const, updatedAt: new Date(clock()).toISOString() };
  writeCartRaw(JSON.stringify(next));
  notify();
  return getRequestCart();
}

export type AddItemResult = "added" | "exists" | "full";

export function addCartItem(item: CartItem): AddItemResult {
  const cart = getRequestCart();
  if (cart.items.some((existing) => existing.key === item.key)) return "exists";
  if (usedPositions(cart) >= REQUEST_CART_MAX_POSITIONS) return "full";
  updateRequestCart((current) => ({ ...current, items: [...current.items, item] }));
  return "added";
}

export function removeCartItem(key: string) {
  updateRequestCart((current) => ({
    ...current,
    items: current.items.filter((item) => item.key !== key),
    draft: { ...current.draft, positions: current.draft.positions.filter((p) => p.itemKey !== key) },
  }));
}

export function isCartEmpty(cart: RequestCart): boolean {
  return cart.items.length === 0 && cart.draft.positions.length === 0;
}

export function setPlannedFamilies(families: ProductFamily[]) {
  updateRequestCart((current) => ({ ...current, plannedFamilies: families }));
}

export function setTargetGroup(groupId: string | undefined) {
  updateRequestCart((current) => ({ ...current, targetGroupId: groupId }));
}

export function clearRequestCart() {
  writeCartRaw(null);
  writeContact(null);
  notify();
}

// ---------------------------------------------------------------------------
// Kontakt: tylko sessionStorage (AC-4), nigdy localStorage.
// ---------------------------------------------------------------------------

export function readRequestContact(): RequestContactDraft | null {
  const raw = safeGet("session", REQUEST_CONTACT_KEY) ?? memoryContact;
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    return { name: str(data.name, 200), email: str(data.email, 200), phone: str(data.phone, 60) };
  } catch {
    return null;
  }
}

function writeContact(value: string | null) {
  memoryContact = value;
  safeSet("session", REQUEST_CONTACT_KEY, value);
}

export function saveRequestContact(contact: RequestContactDraft) {
  writeContact(JSON.stringify(contact));
}
