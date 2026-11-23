import { render, screen } from "@testing-library/react";
import type { Session } from "next-auth";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMockProject } from "@/test/fixtures/project";
import { resolveAsyncTree } from "@/test/resolve-async-tree";

// Same boundary mocks as ResultCard.test.tsx / internal/products/[id]/page.test.tsx.
vi.mock("@/lib/favorite-actions", () => ({ toggleFavorite: vi.fn() }));
// BulkProductInquiryModal (rendered only when volumeProfile is set, but
// statically imported regardless) imports lib/project-request-actions, which
// imports lib/observability -> @sentry/nextjs, unresolvable under Vitest.
vi.mock("@/lib/project-request-actions", () => ({ submitBulkProductInquiry: vi.fn() }));
vi.mock("@/lib/panel-login-link-actions", () => ({ requestPanelLoginLink: vi.fn() }));
vi.mock("@/lib/inquiry-attachment-actions", () => ({ requestInquiryAttachmentUpload: vi.fn(), confirmInquiryAttachment: vi.fn() }));
// ProjectGalleryTabs nests an async Server Component (ProjectGalleryThumbnails)
// inside a "use client" gallery/lightbox wrapper several levels down —
// resolve-async-tree.ts's documented limitation (it only resolves a not-yet-run
// async Server Component when it is NOT nested inside a hook using component's
// own returned JSX). Unrelated to spec 0058 (this page never touched the
// gallery), stubbed out so the routing/metadata behavior under test isn't
// blocked by a pre-existing test-infra gap in a different area.
const galleryTabsPropsMock = vi.hoisted(() => vi.fn());
vi.mock("@/components/klient/ProjectGalleryTabs", () => ({
  ProjectGalleryTabs: (props: unknown) => {
    galleryTabsPropsMock(props);
    return null;
  },
}));

const authMock = vi.hoisted(() => vi.fn<() => Promise<Session | null>>());
vi.mock("@/components/analytics/PageviewAttribution", () => ({ PageviewAttribution: () => null }));
vi.mock("@/auth", () => ({ auth: authMock }));

class RedirectSignal extends Error {}
class PermanentRedirectSignal extends Error {}
class NotFoundSignal extends Error {}
const redirectMock = vi.fn((url: string) => {
  throw new RedirectSignal(url);
});
const permanentRedirectMock = vi.fn((url: string) => {
  throw new PermanentRedirectSignal(url);
});
const notFoundMock = vi.fn(() => {
  throw new NotFoundSignal("not-found");
});
vi.mock("next/navigation", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/navigation")>();
  return {
    ...actual,
    redirect: (url: string) => redirectMock(url),
    permanentRedirect: (url: string) => permanentRedirectMock(url),
    notFound: () => notFoundMock(),
    // FavoriteButton/ProjectVariantSelect ("use client") read these outside a real app router.
    useSearchParams: () => new URLSearchParams(),
    usePathname: () => "/pl/project/pomerania-40",
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  };
});

const getProjectBySlugOrIdMock = vi.fn();
const getEligibilityByCountryMock = vi.fn();
const getProducerVolumeProfileMock = vi.fn();
const getProductComplianceAssessmentsMock = vi.fn();
const getProductOptionLayoutsMock = vi.fn();
vi.mock("@/lib/data/projects", () => ({
  getProductOptionLayouts: (...args: unknown[]) => getProductOptionLayoutsMock(...args),
  getProjectBySlugOrId: (...args: unknown[]) => getProjectBySlugOrIdMock(...args),
  getEligibilityByCountry: (...args: unknown[]) => getEligibilityByCountryMock(...args),
  getProducerVolumeProfile: (...args: unknown[]) => getProducerVolumeProfileMock(...args),
  getProductComplianceAssessments: (...args: unknown[]) => getProductComplianceAssessmentsMock(...args),
}));

