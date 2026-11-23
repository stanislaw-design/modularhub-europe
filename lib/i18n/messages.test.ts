import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import de from "@/messages/de.json";
import en from "@/messages/en.json";
import nl from "@/messages/nl.json";
import pl from "@/messages/pl.json";

// AC-9: brakujący klucz w jednym katalogu ma psuć ten test, nie ciszej
// wyrenderować się jako pusty/nieprzetłumaczony string.
function flattenKeys(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, nested]) =>
    flattenKeys(nested, prefix ? `${prefix}.${key}` : key),
  );
}

// "few" i "many" to kategorie liczby mnogiej tylko polskiego (CLDR); pozostałe języki mają "one" i "other",
// a część katalogów trzyma też te dwie końcówki, więc porównujemy zestawy bez nich.
const withoutPolishOnlyPlurals = (keys: string[]) => keys.filter((key) => !/\.(few|many)$/.test(key));

describe("message catalog consistency", () => {
  const plKeys = withoutPolishOnlyPlurals(flattenKeys(pl)).sort();
  const enKeys = withoutPolishOnlyPlurals(flattenKeys(en)).sort();
  const nlKeys = withoutPolishOnlyPlurals(flattenKeys(nl)).sort();
  const deKeys = withoutPolishOnlyPlurals(flattenKeys(de)).sort();

  it("en.json has exactly the same keys as pl.json", () => {
    expect(enKeys).toEqual(plKeys);
  });

  it("nl.json has exactly the same keys as pl.json", () => {
    expect(nlKeys).toEqual(plKeys);
  });

  it("de.json has exactly the same keys as pl.json", () => {
    expect(deKeys).toEqual(plKeys);
  });
});

// Spec 0090 AC-18: stopka bierze etykiety z namespace SiteHeader, więc usunięcie klucza z menu
// bez poprawki stopki wywala każdą stronę (MISSING_MESSAGE). Test pilnuje kluczy stopki w czterech językach.
describe("footer labels exist in every catalog", () => {
  const source = readFileSync(join(__dirname, "../../components/klient/SiteFooter.tsx"), "utf8");
  const keys = [...source.matchAll(/(?:titleKey|labelKey): "([^"]+)"/g)].map((match) => match[1]);

  it.each([
    ["pl", pl],
    ["en", en],
    ["de", de],
    ["nl", nl],
  ] as const)("%s has every SiteHeader key the footer uses", (_locale, catalog) => {
    const header = (catalog as unknown as { SiteHeader: Record<string, unknown> }).SiteHeader;
    const missing = keys.filter((key) => typeof key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], header) !== "string");
    expect(keys.length).toBeGreaterThan(5);
    expect(missing).toEqual([]);
  });
});
