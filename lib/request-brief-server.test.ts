import { beforeEach, describe, expect, it, vi } from "vitest";

const captureError = vi.fn();
vi.mock("@/lib/observability/errors", () => ({ captureError: (...args: unknown[]) => captureError(...args) }));

import { readRequestBrief } from "./request-brief-server";
import type { RequestBriefSource } from "./request-brief";

// Spec 0093 AC-26: zepsuty jsonb nie psuje strony, a błąd idzie do Sentry przez lib/observability.
const base: RequestBriefSource = {
  isPlatformOwned: false,
  title: null,
  unitCount: 3,
  families: ["spa-modulowe"],
  spaSubcategory: "sauna",
  containerSubcategory: null,
  projectType: "resort",
  countryName: "Niemcy",
  locationDetail: null,
  deadlineAt: new Date("2026-12-10T12:00:00Z"),
  startWindowFrom: null,
  startWindowTo: null,
  deliveryWindowFrom: null,
  deliveryWindowTo: null,
  intendedUse: null,
  intendedUseMonths: null,
  floorAreaM2Min: null,
  floorAreaM2Max: null,
  completionStandard: null,
  positionSpecs: null,
  siteScope: null,
  positionNote: null,
  extrasNote: null,
  inspiration: null,
};

describe("readRequestBrief", () => {
  beforeEach(() => captureError.mockClear());

  it("reports a broken document and returns the brief without it", () => {
    const brief = readRequestBrief("req-1", { ...base, positionSpecs: { v: 1, kind: "sauna", investor: { seats: -1 }, model: null } }, {
      path: "/pl/producer/panel/board/req-1",
      viewer: "producer",
    });
    expect(brief.specs).toBeNull();
    expect(captureError).toHaveBeenCalledTimes(1);
    expect(captureError.mock.calls[0][1]).toMatchObject({ area: "request-brief-producer", section: "position_specs" });
  });

  it("does not report a clean request", () => {
    readRequestBrief("req-2", base, { path: "/pl/internal/large-orders/req-2", viewer: "admin" });
    expect(captureError).not.toHaveBeenCalled();
  });
});
