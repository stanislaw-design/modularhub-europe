import { COMPANY_ADDRESS_LINES, helpPageUrl, SUPPORT_EMAIL, SUPPORT_PHONE } from "./contact";
import type { TransactionalEmailProps } from "./types";

// Wersja tekstowa TransactionalEmail (design feedback po spec 0051): ta sama
// treść co HTML, bez znaczników. Skrzynki i filtry antyspamowe traktują brak
// wersji tekstowej obok HTML jako sygnał ostrzegawczy, a część klientów
// poczty (i czytniki ekranu) i tak pokazują tylko ją.
export function renderTransactionalEmailText({ heading, body, ctaLabel, ctaHref, badge, reference, items }: TransactionalEmailProps): string {
  const itemLines = (items ?? []).map(
    (item) => `- ${item.title}${item.detail ? ` (${item.detail})` : ""}${item.href ? `: ${item.href}` : ""}`,
  );
  const lines = [
    "Modular Hub Europe",
    "",
    ...(badge ? [`[${badge}]`, ""] : []),
    heading,
    "",
    body,
    "",
    ...(itemLines.length > 0 ? [...itemLines, ""] : []),
    `${ctaLabel}: ${ctaHref}`,
    "",
    "---",
    `Masz pytania albo coś nie zadziałało? Napisz do nas: ${SUPPORT_EMAIL} albo zadzwoń: ${SUPPORT_PHONE}.`,
    `Pomoc: ${helpPageUrl()}`,
    ...(reference ? [`Nr referencyjny: ${reference}`] : []),
    ...COMPANY_ADDRESS_LINES,
  ];
  return lines.join("\n");
}
