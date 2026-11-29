import { describe, expect, it } from "vitest";
import { mergePositionWithGeneral, groupGeneralSchema, groupPositionSchema } from "@/lib/project-request-group-specs";
import type { InspirationModel } from "@/lib/request-cart-actions";
import { EMPTY_GENERAL, emptyPosition, type CartItem, type PositionDraft } from "@/lib/request-cart";
import {
  buildGeneralInput,
  buildPositionInput,
  copyPosition,
  copyRow,
  generalErrors,
  positionContext,
  positionErrors,
  quarterEndDate,
  quarterStartDate,
  quarterWindow,
  rowForField,
  rowOriginFor,
  sameKind,
  seedFromModel,
  upcomingQuarters,
} from "./wizard-model";

const HOUSE_ID = "11111111-1111-4111-8111-111111111111";
const SAUNA_ID = "22222222-2222-4222-8222-222222222222";
const CONTAINER_ID = "33333333-3333-4333-8333-333333333333";
const house: CartItem = { key: HOUSE_ID, productId: HOUSE_ID, family: "dom", name: "Pomerania 57" };
const sauna: CartItem = { key: SAUNA_ID, productId: SAUNA_ID, family: "spa-modulowe", name: "Relax 550" };
const container: CartItem = { key: CONTAINER_ID, productId: CONTAINER_ID, family: "kontenery-modulowe", name: "Kontener" };
const note = (name: string, url: string) => `Inspiracja: ${name} (${url})`;

const models = new Map<string, InspirationModel>([
  [HOUSE_ID, { productId: HOUSE_ID, family: "dom", subcategory: null, kind: "dom", model: { floorAreaM2: 60, completionStandard: "deweloperski", bedrooms: 2 } }],
  [SAUNA_ID, { productId: SAUNA_ID, family: "spa-modulowe", subcategory: "sauna", kind: "sauna", model: { seats: 6, heater: "electric" } }],
  // Kontener bez podkategorii w katalogu: bez wierszy rodziny, z metrażem (AC-7).
  [CONTAINER_ID, { productId: CONTAINER_ID, family: "kontenery-modulowe", subcategory: null, kind: null, model: null }],
]);

const ctx = (position: PositionDraft, item?: CartItem, from: ReadonlyMap<string, InspirationModel> | null = models) =>
  positionContext(position, item, from);

describe("quarters", () => {
  it("lists upcoming quarters from the current one", () => {
    expect(upcomingQuarters(new Date("2026-11-26"), 3)).toEqual(["2026-Q4", "2027-Q1", "2027-Q2"]);
  });
  it("maps quarters to dates", () => {
    expect(quarterStartDate("2027-Q2")).toBe("2027-04-01");
    expect(quarterEndDate("2027-Q2")).toBe("2027-06-30");
    expect(quarterEndDate("2028-Q1")).toBe("2028-03-31");
    expect(quarterWindow("2027-Q2", null)).toEqual({ from: "2027-04-01", to: "2027-06-30" });
    expect(quarterWindow(null, null)).toEqual({});
  });
});

