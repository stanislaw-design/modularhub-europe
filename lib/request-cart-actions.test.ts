import { beforeEach, describe, expect, it, vi } from "vitest";

const readModelSpecsMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/project-request-model-specs", () => ({ readModelSpecs: readModelSpecsMock }));
vi.mock("@/lib/data/projects", () => ({ resolveProductDocumentPhotos: vi.fn().mockResolvedValue(new Map()) }));
vi.mock("@/lib/observability", () => ({ captureError: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ db: {} }));

import { getInspirationModels } from "./request-cart-actions";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("getInspirationModels (spec 0093 AC-10, Security model)", () => {
  beforeEach(() => {
    readModelSpecsMock.mockClear();
  });

  it("returns only family, subcategory, kind and model values, never name, image, price or producer", async () => {
    readModelSpecsMock.mockResolvedValue(
      new Map([
        [
          id(1),
          { id: id(1), name: "Relax 550", imageUrl: "https://x/y.jpg", family: "spa-modulowe", subcategory: "sauna", kind: "sauna", model: { seats: 6 } },
        ],
      ]),
    );
    const result = await getInspirationModels([id(1)]);
    expect(result).toEqual([{ productId: id(1), family: "spa-modulowe", subcategory: "sauna", kind: "sauna", model: { seats: 6 } }]);
    expect(Object.keys(result[0]).sort()).toEqual(["family", "kind", "model", "productId", "subcategory"]);
  });

  it("refuses more than 10 ids or a non uuid without reading the database", async () => {
    expect(await getInspirationModels(Array.from({ length: 11 }, (_, n) => id(n)))).toEqual([]);
    expect(await getInspirationModels(["not-a-uuid"])).toEqual([]);
    expect(await getInspirationModels([])).toEqual([]);
    expect(readModelSpecsMock).not.toHaveBeenCalled();
  });

  it("gives an empty list when the database fails", async () => {
    readModelSpecsMock.mockImplementation(async () => {
      throw new Error("down");
    });
    expect(await getInspirationModels([id(1)])).toEqual([]);
  });
});
