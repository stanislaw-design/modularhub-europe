import { describe, expect, it } from "vitest";
import de from "@/messages/de.json";
import en from "@/messages/en.json";
import nl from "@/messages/nl.json";
import pl from "@/messages/pl.json";

// Spec 0090 AC-4 i AC-5: tekst strony publicznej, metadane SEO i maile do inwestora nie mówią
// o darmowej usłudze, nie obiecują realizacji ani gwarancji budowy, nie pokazują oceny zgodności,
// nie wspominają progu „od 3 domów” ani liczby dopasowanych producentów.
const catalogs = { pl, en, de, nl } as Record<string, Record<string, unknown>>;

// Przestrzenie nazw tekstów strony publicznej, formularza zapytania, metadanych i maili do inwestora.
const NAMESPACES = [
  "Faq",
  "HomePage",
  "Hero",
  "EntryDoors",
  "ClosingDoors",
  "FloatingRequestButton",
  "InspirationTeaser",
  "MarketStats",
  "SiteHeader",
  "SiteFooter",
  "ResultsPage",
  "ResultsHeader",
  "ResultsFilterBar",
  "EmptyResults",
  "PopularHomeCard",
  "CategoryHeading",
  "SaunaPage",
  "SaunaCategoryPage",
  "OutdoorKitchenPage",
  "OutdoorKitchenCategoryPage",
  "CommercialDisplaysPage",
  "ContactPage",
  "ProjectRequestPage",
  "ProjectRequestFlow",
  "ProjectRequestConfirmationCard",
  "LargeOrderClientOnBehalfEmail",
  "LargeOrderClientReceivedEmail",
  "LargeOrderClientConnectedEmail",
  "LargeOrderClientSummaryPublishedEmail",
];

// Granice słów, żeby „free” nie łapało np. „carefree”, a „3+” nie łapało „13+”.
const FORBIDDEN: Record<string, RegExp[]> = {
  pl: [/darmow|bezpłatn|gwarantuj|gwarancj[aię] (budowy|realizacji)|zgodno[śs]|od 3 dom|3\+|przejrzyste ceny|\d+ dopasowan/i],
  en: [/\bfree\b|free of charge|guarantee|complian|from 3 (homes|houses)|at least 3|3\+|transparent prices|\d+ matched/i],
  de: [/kostenlos|gratis|garantie|konform|ab 3 (häuser|haus)|mindestens 3|3\+|transparente preise|\d+ passende/i],
  nl: [/gratis|kosteloos|garantie|conform|vanaf 3 (huizen|woningen)|minimaal 3|3\+|transparante prijzen|\d+ passende/i],
};

function strings(value: unknown, path: string): [string, string][] {
  if (typeof value === "string") return [[path, value]];
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, nested]) => strings(nested, `${path}.${key}`));
}

describe("public and investor texts (spec 0090 AC-4, AC-5)", () => {
  for (const locale of Object.keys(catalogs)) {
    it(`${locale}: no forbidden phrase in the public namespaces`, () => {
      const offenders = NAMESPACES.flatMap((namespace) => strings(catalogs[locale][namespace], namespace))
        .filter(([, text]) => FORBIDDEN[locale].some((pattern) => pattern.test(text)))
        .map(([path, text]) => `${path}: ${text}`);
      expect(offenders).toEqual([]);
    });
  }

  it("lists only namespaces that exist", () => {
    for (const namespace of NAMESPACES) expect(pl[namespace as keyof typeof pl], namespace).toBeDefined();
  });
});
