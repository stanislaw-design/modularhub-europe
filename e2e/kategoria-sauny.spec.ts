import { expect, test } from "@playwright/test";

// Spec 0068. Liczby saun nie są sprawdzane na sztywno: dev ma ich kilkanaście
// i rosną razem z katalogiem, więc asercje dotyczą kształtu strony i relacji
// (filtr zwęża listę), nie konkretnej liczby.
test.describe("/pl/sauna (spec 0068)", () => {
  test("renders the category page with one h1, no 404, and a self canonical (AC-1, AC-3, AC-4)", async ({ page }) => {
    const response = await page.goto("/pl/sauna");
    expect(response?.status()).toBe(200);

    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Sauny");
    expect(await page.locator("article").count()).toBeGreaterThan(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/pl\/sauna$/);
  });

  test("answers 200 in every locale (AC-1)", async ({ page }) => {
    for (const locale of ["pl", "en", "de", "nl"]) {
      const response = await page.goto(`/${locale}/sauna`);
      expect(response?.status(), locale).toBe(200);
    }
  });

  test("narrows the list with a seating filter and marks the filtered view noindex (AC-7, AC-4)", async ({ page }) => {
    await page.goto("/pl/sauna");
    const all = await page.locator("article").count();

    await page.getByRole("button", { name: "Liczba miejsc" }).click();
    await page.getByRole("option", { name: "6+ miejsc" }).click();
    await page.getByRole("button", { name: "Szukaj" }).click();
    await expect(page).toHaveURL(/seatingMin=6/);
    await expect(page.getByRole("button", { name: "Liczba miejsc" })).toHaveText("6+ miejsc");
    expect(await page.locator("article").count()).toBeLessThanOrEqual(all);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test("ignores invalid params instead of failing (AC-10)", async ({ page }) => {
    const response = await page.goto("/pl/sauna?seatingMin=abc&priceMin=99&producer=abc");
    expect(response?.status()).toBe(200);
    expect(await page.locator("article").count()).toBeGreaterThan(0);
  });

  test("shows an empty state, not a 404, when nothing matches (AC-2)", async ({ page }) => {
    // 8+ miejsc może nie pasować do żadnej sauny; pusty stan nie może być 404.
    const response = await page.goto("/pl/sauna?seatingMin=8");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    if ((await page.locator("article").count()) === 0) {
      await expect(page.getByRole("link", { name: "Wyczyść filtry" }).first()).toHaveAttribute("href", "/pl/sauna");
    }
  });

  // Spec 0090 AC-14, AC-22: porównania i filtra ceny już nie ma; /compare przekierowuje na /results.
  test("has no compare checkbox and no price filter, and /compare redirects to /results (spec 0090)", async ({ page }) => {
    await page.goto("/pl/sauna");
    await expect(page.getByRole("checkbox", { name: /z innymi saunami/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Cena od/ })).toHaveCount(0);
    // Spec 0090 AC-12: tylko filtr liczby miejsc, bez producenta i sortowania.
    await expect(page.getByRole("button", { name: "Producent" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Sortuj" })).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText("€");

    const response = await page.goto("/pl/compare?products=a,b&kind=sauna");
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(/\/pl\/results$/);
  });

  test("links the hero 'Sauny' chip to the category page (AC-6)", async ({ page }) => {
    await page.goto("/pl");
    await page.getByRole("tab", { name: "Więcej niż dom" }).click();
    await page.getByRole("link", { name: "Sauny" }).first().click();
    await expect(page).toHaveURL(/\/pl\/sauna$/);
  });
});
