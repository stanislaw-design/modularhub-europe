// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

const captureException = vi.fn();
vi.mock("@sentry/nextjs", () => ({
  withScope: (fn: (scope: unknown) => void) =>
    fn({ setTag: vi.fn(), setUser: vi.fn() }),
  captureException: (...args: unknown[]) => captureException(...args),
  flush: vi.fn(() => Promise.resolve(true)),
}));
vi.mock("@vercel/functions", () => ({ waitUntil: vi.fn() }));

import { captureError, clearRecentErrorId, getRecentErrorId, RECENT_ERROR_MAX_AGE_MS } from "./errors";

describe("captureError i ostatni identyfikator błędu (spec 0087 AC-18)", () => {
  afterEach(() => {
    clearRecentErrorId();
    captureException.mockReset();
  });

  it("zwraca identyfikator zdarzenia i zapamiętuje go w przeglądarce", () => {
    captureException.mockReturnValue("abc123");
    expect(captureError(new Error("boom"))).toBe("abc123");
    expect(getRecentErrorId()).toBe("abc123");
  });

  it("nie zwraca identyfikatora starszego niż 10 minut", () => {
    captureException.mockReturnValue("old");
    captureError(new Error("boom"));
    expect(getRecentErrorId(Date.now() + RECENT_ERROR_MAX_AGE_MS + 1000)).toBeUndefined();
  });

  it("czyści identyfikator po wysłaniu zgłoszenia", () => {
    captureException.mockReturnValue("x");
    captureError(new Error("boom"));
    clearRecentErrorId();
    expect(getRecentErrorId()).toBeUndefined();
  });

  it("nigdy nie rzuca, gdy Sentry zawiedzie", () => {
    captureException.mockImplementation(() => {
      throw new Error("sentry down");
    });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(captureError(new Error("boom"))).toBeUndefined();
    spy.mockRestore();
  });
});