const getCountriesMock = vi.fn();
vi.mock("@/lib/data/countries", () => ({ getCountries: () => getCountriesMock() }));

const getProducerByIdMock = vi.fn();
vi.mock("@/lib/data/producers", () => ({ getProducerById: (...args: unknown[]) => getProducerByIdMock(...args) }));

const getClientIdForUserMock = vi.fn();
const getFavoritedProductIdsMock = vi.fn();
const getProductOptionGroupsMock = vi.fn();
vi.mock("@/lib/db/queries", () => ({
  getClientIdForUser: (...args: unknown[]) => getClientIdForUserMock(...args),
  getFavoritedProductIds: (...args: unknown[]) => getFavoritedProductIdsMock(...args),
  getProductOptionGroups: (...args: unknown[]) => getProductOptionGroupsMock(...args),
  // Spec 0081: stylistyki i treść producenta, w tych testach brak (strona jak dla innych producentów).
  getInteriorStylesForProduct: async () => [],
  getProducerContentItems: async () => [],
}));

import ProjektPage, { generateMetadata } from "./page";

const PUBLISHED_ID = "792bff0a-0848-4581-94cf-034b6dbf2a85";

beforeEach(() => {
  redirectMock.mockClear();
  permanentRedirectMock.mockClear();
  notFoundMock.mockClear();
  getProjectBySlugOrIdMock.mockReset();
  getEligibilityByCountryMock.mockReset().mockResolvedValue([]);
  getProducerVolumeProfileMock.mockReset().mockResolvedValue(null);
  getProductComplianceAssessmentsMock.mockReset().mockResolvedValue([]);
  getCountriesMock.mockReset().mockResolvedValue([]);
  getProducerByIdMock.mockReset().mockResolvedValue(null);
  getClientIdForUserMock.mockReset();
  getFavoritedProductIdsMock.mockReset();
  getProductOptionGroupsMock.mockReset().mockResolvedValue([]);
  getProductOptionLayoutsMock.mockReset().mockResolvedValue(new Map());
  galleryTabsPropsMock.mockClear();
  authMock.mockReset().mockResolvedValue(null);
});

async function renderPage(slug: string, searchParams: Record<string, string> = {}, locale = "pl") {
  const element = await ProjektPage({
    params: Promise.resolve({ locale, slug }),
    searchParams: Promise.resolve(searchParams),
  });
  render(await resolveAsyncTree(element));
}

