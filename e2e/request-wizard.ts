import { expect, type Page } from "@playwright/test";

// Spec 0092 kawałek 2: wspólny krok testów e2e, które składają zapytanie przez kreator
// (/project-request) jako „Mam projekt”: jedna pozycja „Własny projekt” bez koszyka.
export interface OwnProjectRequest {
  name: string;
  email: string;
  countryCode?: string;
  projectType?: string;
  familyLabel?: string;
  units: number;
}

export async function startOwnProjectRequest(page: Page, request: OwnProjectRequest) {
  await page.goto("/pl/project-request");
  await page.evaluate(() => localStorage.removeItem("mh.requestCart.v1"));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Informacje ogólne" })).toBeVisible({ timeout: 90_000 });
  await page.locator("#rw-country").selectOption(request.countryCode ?? "PL");
  await page.locator("#rw-type").selectOption(request.projectType ?? "resort");
  await page.getByRole("button", { name: "Dalej: pozycje" }).click();
  await expect(page.getByRole("heading", { name: "Pozycje" })).toBeVisible();
  const position = page.locator("li[id^='pos-']").first();
  await position.getByRole("button", { name: request.familyLabel ?? "Dom", exact: true }).click();
  await position.getByRole("textbox", { name: "Liczba sztuk" }).fill(String(request.units));
  return position;
}

export async function finishRequest(page: Page, request: Pick<OwnProjectRequest, "name" | "email">) {
  await page.getByRole("button", { name: "Dalej: kontakt" }).click();
  await expect(page.getByRole("heading", { name: "Kontakt i wysyłka" })).toBeVisible();
  await page.locator("#rw-name").fill(request.name);
  await page.locator("#rw-email").fill(request.email);
  await page.getByRole("button", { name: /^Wyślij zapytanie/ }).click();
}
