import { describe, expect, it } from "vitest";
import {
  isSiteScopeEmpty,
  parseStoredSiteScope,
  setAccess,
  siteScopeSchema,
  toggleOfferInclude,
  toggleUtility,
} from "./project-request-site-scope";

// Spec 0093 AC-16, AC-17: „Zakres i teren”.
describe("siteScopeSchema", () => {
  it("drops duplicates and empty lists, and turns an empty row into null", () => {
    expect(siteScopeSchema.parse({ offerIncludes: ["transport", "transport", "assembly"] })).toEqual({ offerIncludes: ["transport", "assembly"] });
    expect(siteScopeSchema.parse({ offerIncludes: [], utilities: [] })).toBeNull();
    expect(siteScopeSchema.parse({})).toBeNull();
  });

  it("keeps 'unknown' utilities and access values", () => {
    expect(siteScopeSchema.parse({ access: "unknown", utilities: "unknown" })).toEqual({ access: "unknown", utilities: "unknown" });
  });

  it("rejects unknown values and a mixed list with 'unknown'", () => {
    expect(siteScopeSchema.safeParse({ access: "helicopter" }).success).toBe(false);
    expect(siteScopeSchema.safeParse({ offerIncludes: ["painting"] }).success).toBe(false);
    expect(siteScopeSchema.safeParse({ utilities: ["water", "unknown"] }).success).toBe(false);
  });
});

describe("parseStoredSiteScope", () => {
  it("returns null for no data, the value for a good document and not ok for a broken one", () => {
    expect(parseStoredSiteScope(null)).toEqual({ ok: true, value: null });
    expect(parseStoredSiteScope({ access: "difficult" })).toEqual({ ok: true, value: { access: "difficult" } });
    expect(parseStoredSiteScope({ access: 5 })).toEqual({ ok: false });
  });
});

describe("wizard toggles", () => {
  it("toggles offer items and keeps the order of the constant", () => {
    let scope = toggleOfferInclude({}, "foundations");
    scope = toggleOfferInclude(scope, "transport");
    expect(scope).toEqual({ offerIncludes: ["transport", "foundations"] });
    scope = toggleOfferInclude(toggleOfferInclude(scope, "transport"), "foundations");
    expect(scope).toEqual({});
  });

  it("sets access and clears it on a second click", () => {
    expect(setAccess({}, "difficult")).toEqual({ access: "difficult" });
    expect(setAccess({ access: "difficult" }, "difficult")).toEqual({});
    expect(setAccess({ access: "difficult" }, "crane-ok")).toEqual({ access: "crane-ok" });
  });

  it("makes 'unknown' utilities exclusive both ways (AC-16)", () => {
    const some = toggleUtility(toggleUtility({}, "water"), "electricity");
    expect(some).toEqual({ utilities: ["electricity", "water"] });
    expect(toggleUtility(some, "unknown")).toEqual({ utilities: "unknown" });
    expect(toggleUtility({ utilities: "unknown" }, "sewage")).toEqual({ utilities: ["sewage"] });
    expect(toggleUtility({ utilities: "unknown" }, "unknown")).toEqual({});
  });

  it("reports an empty row", () => {
    expect(isSiteScopeEmpty({})).toBe(true);
    expect(isSiteScopeEmpty({ offerIncludes: [] })).toBe(true);
    expect(isSiteScopeEmpty({ access: "unknown" })).toBe(false);
  });
});