describe("position context (spec 0093 AC-7, AC-9)", () => {
  it("takes the kind and model of an inspiration from the server", () => {
    expect(ctx(emptyPosition(SAUNA_ID), sauna)).toMatchObject({ kind: "sauna", subcategory: "sauna", needsSubcategory: false, rows: ["seats", "saunaHeating", "antechamber"] });
    expect(ctx(emptyPosition(HOUSE_ID), house).rows).toEqual(["area", "standard", "rooms", "houseTech"]);
    expect(ctx(emptyPosition(CONTAINER_ID), container)).toMatchObject({ kind: null, rows: ["area"], needsSubcategory: false });
  });
  it("asks for a subcategory on an own spa project and on a model that is no longer in the catalogue", () => {
    const own = { ...emptyPosition(null), ownFamily: "spa-modulowe" as const };
    expect(ctx(own)).toMatchObject({ needsSubcategory: true, kind: null, rows: [] });
    expect(ctx({ ...own, subcategory: "jacuzzi" })).toMatchObject({ kind: "jacuzzi", rows: ["seats", "waterHeating", "placement"] });
    // Wellness-combo nie ma kafelka, więc nie jest wyborem.
    expect(ctx({ ...own, subcategory: "wellness-combo" }).kind).toBeNull();
    expect(ctx(emptyPosition(SAUNA_ID), sauna, new Map()).needsSubcategory).toBe(true);
  });
  it("waits for the model without asking for a subcategory", () => {
    expect(ctx(emptyPosition(SAUNA_ID), sauna, null)).toMatchObject({ needsSubcategory: false, kind: null });
    expect(ctx(emptyPosition(HOUSE_ID), house, null).kind).toBe("dom");
  });
});

describe("validation", () => {
  it("requires country and project type (AC-8)", () => {
    expect(Object.keys(generalErrors(EMPTY_GENERAL)).sort()).toEqual(["country", "projectType"]);
    expect(generalErrors({ ...EMPTY_GENERAL, countryCode: "DE", projectType: "holiday-park" })).toEqual({});
  });
  it("checks window order", () => {
    const base = { ...EMPTY_GENERAL, countryCode: "DE", projectType: "resort" };
    expect(generalErrors({ ...base, startFrom: "2027-Q3", startTo: "2027-Q1" }).start).toBe("errorWindowOrder");
    expect(generalErrors({ ...base, intendedUse: "seasonal", intendedUseMonths: "" }).months).toBe("errorMonths");
  });
  it("requires units, a family on own projects and a subcategory where tiles are shown", () => {
    expect(positionErrors(emptyPosition(HOUSE_ID), ctx(emptyPosition(HOUSE_ID), house)).units).toBe("errorUnits");
    const own = { ...emptyPosition(null), unitCount: 3 };
    expect(positionErrors(own, ctx(own)).family).toBe("errorOwnFamily");
    const spa = { ...own, ownFamily: "spa-modulowe" as const };
    expect(positionErrors(spa, ctx(spa)).subcategory).toBe("errorSubcategory");
    const ok = { ...emptyPosition(HOUSE_ID), unitCount: 10 };
    expect(positionErrors(ok, ctx(ok, house))).toEqual({});
  });
  it("checks the area only where the position has one (0093 AC-2)", () => {
    const inverted = (key: string) => ({ ...emptyPosition(key), unitCount: 1, areaMin: "80", areaMax: "50" });
    expect(positionErrors(inverted(HOUSE_ID), ctx(inverted(HOUSE_ID), house)).area).toBe("errorAreaOrder");
    expect(positionErrors(inverted(CONTAINER_ID), ctx(inverted(CONTAINER_ID), container)).area).toBe("errorAreaOrder");
    expect(positionErrors(inverted(SAUNA_ID), ctx(inverted(SAUNA_ID), sauna)).area).toBeUndefined();
  });
  it("flags a family value the schema refuses (lengthM off the 0,1 step)", () => {
    const kitchen = { ...emptyPosition(null), ownFamily: "outdoor-kitchen" as const, unitCount: 1, specs: { lengthM: 2.55 } };
    expect(positionErrors(kitchen, ctx(kitchen)).specs).toBe("errorSpecValue");
  });
  it("maps a server field to its row", () => {
    expect(rowForField("seats")).toBe("seats");
    expect(rowForField("infraredPanels")).toBe("saunaHeating");
    expect(rowForField("floorAreaM2Max")).toBe("area");
    expect(rowForField(undefined)).toBeUndefined();
  });
});

