import { expect, test } from "@playwright/test";

test.describe("/pl/project/[id]", () => {
  test("renders sections in the specced order and links from the results list (AC-1, AC-2, AC-3)", async ({
    page,
  }) => {
    // First navigation of the run can hit Next dev's cold on-demand compile for
    // this route; a generous timeout here avoids depending on some earlier test
    // in the file having already warmed the server.
    await page.goto("/pl/results", { timeout: 60_000 });
    await page.getByRole("link", { name: "Zobacz szczegóły projektu Modulor Family 90" }).click();

    await expect(page).toHaveURL(/\/pl\/project\/prj-modulor-family-90$/);
    await expect(page.getByRole("heading", { level: 1, name: "Modulor Family 90" })).toBeVisible();

    const headingOrder = await page.getByRole("heading", { level: 2 }).allTextContents();
    expect(headingOrder).toEqual([
      "Efektywność energetyczna",
      "Warunki komercyjne",
      "Producent",
    ]);

    // Spec 0092 AC-2: model trafia do koszyka zapytania bez zmiany strony.
    const add = page.getByRole("button", { name: /^Dodaj .* do zapytania$/ }).first();
    await add.click();
    await expect(page.getByRole("button", { name: /^Usuń .* z zapytania$/ }).first()).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("request-cart-bar")).toContainText("1 inspiracja");
    // Spec 0090 AC-8: bez serca ulubionych i bez "Porównaj z innym domem".
    await expect(page.getByRole("button", { name: /ulubion/i })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Porównaj z innym domem" })).toHaveCount(0);
  });

  test("hides sections with no source data, without an empty placeholder (AC-4)", async ({ page }) => {
    await page.goto("/pl/project/prj-modulor-compact-56");

    await expect(page.getByRole("heading", { name: "Certyfikaty" })).toHaveCount(0);
    await expect(page.getByText("Kwalifikuje się do zgłoszenia uproszczonego")).toHaveCount(0);
    await expect(page.getByText("Nie kwalifikuje się do zgłoszenia uproszczonego")).toHaveCount(0);
  });

  // Spec 0090 AC-7, AC-22: po jednej opublikowanej stronie każdej rodziny (dane dev) i
  // /commercial-displays: żadnej kwoty w EUR i żadnego Offer w JSON-LD.
  for (const path of [
    "/pl/project/aldea",
    "/pl/sauna/cocospa-bergen-300",
    "/pl/outdoor-kitchen/compact-240",
    "/pl/outdoor-tv/custom-lift-szafka-z-podnosnikiem-tv-na-zamowienie",
    "/pl/commercial-displays",
  ]) {
    test(`shows no amount and no Offer on ${path} (spec 0090 AC-7, AC-22)`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);

      await expect(page.locator("main")).not.toContainText("€");
      await expect(page.getByRole("button", { name: /ulubion/i })).toHaveCount(0);
      for (const script of await page.locator('script[type="application/ld+json"]').allTextContents()) {
        expect(script).not.toContain('"offers"');
      }
    });
  }

  test("returns Next.js's standard 404 for an unknown project id (AC-6)", async ({ page }) => {
    const response = await page.goto("/pl/project/nieistniejace-id");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Nie ma takiej strony" })).toBeVisible();
  });

  // Spec 0082 AC-5: klient nie widzi żadnej oceny zgodności, z krajem w adresie ani bez.
  test("never shows a compliance panel or status, with or without ?country= (spec 0082 AC-5)", async ({
    page,
  }) => {
    // Prawdziwy produkt z katalogu: pierwszy link karty na liście wyników.
    await page.goto("/pl/results");
    const productPath = new URL((await page.locator("article a[href*='/project/']").first().getAttribute("href")) ?? "", page.url()).pathname;
    for (const url of [`${productPath}?country=DE`, `${productPath}?country=BE`, productPath]) {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByText(/Zgodność prawna w/)).toHaveCount(0);
      await expect(page.getByText("Wymaga dodatkowych dokumentów")).toHaveCount(0);
      await expect(page.getByText(/Dopuszczone prawnie/)).toHaveCount(0);
    }
  });

  test("gives two different projects distinct metadata, canonical and JSON-LD (AC-9)", async ({ page }) => {
    await page.goto("/pl/project/prj-modulor-family-90");
    const titleA = await page.title();
    const canonicalA = await page.locator('link[rel="canonical"]').getAttribute("href");
    const ldA = await page.locator('script[type="application/ld+json"]').textContent();

    await page.goto("/pl/project/prj-baltyk-loft-120");
    const titleB = await page.title();
    const canonicalB = await page.locator('link[rel="canonical"]').getAttribute("href");
    const ldB = await page.locator('script[type="application/ld+json"]').textContent();

    expect(titleA).not.toBe(titleB);
    expect(canonicalA).not.toBe(canonicalB);
    expect(ldA).not.toBe(ldB);

    const parsedA = JSON.parse(ldA ?? "{}");
    expect(parsedA["@type"]).toBe("Product");
    expect(parsedA.offers.lowPrice).toBeGreaterThan(0);

    const parsedB = JSON.parse(ldB ?? "{}");
    // prj-baltyk-loft-120 has priceOnRequest: true, so JSON-LD must not claim a fixed price.
    expect(parsedB.offers).toBeUndefined();
  });
});
