import * as Sentry from "@sentry/nextjs";
import { waitUntil } from "@vercel/functions";
import type { ErrorContext } from "./types";

const SENTRY_FLUSH_TIMEOUT_MS = 2000;

// The only sanctioned way to report an error (AC-5). Never throws and never blocks the
// caller (AC-6): capture is fire and forget, and on the server it is flushed inside
// `waitUntil()` before the function is allowed to suspend — an unawaited Sentry call can
// otherwise be silently dropped when Vercel freezes the function right after the response
// is sent. On the client, Sentry's browser transport flushes on its own.
//
// Uses `@vercel/functions`' `waitUntil()` rather than Next's own `after()`: this module is
// imported from both server code and the client `global-error.tsx` boundary, and Next's
// bundler statically forbids `next/server`'s `after` from reaching any module in a Client
// Component's graph, even behind a runtime `typeof window` check.
export function captureError(error: unknown, context: ErrorContext = {}): string | undefined {
  try {
    const normalized = error instanceof Error ? error : new Error(String(error));
    let eventId: string | undefined;

    Sentry.withScope((scope) => {
      if (context.path) scope.setTag("path", context.path);
      if (context.role) scope.setTag("role", context.role);
      if (context.area) scope.setTag("area", context.area);
      if (context.section) scope.setTag("section", context.section);
      const userId = context.userId ?? context.distinctId;
      if (userId) scope.setUser({ id: userId });
      eventId = Sentry.captureException(normalized) || undefined;
    });

    if (typeof window === "undefined") {
      waitUntil(
        Sentry.flush(SENTRY_FLUSH_TIMEOUT_MS).catch((flushError) => {
          console.error("[observability] Sentry flush failed", flushError);
        })
      );
    } else if (eventId) {
      rememberErrorId(eventId);
    }

    return eventId;
  } catch (captureFailure) {
    console.error("[observability] captureError failed", captureFailure);
    return undefined;
  }
}

// Spec 0087 AC-18: ostatni identyfikator błędu zgłoszonego w tej karcie (pamięć modułu, tylko w
// przeglądarce). Własna pamięć zamiast `Sentry.lastEventId()`, bo ta zwraca ostatnie zdarzenie
// karty bez względu na wiek, a zgłoszenie ma dostać tylko świeży błąd (do 10 minut).
export const RECENT_ERROR_MAX_AGE_MS = 10 * 60 * 1000;
let recentError: { id: string; at: number } | null = null;

function rememberErrorId(id: string): void {
  recentError = { id, at: Date.now() };
}

export function getRecentErrorId(now: number = Date.now()): string | undefined {
  if (!recentError) return undefined;
  if (now - recentError.at > RECENT_ERROR_MAX_AGE_MS) return undefined;
  return recentError.id;
}

// Czyszczone po wysłaniu zgłoszenia, żeby identyfikator nie przykleił się do kolejnego.
export function clearRecentErrorId(): void {
  recentError = null;
}