describe("start from the model and origin tags (AC-10)", () => {
  it("seeds an inspiration once, area and standard only into empty fields", () => {
    const position = emptyPosition(HOUSE_ID);
    const patch = seedFromModel(position, ctx(position, house), { bedrooms: 2 });
    expect(patch).toEqual({ specKind: "dom", specs: { bedrooms: 2 }, areaMin: "60", areaMax: "60", completionStandard: "deweloperski" });
    expect(seedFromModel({ ...position, ...patch }, ctx(position, house), { bedrooms: 2 })).toBeNull();
    const typed = { ...position, areaMin: "70" };
    expect(seedFromModel(typed, ctx(typed, house), {})).not.toHaveProperty("areaMin");
  });
  it("does not seed an own project", () => {
    const own = { ...emptyPosition(null), ownFamily: "dom" as const };
    expect(seedFromModel(own, ctx(own), {})).toBeNull();
  });
  it("tags rows from the model or changed by the investor, recomputed from the values", () => {
    const model = models.get(SAUNA_ID)!.model;
    const position = { ...emptyPosition(SAUNA_ID), specs: { seats: 6 } };
    expect(rowOriginFor("seats", position, model)).toBe("model");
    expect(rowOriginFor("seats", { ...position, specs: { seats: 8 } }, model)).toBe("changed");
    expect(rowOriginFor("antechamber", position, model)).toBeNull();
    const houseModel = models.get(HOUSE_ID)!.model;
    expect(rowOriginFor("area", { ...emptyPosition(HOUSE_ID), areaMin: "50", areaMax: "80" }, houseModel)).toBe("model");
    expect(rowOriginFor("area", { ...emptyPosition(HOUSE_ID), areaMin: "70", areaMax: "80" }, houseModel)).toBe("changed");
  });
});

describe("payload", () => {
  const general = {
    ...EMPTY_GENERAL,
    countryCode: "DE",
    projectType: "holiday-park",
    startFrom: "2027-Q2",
    deliveryFrom: "2027-Q4",
    deliveryTo: "2028-Q1",
  };

  it("passes the server schema and merges like the server (AC-9, AC-14, 0093 AC-1)", () => {
    const generalInput = groupGeneralSchema.parse(buildGeneralInput(general));
    const plain = { ...emptyPosition(HOUSE_ID), unitCount: 10 };
    const inherited = groupPositionSchema.parse(buildPositionInput(plain, house, ctx(plain, house), note, "https://x"));
    const custom = {
      ...emptyPosition(HOUSE_ID),
      unitCount: 20,
      areaMin: "50",
      areaMax: "80",
      completionStandard: "pod-klucz",
      overrideWindows: true,
      deliveryFrom: "2028-Q2",
    };
    const overridden = groupPositionSchema.parse(buildPositionInput(custom, house, ctx(custom, house), note, "https://x"));
    expect(buildGeneralInput(general)).not.toHaveProperty("completionStandard");
    expect(mergePositionWithGeneral(generalInput, inherited, "dom")).toMatchObject({
      floorAreaM2Min: null,
      floorAreaM2Max: null,
      completionStandard: null,
      deliveryWindowFrom: "2027-10-01",
      deliveryWindowTo: "2028-03-31",
    });
    expect(mergePositionWithGeneral(generalInput, overridden, "dom")).toMatchObject({
      floorAreaM2Min: 50,
      floorAreaM2Max: 80,
      completionStandard: "pod-klucz",
      deliveryWindowFrom: "2028-04-01",
      deliveryWindowTo: "2028-06-30",
      startWindowFrom: "2027-04-01",
    });
    expect(inherited.inspirationProductId).toBe(house.productId);
  });

  it("sends a page without a product as own project of its family with a note", () => {
    const displays: CartItem = { key: "/pl/commercial-displays", path: "/pl/commercial-displays", family: "outdoor-tv", name: "Ekrany komercyjne" };
    const position = { ...emptyPosition(displays.key), unitCount: 4 };
    const input = buildPositionInput(position, displays, ctx(position, displays), note, "https://modularhub.eu");
    expect(input.inspirationProductId).toBeUndefined();
    expect(input.family).toBe("outdoor-tv");
    expect(input).toMatchObject({ specKind: null, specs: undefined });
    expect(input.note).toBe("Inspiracja: Ekrany komercyjne (https://modularhub.eu/pl/commercial-displays)");
  });

  it("sends a standard only for a house and an area only for a house or a container (0093 AC-2)", () => {
    const sized = (key: string) => ({ ...emptyPosition(key), unitCount: 2, areaMin: "20", areaMax: "20", completionStandard: "pod-klucz" });
    const forItem = (item: CartItem) => buildPositionInput(sized(item.key), item, ctx(sized(item.key), item), note, "");
    expect(forItem(sauna)).toMatchObject({ floorAreaM2Min: undefined, completionStandard: undefined });
    expect(forItem(container)).toMatchObject({ floorAreaM2Min: 20, completionStandard: undefined });
    expect(forItem(house)).toMatchObject({ floorAreaM2Min: 20, completionStandard: "pod-klucz" });
  });

  it("sends the kind and only the keys of that kind; the subcategory only from the tiles (AC-7, AC-12)", () => {
    const position = { ...emptyPosition(SAUNA_ID), unitCount: 2, specs: { seats: 8, bedrooms: 3 } };
    expect(buildPositionInput(position, sauna, ctx(position, sauna), note, "")).toMatchObject({
      specKind: "sauna",
      specs: { seats: 8 },
      subcategory: undefined,
    });
    const own = { ...emptyPosition(null), ownFamily: "kontenery-modulowe" as const, subcategory: "uslugowe", unitCount: 1, specs: { purpose: "shop" } };
    expect(buildPositionInput(own, undefined, ctx(own), note, "")).toMatchObject({
      family: "kontenery-modulowe",
      subcategory: "uslugowe",
      specKind: "kontener-uslugowy",
      specs: { purpose: "shop" },
    });
  });
});

