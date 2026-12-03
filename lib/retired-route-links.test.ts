import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { RETIRED_ROUTES } from "@/lib/retired-routes";

// Spec 0090 AC-17: żaden link w części publicznej i panelu inwestora nie prowadzi pod adres,
// który już przekierowuje (lib/retired-routes.ts). Lista adresów rośnie z każdym kawałkiem,
// więc ten test sam zaczyna pilnować nowych wpisów.
const ROOT = join(__dirname, "..");

const SCANNED_DIRS = ["app/[locale]", "components", "lib/notifications"];

// Część admina i producenta nie należy do strony inwestora; foldery wyłączonych tras i ich
// komponenty zostają w repozytorium do kroku porządkowego (spec 0090 AC-17, Follow-up),
// ale nic do nich nie prowadzi.
const EXCLUDED_PREFIXES = [
  "app/[locale]/internal/",
  "app/[locale]/producer/",
  "app/[locale]/(customer)/inquiry/",
  "app/[locale]/(customer)/compare/",
  "app/[locale]/panel/favorites/",
  "app/[locale]/(customer)/producers/",
  "app/[locale]/(customer)/verified-manufacturers/",
  "app/[locale]/(customer)/fulfillment/",
  "app/[locale]/(customer)/plot/",
  "app/[locale]/panel/inquiries/",
  "components/internal/",
  "components/producent/",
];
const RETIRED_CODE_FILES = new Set([
  // Pasek shortlisty, nieużywany od spec 0090 (ResultsSelection go już nie renderuje).
  "components/klient/ShortlistActionBar.tsx",
  // Porównanie, nieużywane od kawałka 2 (ResultsSelection go już nie renderuje).
  "components/klient/CompareSelectionBar.tsx",
  // Zapytanie z shortlisty i analiza działki, renderowane już tylko przez wyłączone trasy (kawałek 5).
  "components/klient/InquiryFlow.tsx",
  "components/klient/PlotAnalysisRow.tsx",
  // Karta producenta, renderowana już tylko przez wyłączoną listę /producers (kawałek 4).
  "components/klient/ProducerShowcaseCard.tsx",
]);

function listSourceFiles(dir: string): string[] {
  const absolute = join(ROOT, dir);
  const out: string[] = [];
  for (const entry of readdirSync(absolute)) {
    const path = join(absolute, entry);
    if (statSync(path).isDirectory()) out.push(...listSourceFiles(relative(ROOT, path)));
    else if (/\.(tsx?|mjs)$/.test(entry) && !/\.test\.tsx?$/.test(entry)) out.push(relative(ROOT, path).split(sep).join("/"));
  }
  return out;
}

// Importy modułów (`@/lib/data/producers`) nie są linkami.
function withoutImports(source: string): string {
  return source.replace(/^\s*(?:import|export)\b[^\n]*\bfrom\s+["'][^"']+["'];?\s*$/gm, "");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Link do `/<prefix>` kończy się cudzysłowem, backtickiem, `?`, `#` albo `/`; adresy, które
// żyją (`target === null`), są wyjęte. `@/lib/inquiry` to import, nie link.
function retiredLinkPattern(): RegExp | null {
  const kept = RETIRED_ROUTES.filter(([, target]) => target === null).map(([prefix]) => escapeRegExp(prefix));
  const retired = RETIRED_ROUTES.filter(([, target]) => target !== null).map(([prefix]) => escapeRegExp(prefix));
  if (retired.length === 0) return null;
  const keptGuard = kept.length > 0 ? `(?!${kept.map((prefix) => `/${prefix}(?=[?\`"'#/]|$)`).join("|")})` : "";
  return new RegExp(`(?<!@/lib)(?<!/producer)${keptGuard}/(?:${retired.join("|")})(?=[?\`"'#/]|$)`, "m");
}

describe("retired route links (spec 0090 AC-17)", () => {
  const pattern = retiredLinkPattern();

  it("finds the redirected addresses in a sample, and leaves live ones alone", () => {
    expect(pattern).not.toBeNull();
    expect(pattern!.test("href={`/${locale}/inquiry?projects=1`}")).toBe(true);
    expect(pattern!.test('router.push("/pl/inquiry")')).toBe(true);
    expect(pattern!.test("`/${locale}/inquiry/claim/${token}`")).toBe(true);
    expect(pattern!.test("href={`/${locale}/panel/inquiries/${id}`}")).toBe(true);
    expect(pattern!.test('router.push("/pl/fulfillment")')).toBe(true);
    expect(pattern!.test("href={`/${locale}/plot?x=1`}")).toBe(true);
    expect(pattern!.test("href={`/${locale}/producer/panel/inquiries`}")).toBe(false);
    expect(pattern!.test("href={`/${locale}/plotka`}")).toBe(false);
    expect(pattern!.test('import { x } from "@/lib/inquiry";')).toBe(false);
    expect(pattern!.test('"@/components/inquiry-attachments/x"')).toBe(false);
    expect(pattern!.test("`/${locale}/project-request`")).toBe(false);
    expect(pattern!.test("href={`/${locale}/compare?projects=1`}")).toBe(true);
    expect(pattern!.test('path: "/panel/favorites", prefix: true')).toBe(true);
    expect(pattern!.test("href={`/${locale}/producers/${producer.id}`}")).toBe(true);
    expect(pattern!.test('path: "/verified-manufacturers"')).toBe(true);
    expect(pattern!.test("href={`/${locale}/producer/registration`}")).toBe(false);
  });

  it("no public or investor panel file links to a redirected address", () => {
    const offenders = SCANNED_DIRS.flatMap(listSourceFiles)
      .filter((file) => !EXCLUDED_PREFIXES.some((prefix) => file.startsWith(prefix)) && !RETIRED_CODE_FILES.has(file))
      .filter((file) => pattern!.test(withoutImports(readFileSync(join(ROOT, file), "utf8"))));

    expect(offenders).toEqual([]);
  });
});
