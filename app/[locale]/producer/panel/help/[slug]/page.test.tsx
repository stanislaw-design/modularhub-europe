import { beforeEach, describe, expect, it, vi } from "vitest";

const requireSessionMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/panel-session", () => ({
  requirePanelProducerSession: (...args: unknown[]) => requireSessionMock(...args),
}));

const trackEventMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/observability", () => ({
  trackEvent: (...args: unknown[]) => trackEventMock(...args),
}));

// notFound() w Next.js rzuca; tu rzuca rozpoznawalny błąd, żeby test mógł go złapać.
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import ProducerHelpTutorialPage, { generateMetadata } from "./page";

function call(slug: string, src?: string, locale = "pl") {
  return ProducerHelpTutorialPage({
    params: Promise.resolve({ locale, slug }),
    searchParams: Promise.resolve({ src }),
  });
}

beforeEach(() => {
  requireSessionMock.mockReset().mockResolvedValue({ user: { id: "user-1" } });
  trackEventMock.mockReset();
});

// Spec 0091 AC-6, AC-20.
describe("ProducerHelpTutorialPage", () => {
  it("AC-6: wymaga sesji producenta z adresem poradnika jako powrotem po logowaniu", async () => {
    await call("first-offer");
    expect(requireSessionMock).toHaveBeenCalledWith("pl", "/pl/producer/panel/help/first-offer");
  });

  it("AC-6: nieznany slug daje 404 i nie wysyła zdarzenia", async () => {
    await expect(call("nieznany")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(trackEventMock).not.toHaveBeenCalled();
  });

  it("AC-6: błąd sesji (przekierowanie) zatrzymuje stronę przed zdarzeniem", async () => {
    requireSessionMock.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(call("first-offer")).rejects.toThrow("NEXT_REDIRECT");
    expect(trackEventMock).not.toHaveBeenCalled();
  });

  it.each(["help", "board", "dashboard", "email"])("AC-20: wysyła help_tutorial_opened ze źródłem %s", async (src) => {
    await call("first-offer", src);
    expect(trackEventMock).toHaveBeenCalledTimes(1);
    expect(trackEventMock).toHaveBeenCalledWith("help_tutorial_opened", { slug: "first-offer", source: src }, "user-1");
  });

  it("AC-20: brak src albo nieznana wartość daje źródło direct", async () => {
    await call("getting-started");
    await call("getting-started", "<script>alert(1)</script>");
    expect(trackEventMock.mock.calls.map((callArgs) => callArgs[1])).toEqual([
      { slug: "getting-started", source: "direct" },
      { slug: "getting-started", source: "direct" },
    ]);
  });

  it("AC-20: zdarzenie niesie tylko slug i źródło, bez treści wyszukiwania ani danych osobowych", async () => {
    await call("first-offer", "board");
    const [, properties] = trackEventMock.mock.calls[0]!;
    expect(Object.keys(properties as object).sort()).toEqual(["slug", "source"]);
  });

  it("zwraca stronę poradnika z treścią w zapasowym języku dla en", async () => {
    const element = (await call("first-offer", undefined, "en")) as { props: { isFallbackLocale: boolean; locale: string; selfPath: string } };
    expect(element.props.isFallbackLocale).toBe(true);
    expect(element.props.locale).toBe("en");
    expect(element.props.selfPath).toBe("/en/producer/panel/help/first-offer");
  });

  it("AC-6: metadane mają noindex i tytuł poradnika", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "pl", slug: "first-offer" }) });
    expect(metadata.title).toBe("Jak złożyć pierwszą ofertę");
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});
