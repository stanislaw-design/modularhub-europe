import { describe, expect, it } from "vitest";
import { matchesQuery, normalizeSearchText } from "./normalize";

describe("normalizeSearchText (spec 0091 AC-3)", () => {
  it("ignoruje wielkość liter i polskie znaki, także ł", () => {
    expect(normalizeSearchText("ZŁÓŻ")).toBe("zloz");
    expect(normalizeSearchText("zloz")).toBe("zloz");
    expect(normalizeSearchText("Ofertę, żółć")).toBe("oferte, zolc");
  });

  it("usuwa pogrubienie ** i zbija białe znaki", () => {
    expect(normalizeSearchText("Kliknij **Dodaj  wariant**\n teraz")).toBe("kliknij dodaj wariant teraz");
  });
});

describe("matchesQuery", () => {
  const text = normalizeSearchText("Jak złożyć pierwszą ofertę. Dodaj wariant i wyślij wycenę.");

  it("„oferte” znajduje „ofertę”, „zloz” znajduje „złóż”", () => {
    expect(matchesQuery(text, "oferte")).toBe(true);
    expect(matchesQuery(text, "zloz")).toBe(true);
  });

  it("kilka słów: każde musi wystąpić, w dowolnej kolejności", () => {
    expect(matchesQuery(text, "wyslij wariant")).toBe(true);
    expect(matchesQuery(text, "wariant faktura")).toBe(false);
  });

  it("pusta fraza i same spacje pasują do wszystkiego", () => {
    expect(matchesQuery(text, "")).toBe(true);
    expect(matchesQuery(text, "   ")).toBe(true);
  });

  it("brak dopasowania", () => {
    expect(matchesQuery(text, "xyzxyz")).toBe(false);
  });
});
