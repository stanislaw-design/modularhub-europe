import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useState } from "react";
import { parseInspirationPath, useInspirationHint } from "./useInspirationHint";

// Spec 0090 AC-6: adres modelu z ?inspiration= trafia do pustego pola uwag.
function useHintedNote(initial = "", locale = "pl") {
  const [note, setNote] = useState(initial);
  useInspirationHint(locale, (url) => `Inspiracja: ${url}`, setNote);
  return { note, setNote };
}

function setSearch(search: string) {
  window.history.replaceState(null, "", `/pl/project-request${search}`);
}

describe("parseInspirationPath (spec 0090 AC-6)", () => {
  it.each([
    "/pl/project/dom-70",
    "/pl/sauna/kora-relax-550",
    "/pl/outdoor-kitchen/eleexa-1",
    "/pl/outdoor-tv/econo-lift",
    "/pl/commercial-displays",
  ])("accepts %s", (path) => {
    expect(parseInspirationPath(path, "pl")).toBe(path);
  });

  it.each([
    null,
    "",
    "https://obca.strona",
    "//obca.strona/pl/project/x",
    "/pl/results",
    "/de/project/dom-70",
    "/pl/project/",
    "/pl/project/dom-70/extra",
    "/pl/project/Dom_70",
    "/pl/commercial-displays/x",
    "/pl/project/dom-70?x=1",
  ])("ignores %j", (path) => {
    expect(parseInspirationPath(path, "pl")).toBeNull();
  });
});

describe("useInspirationHint (spec 0090 AC-6)", () => {
  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("writes the full product address into an empty note", () => {
    setSearch("?inspiration=/pl/project/dom-70");
    const { result } = renderHook(() => useHintedNote());
    expect(result.current.note).toBe(`Inspiracja: ${window.location.origin}/pl/project/dom-70`);
  });

  it("never overwrites text the investor already typed", () => {
    setSearch("?inspiration=/pl/sauna/kora");
    const { result } = renderHook(() => useHintedNote("Moje uwagi"));
    expect(result.current.note).toBe("Moje uwagi");
  });

  it("ignores a foreign address without an error", () => {
    setSearch(`?inspiration=${encodeURIComponent("https://obca.strona")}`);
    const { result } = renderHook(() => useHintedNote());
    expect(result.current.note).toBe("");
  });

  it("ignores a path outside the allowed list", () => {
    setSearch("?inspiration=/pl/results");
    const { result } = renderHook(() => useHintedNote());
    expect(result.current.note).toBe("");
  });

  it("lets the investor change or remove the line afterwards", () => {
    setSearch("?inspiration=/pl/commercial-displays");
    const { result } = renderHook(() => useHintedNote());
    expect(result.current.note).toContain("/pl/commercial-displays");

    act(() => result.current.setNote(""));
    expect(result.current.note).toBe("");
  });
});
