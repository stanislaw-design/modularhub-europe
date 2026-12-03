import { expect, test } from "@playwright/test";
import de from "../messages/de.json";
import pl from "../messages/pl.json";

// Strona główna: SEO i brak pustych sekcji (spec 0073 AC-11), dwoje drzwi, pływający
// przycisk zapytania i przekierowania listy producentów (spec 0090 kawałek 4).
// Używa dev DB z .env.local (reguła AGENTS.md o DATABASE_URL w procesie Playwright).
test.describe.configure({ timeout: 120_000 });

const LOCALES = [
  { locale: "pl", messages: pl },
  { locale: "de", messages: de },
] as const;

for (const { locale, messages } of LOCALES) {
  test.describe(`strona główna /${locale} (spec 0073)`, () => {
    test("SEO: jeden h1, tytuł, canonical i JSON-LD w języku strony (AC-11, AC-14)", async ({ page }) => {
      await page.goto(`/${locale}`);

      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(page).toHaveTitle(messages.HomePage.metaTitle);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`/${locale}$`));

      const jsonLd = page.locator('script[type="application/ld+json"]');
      await expect(jsonLd).toHaveCount(1);
      const data = JSON.parse((await jsonLd.textContent()) ?? "null");
      expect(data["@graph"].map((node: { "@type": string }) => node["@type"])).toEqual(["Organization", "WebSite"]);
      expect(data["@graph"][1].inLanguage).toBe(locale);

      // AC-15: obrazek do udostępniania
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/images\/og\/home\.jpg$/);
      await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
    });

    test("hero: dwoje drzwi, do zapytania i do „Co planujesz?” (spec 0090 AC-1, spec 0092 AC-1)", async ({ page }) => {
      await page.goto(`/${locale}`);

      const hero = page.locator("section").first();
      await expect(hero.getByRole("link", { name: new RegExp(messages.EntryDoors.project.title) })).toHaveAttribute(
        "href",
        `/${locale}/project-request`,
      );
      await hero.getByRole("link", { name: new RegExp(messages.EntryDoors.idea.title) }).click();
      await expect(page).toHaveURL((url) => url.pathname === `/${locale}/project-request` && url.searchParams.get("door") === "idea");
    });

    test("sekcje w ustalonej kolejności, bez starych sekcji i bez cen (spec 0090 AC-2, AC-22)", async ({ page }) => {
      await page.goto(`/${locale}`);

      const headings = await page.locator("main h2").allTextContents();
      const order = [
        messages.InspirationTeaser.heading,
        messages.ModularProjectsSteps.heading,
        messages.MarketStats.heading,
        messages.ClosingDoors.heading,
        messages.Faq.heading,
      ].map((heading) => headings.indexOf(heading));
      expect(order.every((index) => index >= 0)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
      expect(await page.locator("main").textContent()).not.toMatch(/\d\s?€|\bEUR\b/);
      await expect(page.locator("main table")).toHaveCount(0);
    });

    test("pływający „Zgłoś projekt” pojawia się po przewinięciu hero (spec 0090 AC-3)", async ({ page }) => {
      await page.goto(`/${locale}`);
      const floating = page.locator('a[data-request-cta="floating"]');
      await expect(floating).toHaveAttribute("href", `/${locale}/project-request`);
      await expect(floating).toHaveCSS("opacity", "0");

      await page.locator("#jak-to-dziala").scrollIntoViewIfNeeded();
      await expect(floating).toHaveCSS("opacity", "1");
    });

    test("żadna sekcja nie zostaje z pustym nagłówkiem (AC-9)", async ({ page }) => {
      await page.goto(`/${locale}`);

      const headings = page.locator("main h2");
      const count = await headings.count();
      for (let i = 0; i < count; i++) {
        expect((await headings.nth(i).textContent())?.trim().length ?? 0).toBeGreaterThan(0);
      }
    });
  });
}

test.describe("lista producentów przekierowana (spec 0090 AC-14)", () => {
  test("/producers, profil producenta i /verified-manufacturers dają 308 bez parametrów", async ({ request }) => {
    const cases = [
      ["/pl/producers", "/pl"],
      ["/de/producers/0b6c1a4e-1111-4222-8333-444455556666", "/de"],
      ["/pl/verified-manufacturers?q=dom", "/pl/results"],
    ] as const;
    for (const [from, to] of cases) {
      const response = await request.get(from, { maxRedirects: 0 });
      expect(response.status(), from).toBe(308);
      expect(new URL(response.headers().location, "http://x").pathname).toBe(to);
      expect(new URL(response.headers().location, "http://x").search).toBe("");
    }
  });
});
