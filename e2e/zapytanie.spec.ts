import { expect, test } from "@playwright/test";

// Spec 0090 AC-14: stary formularz /inquiry (ścieżka klienta indywidualnego) jest wyłączony
// i przekierowuje na stałe na jedno zapytanie ModularProjects. Kod strony zostaje do kroku
// porządkowego, ale nikt już na nią nie trafia.
test.describe("/pl/inquiry is retired", () => {
  for (const locale of ["pl", "de"]) {
    test(`/${locale}/inquiry answers 308 to /${locale}/project-request`, async ({ request }) => {
      const response = await request.get(`/${locale}/inquiry?projects=abc&country=DE`, { maxRedirects: 0 });
      expect(response.status()).toBe(308);
      expect(new URL(response.headers().location, "http://x").pathname).toBe(`/${locale}/project-request`);
      expect(new URL(response.headers().location, "http://x").search).toBe("");
    });
  }

  test("the old Polish /klient/zapytanie lands on the target in one hop", async ({ request }) => {
    const response = await request.get("/pl/klient/zapytanie?projects=abc", { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(new URL(response.headers().location, "http://x").pathname).toBe("/pl/project-request");
  });

  test("a visitor following an old link ends on the ModularProjects form", async ({ page }) => {
    await page.goto("/pl/inquiry?projects=abc", { timeout: 60_000 });
    await expect(page).toHaveURL(/\/pl\/project-request$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});
