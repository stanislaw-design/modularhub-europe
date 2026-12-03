import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addCartItem,
  clearRequestCart,
  emptyPosition,
  getRequestCart,
  parseCart,
  readRequestContact,
  reconcilePositions,
  removeCartItem,
  REQUEST_CART_KEY,
  REQUEST_CART_TTL_MS,
  REQUEST_CONTACT_KEY,
  saveRequestContact,
  setRequestCartClock,
  updateRequestCart,
  usedPositions,
  type CartItem,
} from "./request-cart";

const item = (n: number, family: CartItem["family"] = "dom"): CartItem => ({
  key: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  productId: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  family,
  name: `Model ${n}`,
});

// Spec 0092 AC-3, AC-4: koszyk w pamięci przeglądarki.
describe("request cart", () => {
  let now = Date.parse("2026-11-26T12:00:00Z");

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    now = Date.parse("2026-11-26T12:00:00Z");
    setRequestCartClock(() => now);
    clearRequestCart();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("adds a model once and survives a fresh read (refresh)", () => {
    expect(addCartItem(item(1))).toBe("added");
    expect(addCartItem(item(1))).toBe("exists");
    setRequestCartClock(() => now); // wyczyść pamięć podręczną, jak po odświeżeniu
    expect(getRequestCart().items.map((i) => i.name)).toEqual(["Model 1"]);
  });

  it("rejects the 11th position (AC-3)", () => {
    for (let n = 1; n <= 10; n++) expect(addCartItem(item(n))).toBe("added");
    expect(addCartItem(item(11))).toBe("full");
    expect(getRequestCart().items).toHaveLength(10);
  });

  it("counts duplicated and own positions towards the limit", () => {
    for (let n = 1; n <= 8; n++) addCartItem(item(n));
    updateRequestCart((cart) => ({
      ...cart,
      draft: { ...cart.draft, positions: [...reconcilePositions(cart), emptyPosition(item(1).key), emptyPosition(null, "spa-modulowe")] },
    }));
    expect(usedPositions(getRequestCart())).toBe(10);
    expect(addCartItem(item(9))).toBe("full");
  });

  it("is empty 30 days after the last change (AC-4)", () => {
    addCartItem(item(1));
    now += REQUEST_CART_TTL_MS - 1000;
    setRequestCartClock(() => now);
    expect(getRequestCart().items).toHaveLength(1);
    now += 2000;
    setRequestCartClock(() => now);
    expect(getRequestCart().items).toHaveLength(0);
  });

  it("removes the model and its positions", () => {
    addCartItem(item(1));
    addCartItem(item(2));
    updateRequestCart((cart) => ({ ...cart, draft: { ...cart.draft, positions: reconcilePositions(cart) } }));
    removeCartItem(item(1).key);
    const cart = getRequestCart();
    expect(cart.items.map((i) => i.name)).toEqual(["Model 2"]);
    expect(cart.draft.positions.map((p) => p.itemKey)).toEqual([item(2).key]);
  });

  it("keeps contact out of localStorage (AC-4)", () => {
    addCartItem(item(1));
    saveRequestContact({ name: "Jan", email: "jan@example.com", phone: "" });
    expect(localStorage.getItem(REQUEST_CART_KEY)).not.toContain("jan@example.com");
    expect(localStorage.getItem(REQUEST_CONTACT_KEY)).toBeNull();
    expect(sessionStorage.getItem(REQUEST_CONTACT_KEY)).toContain("jan@example.com");
    expect(readRequestContact()?.email).toBe("jan@example.com");
  });

  it("clears cart and contact after sending", () => {
    addCartItem(item(1));
    saveRequestContact({ name: "Jan", email: "jan@example.com", phone: "" });
    clearRequestCart();
    expect(getRequestCart().items).toHaveLength(0);
    expect(readRequestContact()).toBeNull();
  });

  it("works without localStorage and sessionStorage (private mode)", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => addCartItem(item(1))).not.toThrow();
    expect(getRequestCart().items).toHaveLength(1);
  });

  it("ignores corrupted or foreign data", () => {
    expect(parseCart("{not json").items).toEqual([]);
    expect(parseCart(JSON.stringify({ version: 2, updatedAt: new Date(now).toISOString(), items: [item(1)] })).items).toEqual([]);
    const tampered = parseCart(
      JSON.stringify({ version: 1, updatedAt: new Date(now).toISOString(), items: [{ key: "x", family: "rakieta", name: "X" }, item(2)] }),
      now,
    );
    expect(tampered.items.map((i) => i.name)).toEqual(["Model 2"]);
  });

  it("reconciles positions with the cart", () => {
    addCartItem(item(1));
    addCartItem(item(2));
    const own = emptyPosition(null, "outdoor-kitchen");
    const stale = emptyPosition("gone");
    updateRequestCart((cart) => ({ ...cart, draft: { ...cart.draft, positions: [own, stale] } }));
    const positions = reconcilePositions(getRequestCart());
    expect(positions.map((p) => p.itemKey)).toEqual([null, item(1).key, item(2).key]);
  });

  it("gives auto added positions a stable id, so the first edit is not lost", () => {
    addCartItem(item(1));
    const first = reconcilePositions(getRequestCart())[0];
    updateRequestCart((cart) => ({
      ...cart,
      draft: { ...cart.draft, positions: reconcilePositions(cart).map((p) => (p.id === first.id ? { ...p, unitCount: 10 } : p)) },
    }));
    expect(reconcilePositions(getRequestCart())[0]).toMatchObject({ id: first.id, unitCount: 10 });
  });
});

