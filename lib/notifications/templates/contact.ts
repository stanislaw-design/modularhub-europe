// Przykładowe dane kontaktowe i adres firmy w stopce maili (spec 0051
// follow-up: design feedback). Mock, żeby nie zapomnieć podmienić na
// prawdziwe przed startem — patrz `## Follow-up` w docs/specs/0051.../index.md.
export const SUPPORT_EMAIL = "info@modularhubeurope.com";
// Spec 0088: numer pochodzi z jednej stałej w lib/support-contact.ts.
export { SUPPORT_PHONE } from "@/lib/support-contact";
export const COMPANY_ADDRESS_LINES = ["ModularHub Europe Sp. z o.o.", "ul. Przykładowa 12, 00-001 Warszawa"];

// Spec 0087 AC-13: publiczna strona Pomocy w stopce każdego maila. Bez prefiksu języka:
// `proxy.ts` sam dobiera język odbiorcy.
export function helpPageUrl(): string {
  return `${(process.env.AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "")}/help`;
}