describe("copying (AC-13, AC-14)", () => {
  const source: PositionDraft = {
    ...emptyPosition(SAUNA_ID),
    unitCount: 5,
    note: "przy plaży",
    fileNames: ["a.pdf"],
    specs: { seats: 8, heater: "wood", infraredPanels: true },
    overrideWindows: true,
    startFrom: "2027-Q3",
  };

  it("copies one row, clearing keys the source has no preference for", () => {
    const target = { ...emptyPosition("other"), specs: { seats: 4, infraredPanels: true as const } };
    expect(copyRow(target, { ...source, specs: { heater: "wood" } }, "saunaHeating").specs).toEqual({ seats: 4, heater: "wood" });
    expect(copyRow(target, source, "seats").specs).toMatchObject({ seats: 8 });
  });

  it("copies the windows to any position", () => {
    expect(copyRow(emptyPosition("other"), source, "windows")).toMatchObject({ overrideWindows: true, startFrom: "2027-Q3" });
  });

  it("copies the whole position to the same kind, only the windows to another kind, never units, notes or files", () => {
    const target = { ...emptyPosition("other"), unitCount: 1 };
    const same = copyPosition(target, source, ctx(source, sauna).rows);
    expect(same).toMatchObject({ specs: { seats: 8, heater: "wood", infraredPanels: true }, startFrom: "2027-Q3", unitCount: 1, note: "", fileNames: [] });
    const other = copyPosition(target, source, []);
    expect(other).toMatchObject({ specs: {}, startFrom: "2027-Q3", unitCount: 1 });
  });

  it("compares kinds of positions", () => {
    const houseCtx = ctx(emptyPosition(HOUSE_ID), house);
    const saunaCtx = ctx(emptyPosition(SAUNA_ID), sauna);
    expect(sameKind(saunaCtx, ctx(emptyPosition("x"), { ...sauna, key: "x" }))).toBe(true);
    expect(sameKind(saunaCtx, houseCtx)).toBe(false);
  });
});