describe("ProjektPage (spec 0058)", () => {
  it("returns notFound when no project matches the slug or id", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(null);

    await expect(renderPage("nieistniejacy-slug")).rejects.toThrow();
    expect(notFoundMock).toHaveBeenCalled();
  });

  it("redirects to /outdoor-tv when the resolved product is that family (spec 0056 AC-6, carries slug per AC-6)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(
      createMockProject({ id: PUBLISHED_ID, family: "outdoor-tv", slug: "econo-lift" }),
    );

    await expect(renderPage(PUBLISHED_ID)).rejects.toThrow();
    expect(redirectMock).toHaveBeenCalledWith("/pl/outdoor-tv/econo-lift");
  });

  // Spec 0061 AC-11: a spa-modulowe/sauna product never renders here either,
  // the mirror image of the outdoor-tv guard above.
  it("redirects to /sauna when the resolved product is spa-modulowe/sauna (spec 0061 AC-11)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(
      createMockProject({
        id: PUBLISHED_ID,
        family: "spa-modulowe",
        spaSubcategory: "sauna",
        slug: "relax-550",
      }),
    );

    await expect(renderPage(PUBLISHED_ID)).rejects.toThrow();
    expect(redirectMock).toHaveBeenCalledWith("/pl/sauna/relax-550");
  });

  // Spec 0061 AC-2 zero regression: spa-modulowe/jacuzzi keeps rendering
  // here unchanged, only sauna gets its own route.
  it("does not redirect a spa-modulowe/jacuzzi product (spec 0061 Decision, zero regression)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(
      createMockProject({
        id: PUBLISHED_ID,
        family: "spa-modulowe",
        spaSubcategory: "jacuzzi",
        slug: "bubble-9",
        name: "Bubble 9",
      }),
    );

    await renderPage("bubble-9");

    expect(redirectMock).not.toHaveBeenCalled();
  });

  // AC-4: entering by id once the product already has a slug issues a
  // permanent (308) redirect to the canonical slug address, preserving the
  // rest of the query string untouched.
  it("permanently redirects id -> slug, preserving the query string (AC-4)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(
      createMockProject({ id: PUBLISHED_ID, family: "dom", slug: "pomerania-40" }),
    );

    await expect(renderPage(PUBLISHED_ID, { wariant: "pod-klucz" })).rejects.toThrow();
    expect(permanentRedirectMock).toHaveBeenCalledWith("/pl/project/pomerania-40?wariant=pod-klucz");
  });

  it("does not redirect when the url segment already is the canonical slug", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(
      createMockProject({ id: PUBLISHED_ID, family: "dom", slug: "pomerania-40", name: "Pomerania 40" }),
    );

    await renderPage("pomerania-40");

    expect(permanentRedirectMock).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { level: 1, name: "Pomerania 40" })).toBeInTheDocument();
  });

  // AC-5: a product still mid-wizard (no name yet) has no slug yet either;
  // its id-based address renders normally, no redirect attempted.
  it("renders normally by id, without redirecting, when the product has no slug yet (AC-5)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(
      createMockProject({ id: PUBLISHED_ID, family: "dom", slug: null, name: "Kreator W Toku" }),
    );

    await renderPage(PUBLISHED_ID);

    expect(permanentRedirectMock).not.toHaveBeenCalled();
    expect(redirectMock).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { level: 1, name: "Kreator W Toku" })).toBeInTheDocument();
  });
});

// Dampol-style catalog product: two variants sharing completionStandard =
// 'katalogowy' (spec 0056), distinguished only by variantLabel/id. Before
// spec 0059, no catalog product actually rendered on this route with more
// than one variant (outdoor-tv has its own dedicated route) — this is the
// first time that path is really exercised.
const CATALOG_VARIANT_SMALL_ID = "variant-model-3-small";
const CATALOG_VARIANT_LARGE_ID = "variant-model-3-large";
function createCatalogProject() {
  return createMockProject({
    id: PUBLISHED_ID,
    family: "kontenery-modulowe",
    slug: "dampol-model-3",
    name: "Dampol Model 3",
    priceMin: 27500,
    variants: [
      {
        id: CATALOG_VARIANT_SMALL_ID,
        completionStandard: "katalogowy",
        variantLabel: "20 m²",
        priceMin: 27500,
        currency: "EUR",
        priceOnRequest: false,
        isDefault: true,
        costLineItems: [],
        timelineStages: [],
      },
      {
        id: CATALOG_VARIANT_LARGE_ID,
        completionStandard: "katalogowy",
        variantLabel: "30 m²",
        priceMin: 39999,
        currency: "EUR",
        priceOnRequest: false,
        isDefault: false,
        costLineItems: [],
        timelineStages: [],
      },
    ],
  });
}

