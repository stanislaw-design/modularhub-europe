import { expect, type Page } from "@playwright/test";

// Wspólne kroki e2e dla kreatora wyceny (spec 0095): wybór ścieżki na starcie, klik w krok paska
// i wysłanie oferty z formularza. Klik w krok jest ponawiany do skutku, bo w trybie dev strona bywa
// widoczna przed hydratacją.
export async function goToStep(page: Page, step: number, heading: string) {
  await expect(async () => {
    await page.getByRole("button", { name: new RegExp(`^${step}\. `) }).click();
    await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
}

const STEP_HEADINGS = { 1: "Cena", 2: "Zakres", 3: "Logistyka", 4: "Warunki", 5: "Podsumowanie i wysyłka" } as const;

// Otwiera stronę kreatora; nowa oferta zaczyna od ekranu wyboru, więc wybiera formularz.
export async function openQuoteWizard(page: Page, path: string) {
  await page.goto(path);
  await startFormIfAsked(page);
}

// Strona kreatora jest już otwarta (np. po kliku w link): wybiera formularz, gdy stoi ekran wyboru.
export async function startFormIfAsked(page: Page) {
  const choice = page.getByRole("button", { name: /Wypełnij formularz krok po kroku/ });
  const price = page.locator("#quote-total-price");
  await expect(choice.or(price)).toBeVisible({ timeout: 60_000 });
  if (await choice.isVisible()) {
    await expect(async () => {
      if (await choice.isVisible()) await choice.click();
      await expect(price).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 60_000 });
  }
}

export type QuoteFill = { price?: string; scope?: string; validUntil?: string };

// Wypełnia pola obowiązkowe w krokach 1, 2 i 4 (tylko te, które podano).
export async function fillQuoteRequired(page: Page, fill: QuoteFill) {
  if (fill.price !== undefined) {
    await goToStep(page, 1, STEP_HEADINGS[1]);
    await page.locator("#quote-total-price").fill(fill.price);
  }
  if (fill.scope !== undefined) {
    await goToStep(page, 2, STEP_HEADINGS[2]);
    await page.locator("#quote-scope-included").fill(fill.scope);
  }
  if (fill.validUntil !== undefined) {
    await goToStep(page, 4, STEP_HEADINGS[4]);
    await page.locator("#quote-valid-until").fill(fill.validUntil);
  }
}

// Przechodzi do kroku 5 i klika „Wyślij wycenę” (nie czeka na wynik).
export async function clickSubmitQuote(page: Page) {
  await goToStep(page, 5, STEP_HEADINGS[5]);
  await page.getByRole("button", { name: "Wyślij wycenę" }).click();
}

export async function expectQuoteSent(page: Page) {
  await expect(page.getByRole("heading", { name: "Wycena wysłana" })).toBeVisible({ timeout: 30_000 });
}

// Cała ścieżka: otwarcie, pola obowiązkowe, wysyłka, potwierdzenie.
export async function sendQuoteFromWizard(page: Page, path: string, fill: Required<QuoteFill>) {
  await openQuoteWizard(page, path);
  await fillQuoteRequired(page, fill);
  await clickSubmitQuote(page);
  await expectQuoteSent(page);
}
