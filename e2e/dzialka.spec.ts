import { expect, test } from "@playwright/test";

// Spec 0090 AC-14 (kawałek 5): analiza działki jest wyłączona na stałe, adres
// przekierowuje 308 na stronę główną języka i odrzuca parametry.
test.describe("/plot is retired", () => {
  for (const [path, location] of [
    ["/pl/plot", "/pl"],
    ["/de/plot?projects=prj-modulor-family-90&country=DE&sizeMin=50", "/de"],
    ["/pl/klient/dzialka?projects=x", "/pl"],
  ] as const) {
    test(`${path} answers 308 to ${location}`, async ({ request }) => {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status()).toBe(308);
      expect(new URL(response.headers().location, "http://x").pathname).toBe(location);
    });
  }
});