describe("ProjektPage (spec 0059: płatne opcje konfiguratora)", () => {
  it("sends every request button to ModularProjects with this page as inspiration, no quantity modal (spec 0090 AC-8)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(createCatalogProject());
    getProductOptionGroupsMock.mockResolvedValue([]);
    getProducerVolumeProfileMock.mockResolvedValue({ verified: true });

    await renderPage("dampol-model-3", { wariant: CATALOG_VARIANT_LARGE_ID });

    // Both the desktop button and the mobile sticky CTA render the same link.
    const requestLinks = screen.getAllByRole("link", { name: "Zapytaj w ModularProjects" });
    expect(requestLinks.length).toBeGreaterThan(0);
    for (const link of requestLinks) {
      expect(link.getAttribute("href")).toMatch(/^\/pl\/project-request\?inspiration=%2Fpl%2Fproject%2F/);
    }
    expect(screen.queryByRole("link", { name: "Wyślij zapytanie" })).toBeNull();
    expect(document.querySelector('a[href*="/inquiry"]')).toBeNull();
    expect(screen.queryByRole("heading", { name: "Potrzebujesz większej ilości?" })).toBeNull();
  });

  // Spec 0090 AC-7, AC-22: strona produktu nie pokazuje żadnej kwoty, także po wyborze wariantu
  // i opcji, a JSON-LD nie ma Offer.
  it("shows no amount and no Offer in JSON-LD for any variant (spec 0090 AC-7, AC-22)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(createCatalogProject());
    getProductOptionGroupsMock.mockResolvedValue([]);

    await renderPage("dampol-model-3", { wariant: CATALOG_VARIANT_LARGE_ID });

    expect(document.body.textContent).not.toMatch(/€|39\s?999|27\s?500/);
    const jsonLd = JSON.parse(document.querySelector('script[type="application/ld+json"]')?.innerHTML ?? "{}");
    expect(jsonLd["@type"]).toBe("Product");
    expect(jsonLd).not.toHaveProperty("offers");
  });

  it("shows the configurator's groups as possible variants, without amounts (AC-1, AC-3, spec 0090 AC-7)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(createCatalogProject());
    getProductOptionGroupsMock.mockResolvedValue([
      {
        id: "g-insulation",
        name: "Poziom ocieplenia",
        sourceName: "Poziom ocieplenia",
        selectionType: "single",
        options: [
          { id: "o-standard", label: "Standard", sourceLabel: "Standard", priceCents: 650000, priceOnRequest: false, isDefault: true },
          { id: "o-premium", label: "Premium", sourceLabel: "Premium", priceCents: 980000, priceOnRequest: false, isDefault: false },
        ],
      },
    ]);

    await renderPage("dampol-model-3", { wariant: CATALOG_VARIANT_SMALL_ID, opcje: "o-premium" });

    expect(screen.getByRole("radiogroup", { name: "Poziom ocieplenia" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Premium" })).toHaveAttribute("aria-checked", "true");
    expect(document.body.textContent).not.toMatch(/€|37\s?300|9\s?800/);
  });

  it("renders without any options UI when the product has no assigned option group (AC-5)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(createCatalogProject());
    getProductOptionGroupsMock.mockResolvedValue([]);

    await renderPage("dampol-model-3", { wariant: CATALOG_VARIANT_SMALL_ID });

    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });

  it("has no favorite heart and no 'compare with another home' link (spec 0090 AC-8)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(createCatalogProject());
    getProductOptionGroupsMock.mockResolvedValue([]);

    await renderPage("dampol-model-3", {});

    expect(screen.queryByRole("button", { name: /ulubion/i })).not.toBeInTheDocument();
    expect(document.querySelector('a[href*="?projects="]')).toBeNull();
    expect(document.querySelector('a[href*="/compare"]')).toBeNull();
  });

  // Follow-up (2026-10-01): kontenery-modulowe never gets a real room layout
  // or cost line items filled in, so the "Układ domu"/"Cena i zakres"
  // placeholders (useful for "dom", AC-8) would just show empty hints with no
  // real content — this family hides them entirely instead.
  it("hides the room layout and cost comparison sections for a catalog container with no room layout or cost line items", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(createCatalogProject());
    getProductOptionGroupsMock.mockResolvedValue([]);

    await renderPage("dampol-model-3", { wariant: CATALOG_VARIANT_SMALL_ID });

    expect(screen.queryByRole("heading", { name: "Układ domu" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Zakres standardów" })).not.toBeInTheDocument();
  });
});

