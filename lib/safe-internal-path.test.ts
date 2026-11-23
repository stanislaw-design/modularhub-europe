import { describe, expect, it } from "vitest";
import { safeInternalPath } from "./safe-internal-path";

describe("safeInternalPath", () => {
  it.each([
    "//evil.com",
    "/\\evil.com",
    "https://evil.com",
    "javascript:alert(1)",
    "/\t/evil.com",
    "/\n/evil.com",
    " /pl/panel",
    "pl/panel",
    "",
  ])("odrzuca %j", (value) => {
    expect(safeInternalPath(value)).toBeUndefined();
  });

  it("odrzuca wartości, które nie są tekstem", () => {
    expect(safeInternalPath(undefined)).toBeUndefined();
    expect(safeInternalPath(null)).toBeUndefined();
    expect(safeInternalPath(["/pl"])).toBeUndefined();
  });

  it("odrzuca zbyt długą ścieżkę", () => {
    expect(safeInternalPath(`/${"a".repeat(2000)}`)).toBeUndefined();
  });

  it("przepuszcza ścieżkę wewnętrzną z parametrami", () => {
    expect(safeInternalPath("/pl/panel?x=1")).toBe("/pl/panel?x=1");
  });

  it("obcina parametry i kotwicę, gdy prosimy", () => {
    expect(safeInternalPath("/pl/panel/inquiries?token=abc#top", { stripQuery: true })).toBe("/pl/panel/inquiries");
  });
});
