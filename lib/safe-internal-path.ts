// Spec 0087 (AC-1, AC-6, AC-18): jedyny sposób przyjmowania `callbackUrl` i `from` z adresu.
// Zwraca ścieżkę wewnątrz tej samej strony albo `undefined`. Samo `startsWith("/")` przepuszcza
// `//evil.com` (adres względny do schematu), a przeglądarka zamienia `\` na `/` i usuwa tabulatory
// oraz znaki nowej linii, więc `/\evil.com` i `/\t/evil.com` też prowadzą na obcą domenę.

const MAX_LENGTH = 2000;
const PROBE_ORIGIN = "https://internal.invalid";

export interface SafeInternalPathOptions {
  // Obcina `?…` i `#…` (dla `page_path` zgłoszenia: parametry mogą nieść tokeny).
  stripQuery?: boolean;
}

export function safeInternalPath(value: unknown, options: SafeInternalPathOptions = {}): string | undefined {
  if (typeof value !== "string") return undefined;
  if (value.length === 0 || value.length > MAX_LENGTH) return undefined;
  if (!value.startsWith("/")) return undefined;
  if (value.startsWith("//") || value.startsWith("/\\")) return undefined;
  // Znaki sterujące, spacje i odwrotny ukośnik nigdzie w ścieżce.
  if (/[\u0000- \u007f\\]/.test(value)) return undefined;

  let parsed: URL;
  try {
    parsed = new URL(value, PROBE_ORIGIN);
  } catch {
    return undefined;
  }
  if (parsed.origin !== PROBE_ORIGIN) return undefined;

  if (options.stripQuery) return parsed.pathname;
  return value;
}