// Spec 0093 AC-4: szkic sprzed zmiany z domyślnym metrażem i standardem w informacjach ogólnych.
describe("legacy draft with general area and standard", () => {
  const now = Date.parse("2026-11-29T12:00:00Z");
  const house = item(1, "dom");
  const sauna = item(2, "spa-modulowe");
  const container = item(3, "kontenery-modulowe");
  const legacyPosition = (id: string, itemKey: string | null, extra: Record<string, unknown> = {}) => ({
    id,
    itemKey,
    ownFamily: null,
    unitCount: 2,
    overrideSize: false,
    areaMin: "",
    areaMax: "",
    completionStandard: null,
    ...extra,
  });
  const legacy = JSON.stringify({
    version: 1,
    updatedAt: new Date(now).toISOString(),
    plannedFamilies: [],
    items: [house, sauna, container],
    draft: {
      general: { countryCode: "NL", projectType: "resort", areaMin: "50", areaMax: "80", completionStandard: "pod-klucz", note: "" },
      generalFileNames: [],
      positions: [
        legacyPosition("p-house", house.key),
        legacyPosition("p-sauna", sauna.key),
        legacyPosition("p-container", container.key),
        // Dom z własnymi wartościami zostaje przy swoich.
        legacyPosition("p-own-house", null, { ownFamily: "dom", overrideSize: true, areaMin: "120", areaMax: "120", completionStandard: "deweloperski" }),
        // Sauna z dawnym „własnym” standardem i tak go gubi.
        legacyPosition("p-own-sauna", null, { ownFamily: "spa-modulowe", overrideSize: true, areaMin: "9", areaMax: "9", completionStandard: "deweloperski" }),
      ],
    },
  });

  it("moves the values to house and container positions once and drops them elsewhere", () => {
    const cart = parseCart(legacy, now);
    const byId = Object.fromEntries(cart.draft.positions.map((p) => [p.id, p]));
    expect(byId["p-house"]).toMatchObject({ areaMin: "50", areaMax: "80", completionStandard: "pod-klucz" });
    expect(byId["p-sauna"]).toMatchObject({ areaMin: "", areaMax: "", completionStandard: null });
    expect(byId["p-container"]).toMatchObject({ areaMin: "50", areaMax: "80", completionStandard: null });
    expect(byId["p-own-house"]).toMatchObject({ areaMin: "120", areaMax: "120", completionStandard: "deweloperski" });
    expect(byId["p-own-sauna"]).toMatchObject({ areaMin: "", areaMax: "", completionStandard: null });
    expect(cart.draft.general).not.toHaveProperty("areaMin");
    expect(cart.draft.general).not.toHaveProperty("completionStandard");
    expect(cart.draft.positions[0]).not.toHaveProperty("overrideSize");
  });

  it("changes nothing on a second read of the migrated draft", () => {
    const once = parseCart(legacy, now);
    const twice = parseCart(JSON.stringify(once), now);
    expect(twice).toEqual(once);
  });
});

// Spec 0093 AC-7, AC-9: podkategoria i wartości wierszy w szkicu; szkic starszej wersji strony
// (bez tych pól) dalej się wczytuje.
describe("position specs in the draft (spec 0093)", () => {
  const at = Date.parse("2026-11-29T12:00:00Z");
  const draft = (position: Record<string, unknown>) =>
    JSON.stringify({ version: 1, updatedAt: new Date(at).toISOString(), plannedFamilies: [], items: [], draft: { general: {}, generalFileNames: [], positions: [position] } });

  it("reads the subcategory, values and kind", () => {
    const [position] = parseCart(
      draft({ id: "p1", itemKey: null, ownFamily: "spa-modulowe", subcategory: "sauna", specKind: "sauna", specs: { seats: 8, heater: "wood", equipment: ["grill", 3] } }),
      at,
    ).draft.positions;
    expect(position).toMatchObject({ subcategory: "sauna", specKind: "sauna", specs: { seats: 8, heater: "wood", equipment: ["grill"] } });
  });

  it("gives an older draft empty values and no kind", () => {
    const [position] = parseCart(draft({ id: "p1", itemKey: null, ownFamily: "dom" }), at).draft.positions;
    expect(position).toMatchObject({ subcategory: null, specs: {} });
    expect(position.specKind).toBeUndefined();
  });

  it("drops an unknown kind and values of the wrong type", () => {
    const [position] = parseCart(draft({ id: "p1", itemKey: null, specKind: "rakieta", specs: { seats: { many: true }, ok: true } }), at).draft.positions;
    expect(position.specKind).toBeUndefined();
    expect(position.specs).toEqual({ ok: true });
  });
});

describe("scope and site in the draft (spec 0093 AC-16)", () => {
  const at = Date.parse("2026-11-29T12:00:00Z");
  const draft = (general: Record<string, unknown>) =>
    JSON.stringify({ version: 1, updatedAt: new Date(at).toISOString(), plannedFamilies: [], items: [], draft: { general, generalFileNames: [], positions: [] } });

  it("reads the row back", () => {
    const { general } = parseCart(draft({ siteScope: { offerIncludes: ["transport"], access: "difficult", utilities: "unknown" } }), at).draft;
    expect(general.siteScope).toEqual({ offerIncludes: ["transport"], access: "difficult", utilities: "unknown" });
  });

  it("gives an older draft and a broken row an empty row", () => {
    expect(parseCart(draft({}), at).draft.general.siteScope).toEqual({});
    expect(parseCart(draft({ siteScope: { access: "helicopter" } }), at).draft.general.siteScope).toEqual({});
  });
});
