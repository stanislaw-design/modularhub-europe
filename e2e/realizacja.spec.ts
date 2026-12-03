import { expect, test } from "@playwright/test";

// Spec 0090 AC-14 (kawałek 5): realizacja jest wyłączona razem ze ścieżką klienta
// indywidualnego; adres przekierowuje 308 na listę zapytań inwestora (wymaga sesji).
test.describe("/fulfillment is retired", () => {
  for (const path of [
    "/pl/fulfillment",
    "/de/fulfillment?project=prj-modulor-family-90",
    "/pl/klient/realizacja?project=x",
    "/pl/panel/inquiries",
    "/pl/panel/inquiries/abc?welcome=1",
    "/pl/klient/panel/zapytania",
    "/pl/inquiry/claim/token-1",
  ]) {
    test(`${path} answers 308 to the quotes list in the same language`, async ({ request }) => {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status()).toBe(308);
      expect(new URL(response.headers().location, "http://x").pathname).toBe(`/${path.split("/")[1]}/panel/quotes`);
    });
  }
});
