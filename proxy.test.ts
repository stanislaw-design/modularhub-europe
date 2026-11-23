import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// `createMiddleware(routing)` runs at proxy.ts's module top level and reads
// this mock's return value immediately, so it must exist before proxy.ts
// (and its `next-intl/middleware` import) is instantiated — vi.hoisted lifts
// this above the mocked import, unlike a plain `const` (see LanguageSwitcher.test.tsx
// for the lazier case where a plain const is enough).
const { intlMiddlewareMock } = vi.hoisted(() => ({
  intlMiddlewareMock: vi.fn(() => new Response(null, { status: 200, headers: { "x-intl-middleware": "reached" } })),
}));

vi.mock("next-intl/middleware", () => ({
  default: () => intlMiddlewareMock,
}));

import { config, proxy } from "./proxy";

beforeEach(() => {
  intlMiddlewareMock.mockClear();
});

function request(path: string): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`);
}

describe("proxy (spec 0028)", () => {
  describe("unrecognized locale segment (AC-3)", () => {
    it("redirects a two-letter segment next-intl won't recognize to the default locale, keeping the rest of the path", () => {
      const response = proxy(request("/fr/klient"));

      expect(response.status).toBe(307);
      expect(new URL(response.headers.get("location")!).pathname).toBe("/pl/klient");
      expect(intlMiddlewareMock).not.toHaveBeenCalled();
    });

    it("redirects a bare unrecognized locale segment with no further path", () => {
      const response = proxy(request("/fr"));

      expect(new URL(response.headers.get("location")!).pathname).toBe("/pl");
    });

    it("does not treat a recognized locale as unrecognized", () => {
      proxy(request("/en/results"));

      expect(intlMiddlewareMock).toHaveBeenCalledTimes(1);
    });

    it("treats de as a recognized locale, not an unrecognized segment (spec 0028 German extension)", () => {
      proxy(request("/de/results"));

      expect(intlMiddlewareMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("old customer route redirects (spec 0036 AC-5)", () => {
    it("redirects an old customer route to its new address, keeping the query string, with a 308", () => {
      const response = proxy(request("/pl/klient/wyniki?sizeMin=80"));

      expect(response.status).toBe(308);
      const location = new URL(response.headers.get("location")!);
      expect(location.pathname).toBe("/pl/results");
      expect(location.search).toBe("?sizeMin=80");
      expect(intlMiddlewareMock).not.toHaveBeenCalled();
    });

    it("redirects the bare /klient home page to just the locale prefix", () => {
      const response = proxy(request("/pl/klient"));

      expect(new URL(response.headers.get("location")!).pathname).toBe("/pl");
    });

    it("sends the old panel inquiries path to the quotes list in one hop (spec 0090 AC-14)", () => {
      const response = proxy(request("/pl/klient/panel/zapytania/inq-42"));

      expect(new URL(response.headers.get("location")!).pathname).toBe("/pl/panel/quotes");
    });

    it("redirects /logowanie to /login", () => {
      const response = proxy(request("/pl/logowanie?callbackUrl=%2Fpl%2Fresults"));

      const location = new URL(response.headers.get("location")!);
      expect(location.pathname).toBe("/pl/login");
      expect(location.search).toBe("?callbackUrl=%2Fpl%2Fresults");
    });

    it("does not redirect a route that is already at its new address", () => {
      proxy(request("/pl/results"));

      expect(intlMiddlewareMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("old producer route redirects (spec 0036 AC-3, AC-5)", () => {
    it("redirects an old producer route to its new address with a 308", () => {
      const response = proxy(request("/pl/producent/panel/zapytania?status=open"));

      expect(response.status).toBe(308);
      const location = new URL(response.headers.get("location")!);
      expect(location.pathname).toBe("/pl/producer/panel/inquiries");
      expect(location.search).toBe("?status=open");
      expect(intlMiddlewareMock).not.toHaveBeenCalled();
    });

    it("redirects the bare /producent landing page to /producer", () => {
      const response = proxy(request("/pl/producent"));

      expect(new URL(response.headers.get("location")!).pathname).toBe("/pl/producer");
    });

    it("redirects the product edit page, moving the segment that comes after the dynamic id", () => {
      const response = proxy(request("/pl/producent/panel/produkty/prod-7/edytuj"));

      expect(new URL(response.headers.get("location")!).pathname).toBe(
        "/pl/producer/panel/products/prod-7/edit"
      );
    });

    it("does not redirect a producer route that is already at its new address", () => {
      proxy(request("/pl/producer/panel/inquiries"));

      expect(intlMiddlewareMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("admin panel stays Polish-only (AC-1)", () => {
    it("redirects /en/internal/... to /pl/internal/...", () => {
      const response = proxy(request("/en/internal/products"));

      expect(new URL(response.headers.get("location")!).pathname).toBe("/pl/internal/products");
      expect(intlMiddlewareMock).not.toHaveBeenCalled();
    });

    it("redirects /nl/internal/... to /pl/internal/...", () => {
      const response = proxy(request("/nl/internal/products"));

      expect(new URL(response.headers.get("location")!).pathname).toBe("/pl/internal/products");
    });

    it("redirects /de/internal/... to /pl/internal/... (spec 0028 German extension)", () => {
      const response = proxy(request("/de/internal/products"));

      expect(new URL(response.headers.get("location")!).pathname).toBe("/pl/internal/products");
    });

    it("does not redirect /pl/internal/... (already the default locale)", () => {
      proxy(request("/pl/internal/products"));

      expect(intlMiddlewareMock).toHaveBeenCalledTimes(1);
    });

    it("does not redirect a non-internal route under a recognized non-default locale", () => {
      proxy(request("/en/producer"));

      expect(intlMiddlewareMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("cases and inquiries merge into one list (spec 0055 AC-14)", () => {
    it("redirects the old /internal/cases list to /internal/cases-and-inquiries, with a 308", () => {
      const response = proxy(request("/pl/internal/cases"));

      expect(response.status).toBe(308);
      expect(new URL(response.headers.get("location")!).pathname).toBe("/pl/internal/cases-and-inquiries");
    });

    it("redirects the old /internal/inquiries list to /internal/cases-and-inquiries, with a 308", () => {
      const response = proxy(request("/pl/internal/inquiries"));

      expect(response.status).toBe(308);
      expect(new URL(response.headers.get("location")!).pathname).toBe("/pl/internal/cases-and-inquiries");
    });

    it("redirects a non-default locale straight through to /pl/internal/cases-and-inquiries in one hop", () => {
      const response = proxy(request("/en/internal/cases"));

      expect(response.status).toBe(308);
      expect(new URL(response.headers.get("location")!).pathname).toBe("/pl/internal/cases-and-inquiries");
    });

    it("does not redirect the case detail page /internal/cases/[id] (AC-14: stays as is)", () => {
      proxy(request("/pl/internal/cases/case-123"));

      expect(intlMiddlewareMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("old internal route redirects, merged with the language lock (spec 0036 AC-4, AC-5)", () => {
    it("redirects an old internal segment under the default locale straight to the new segment, with a 308", () => {
      const response = proxy(request("/pl/internal/zapytania"));

      expect(response.status).toBe(308);
      expect(new URL(response.headers.get("location")!).pathname).toBe("/pl/internal/inquiries");
    });

    it("redirects an old internal segment under a non-default locale in a single hop to /pl, not through the old segment", () => {
      const response = proxy(request("/en/internal/zapytania"));

      expect(response.status).toBe(308);
      expect(new URL(response.headers.get("location")!).pathname).toBe("/pl/internal/inquiries");
    });

    it("preserves the dynamic product id while renaming the segment", () => {
      const response = proxy(request("/en/internal/produkty/prod-9"));

      expect(new URL(response.headers.get("location")!).pathname).toBe("/pl/internal/products/prod-9");
    });
  });

  it("hands every other request to the next-intl middleware unchanged", () => {
    const req = request("/pl/results?sizeMin=80");
    const response = proxy(req);

    expect(intlMiddlewareMock).toHaveBeenCalledWith(req);
    expect(response.headers.get("x-intl-middleware")).toBe("reached");
  });
});

// Spec 0079 AC-4: /ingest (PostHog) nigdy nie przechodzi przez proxy.ts.
describe("retired individual purchase routes (spec 0090 AC-14)", () => {
  function location(path: string) {
    const response = proxy(request(path));
    expect(response.status).toBe(308);
    expect(intlMiddlewareMock).not.toHaveBeenCalled();
    return new URL(response.headers.get("location")!);
  }

  it.each(["pl", "de", "en", "nl"])("redirects /%s/inquiry to the ModularProjects request in the same language", (locale) => {
    const target = location(`/${locale}/inquiry`);
    expect(target.pathname).toBe(`/${locale}/project-request`);
  });

  it("redirects a nested /inquiry path and drops the old query string", () => {
    const target = location("/pl/inquiry/sent?projects=abc&country=DE");
    expect(target.pathname).toBe("/pl/project-request");
    expect(target.search).toBe("");
  });

  it("sends the old Polish /klient/zapytanie straight to the target in one hop", () => {
    const target = location("/pl/klient/zapytanie?projects=abc");
    expect(target.pathname).toBe("/pl/project-request");
    expect(target.search).toBe("");
  });

  it("sends /inquiry/claim to the quotes list, not to the request form (checked before /inquiry)", () => {
    const target = location("/pl/inquiry/claim/token-1?x=1");
    expect(target.pathname).toBe("/pl/panel/quotes");
    expect(target.search).toBe("");
  });

  // Kawałek 5.
  it.each([
    ["/pl/panel/inquiries", "/pl/panel/quotes"],
    ["/de/panel/inquiries/abc?welcome=1", "/de/panel/quotes"],
    ["/pl/fulfillment?inquiry=1", "/pl/panel/quotes"],
    ["/nl/plot", "/nl"],
    ["/pl/plot/x?y=1", "/pl"],
    ["/pl/klient/panel/zapytania", "/pl/panel/quotes"],
    ["/pl/klient/realizacja", "/pl/panel/quotes"],
    ["/pl/klient/dzialka", "/pl"],
  ])("redirects %s with 308 to %s in one hop", (from, to) => {
    const response = proxy(request(from));
    expect(response.status).toBe(308);
    const target = new URL(response.headers.get("location")!);
    expect(target.pathname).toBe(to);
    expect(target.search).toBe("");
  });

  it("does not catch panel paths that merely start with the same letters", () => {
    proxy(request("/pl/panel/inquiries-help"));
    proxy(request("/pl/plotka"));
    expect(intlMiddlewareMock).toHaveBeenCalledTimes(2);
  });

  it("does not catch a path that only starts with the same letters", () => {
    proxy(request("/pl/inquiry-help"));
    expect(intlMiddlewareMock).toHaveBeenCalledTimes(1);
  });

  it("does not touch /project-request itself", () => {
    proxy(request("/pl/project-request?inspiration=%2Fpl%2Fproject%2Fx"));
    expect(intlMiddlewareMock).toHaveBeenCalledTimes(1);
  });
  // Kawałek 2: porównanie i ulubione.
  it.each(["pl", "de"])("redirects /%s/compare to the inspiration wall and drops the selection", (locale) => {
    const target = location(`/${locale}/compare?projects=a,b&kind=sauna`);
    expect(target.pathname).toBe(`/${locale}/results`);
    expect(target.search).toBe("");
  });

  it.each(["pl", "de"])("redirects /%s/panel/favorites to the investor's requests", (locale) => {
    expect(location(`/${locale}/panel/favorites`).pathname).toBe(`/${locale}/panel/quotes`);
  });

  it("sends the old Polish /klient/panel/ulubione straight to /panel/quotes in one hop", () => {
    expect(location("/pl/klient/panel/ulubione").pathname).toBe("/pl/panel/quotes");
  });

  // Kawałek 4: producenci i dawna lista zweryfikowanych producentów.
  it.each(["pl", "de"])("redirects /%s/producers and a producer profile to the home page of the language", (locale) => {
    expect(location(`/${locale}/producers`).pathname).toBe(`/${locale}`);
    const profile = location(`/${locale}/producers/0b6c1a4e-1111-4222-8333-444455556666?tab=models`);
    expect(profile.pathname).toBe(`/${locale}`);
    expect(profile.search).toBe("");
  });

  it.each(["pl", "de"])("redirects /%s/verified-manufacturers to the inspiration wall, dropping filters", (locale) => {
    const target = location(`/${locale}/verified-manufacturers?q=dom&family=dom`);
    expect(target.pathname).toBe(`/${locale}/results`);
    expect(target.search).toBe("");
  });

  it("leaves /producer (the producer landing page) and its registration alone", () => {
    proxy(request("/pl/producer"));
    proxy(request("/pl/producer/registration"));
    expect(intlMiddlewareMock).toHaveBeenCalledTimes(2);
  });

  it("does not catch /comparemore or the producer panel", () => {
    proxy(request("/pl/comparemore"));
    proxy(request("/pl/producer/panel"));
    expect(intlMiddlewareMock).toHaveBeenCalledTimes(2);
  });
});

describe("proxy matcher", () => {
  const pattern = new RegExp(`^${config.matcher[0]}$`);

  it("excludes /ingest paths", () => {
    expect(pattern.test("/ingest/e/")).toBe(false);
    expect(pattern.test("/ingest/static/array.js")).toBe(false);
  });

  it("still matches normal pages", () => {
    expect(pattern.test("/pl/sauna")).toBe(true);
  });
});

// Tymczasowo jedyną stroną Outdoor TV są ekrany komercyjne (OUTDOOR_TV_PATH, lib/product-family-groups.ts).
describe("outdoor TV results redirect", () => {
  it("sends /results?family=outdoor-tv to the commercial displays page in the same locale, dropping the query", () => {
    const response = proxy(request("/de/results?family=outdoor-tv&sort=price-asc"));

    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/de/commercial-displays");
    expect(location.search).toBe("");
    expect(intlMiddlewareMock).not.toHaveBeenCalled();
  });

  it("leaves results for other families alone", () => {
    proxy(request("/pl/results?family=kontenery-modulowe"));

    expect(intlMiddlewareMock).toHaveBeenCalledTimes(1);
  });

  it("does not redirect single outdoor TV product pages, which stay reachable by direct link", () => {
    proxy(request("/pl/outdoor-tv/premium-lift-szafka-z-podnosnikiem-tv-ogrodowego"));

    expect(intlMiddlewareMock).toHaveBeenCalledTimes(1);
  });
});