describe("generateMetadata (spec 0058 AC-7)", () => {
  it("returns {} for an outdoor-tv product (this route never metas it)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(createMockProject({ family: "outdoor-tv" }));

    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "pl", slug: "any" }) });
    expect(metadata).toEqual({});
  });

  it("returns {} for a spa-modulowe/sauna product (spec 0061 AC-11, this route never metas it)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(
      createMockProject({ family: "spa-modulowe", spaSubcategory: "sauna" }),
    );

    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "pl", slug: "any" }) });
    expect(metadata).toEqual({});
  });

  it("builds canonical/openGraph off the slug and carries no robots override for a published product", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(
      createMockProject({ family: "dom", slug: "pomerania-40", status: "published", name: "Pomerania 40" }),
    );

    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "pl", slug: "pomerania-40" }) });
    expect(metadata.alternates?.canonical).toBe("/pl/project/pomerania-40");
    expect(metadata.openGraph?.url).toBe("/pl/project/pomerania-40");
    expect(metadata.robots).toBeUndefined();
  });

  it("adds robots noindex/nofollow for a non-published product (AC-7)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(
      createMockProject({ family: "dom", slug: "modulor-28", status: "draft", name: "Modulor 28" }),
    );

    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "pl", slug: "modulor-28" }) });
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("falls back to the id in canonical/openGraph when the product has no slug yet", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(
      createMockProject({ id: PUBLISHED_ID, family: "dom", slug: null, status: "draft", name: "" }),
    );

    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "pl", slug: PUBLISHED_ID }) });
    expect(metadata.alternates?.canonical).toBe(`/pl/project/${PUBLISHED_ID}`);
  });
});

// Spec 0067: strona przekazuje aktywny locale do wszystkich odczytów danych
// tłumaczonych, inaczej en/de/nl dostałyby polskie teksty.
describe("ProjektPage (spec 0067: locale w danych tłumaczonych)", () => {
  it("passes the active locale to the options and producer reads and no longer reads eligibility or compliance (spec 0067 AC-1, AC-2, spec 0082 AC-5)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(createCatalogProject());

    await renderPage("dampol-model-3", { country: "NL" }, "en");

    expect(getProductOptionGroupsMock).toHaveBeenCalledWith(PUBLISHED_ID, "en");
    expect(getProducerByIdMock).toHaveBeenCalledWith(expect.any(String), "en");
    expect(getEligibilityByCountryMock).not.toHaveBeenCalled();
    expect(getProductComplianceAssessmentsMock).not.toHaveBeenCalled();
  });

  it("passes pl for the Polish page (AC-7)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(createCatalogProject());

    await renderPage("dampol-model-3");

    expect(getProductOptionGroupsMock).toHaveBeenCalledWith(PUBLISHED_ID, "pl");
    expect(getProducerByIdMock).toHaveBeenCalledWith(expect.any(String), "pl");
  });
});

// Spec 0069: wersje układu wnętrz wybierane opcją (?opcje=).
describe("ProjektPage (spec 0069: wersje układu wnętrz)", () => {
  const GROUP = {
    id: "g-layout",
    name: "Wersja układu",
    sourceName: "Wersja układu",
    selectionType: "single",
    options: [
      { id: "o-base", label: "Wersja podstawowa", sourceLabel: "Wersja podstawowa", priceCents: 0, priceOnRequest: false, isDefault: true },
      { id: "o-v2", label: "Wersja 2", sourceLabel: "Wersja 2", priceCents: 300000, priceOnRequest: false, isDefault: false },
    ],
  };
  const LAYOUTS = new Map([
    [
      "o-v2",
      {
        optionId: "o-v2",
        floorAreaM2: 91.05,
        rooms: 6,
        bedrooms: 3,
        bathrooms: null,
        roomLayout: [{ name: "Garderoba wersji dwa", areaM2: 4.5, floorLevel: "parter" }],
        description: "Trzy sypialnie i garderoba.",
      },
    ],
  ]);
  const PLANS = [
    { url: "/base.webp", purpose: "product_floor_plan" },
    { url: "/v2.webp", purpose: "product_floor_plan", productOptionId: "o-v2", floorLevel: "parter" },
  ];
  function createBingo() {
    return createMockProject({
      id: PUBLISHED_ID,
      slug: "bingo-a",
      name: "Bingo A",
      floorAreaM2: 82.09,
      rooms: 4,
      roomLayout: [{ name: "Salon bazowy", areaM2: 30, floorLevel: "parter" }],
      documents: PLANS as never,
    });
  }
  function lastGalleryProps() {
    return galleryTabsPropsMock.mock.calls.at(-1)?.[0] as { floorPlans: { url: string }[]; floorPlanVersionLabel?: string };
  }

  it("shows the selected version's rooms, area, description and floor plans (AC-1, AC-2, AC-4)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(createBingo());
    getProductOptionGroupsMock.mockResolvedValue([GROUP]);
    getProductOptionLayoutsMock.mockResolvedValue(LAYOUTS);

    await renderPage("bingo-a", { opcje: "o-v2" });

    expect(screen.getByText("Garderoba wersji dwa")).toBeInTheDocument();
    expect(screen.queryByText("Salon bazowy")).not.toBeInTheDocument();
    // Metraż wersji widać dwa razy: w pasku faktów pod galerią i w sekcji "Układ".
    expect(screen.getAllByText(/91[.,]05\s*m²/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Trzy sypialnie i garderoba.")).toBeInTheDocument();
    expect(lastGalleryProps().floorPlans.map((d) => d.url)).toEqual(["/v2.webp"]);
    expect(lastGalleryProps().floorPlanVersionLabel).toBe("Wersja 2");
  });

  it("falls back to the product's rooms and plans for the default option without its own data (AC-3)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(createBingo());
    getProductOptionGroupsMock.mockResolvedValue([GROUP]);
    getProductOptionLayoutsMock.mockResolvedValue(LAYOUTS);

    await renderPage("bingo-a");

    expect(screen.getByText("Salon bazowy")).toBeInTheDocument();
    expect(screen.queryByText("Trzy sypialnie i garderoba.")).not.toBeInTheDocument();
    expect(lastGalleryProps().floorPlans.map((d) => d.url)).toEqual(["/base.webp"]);
  });

  it("looks exactly as before for a product without layout data on its options (AC-3, AC-9)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(createBingo());
    getProductOptionGroupsMock.mockResolvedValue([GROUP]);

    await renderPage("bingo-a", { opcje: "o-v2" });

    expect(screen.getByText("Salon bazowy")).toBeInTheDocument();
    expect(lastGalleryProps().floorPlans.map((d) => d.url)).toEqual(["/base.webp"]);
  });

  it("keeps the base area and rooms in metadata and JSON-LD whatever ?opcje= says (AC-5)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(createBingo());
    getProductOptionGroupsMock.mockResolvedValue([GROUP]);
    getProductOptionLayoutsMock.mockResolvedValue(LAYOUTS);

    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "pl", slug: "bingo-a" }) });
    expect(metadata.description).toContain("82.09 m²");
    expect(metadata.description).not.toContain("91");

    await renderPage("bingo-a", { opcje: "o-v2" });
    const jsonLd = JSON.parse(document.querySelector('script[type="application/ld+json"]')?.innerHTML ?? "{}");
    expect(JSON.stringify(jsonLd)).not.toContain("91");
  });

  it("passes the active locale to the layout read (AC-6)", async () => {
    getProjectBySlugOrIdMock.mockResolvedValue(createBingo());

    await renderPage("bingo-a", {}, "de");

    expect(getProductOptionLayoutsMock).toHaveBeenCalledWith(PUBLISHED_ID, "de");
  });
});
