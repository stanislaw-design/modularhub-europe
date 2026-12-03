import { z } from "zod";
import { auth } from "@/auth";
import { getClientIdForUser } from "@/lib/db/queries";
import { getMatchedProducersForRequest } from "@/lib/db/project-request-matching";
import { UPLOAD_TOKEN_TTL_MS, type InquiryKind } from "@/lib/inquiry-attachment-specs";
import { createUploadToken } from "@/lib/inquiry-attachment-token";
import { captureError } from "@/lib/observability";
import { normalizeContactEmail } from "@/lib/project-request-specs";

// Wspólne kawałki akcji zapytań ModularProjects: pojedynczego (lib/project-request-actions.ts)
// i grupy z kreatora (lib/project-request-group-actions.ts, spec 0092). Zwykły moduł, nie
// "use server", więc nic stąd nie staje się akcją wywoływaną z przeglądarki.

// Spec 0070 AC-9: język strony, na której złożono zapytanie, zapisywany jako contact_locale
// i używany do maili do klienta.
export const CONTACT_LOCALES = ["pl", "en", "de", "nl"] as const;
export const contactLocaleSchema = z
  .string()
  .optional()
  .transform((value) => (value && (CONTACT_LOCALES as readonly string[]).includes(value) ? value : "pl"));
export const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Nieprawidłowa data.");

// Spec 0070: zalogowany klient nie wpisuje danych drugi raz, formularz bierze je
// z konta. Zapytanie wiąże się z kontem od razu (clientId), ale tylko gdy
// podany e mail jest e mailem z sesji: zmieniony adres traktujemy jak zapytanie
// anonimowe, które dowiąże się przy logowaniu tym adresem (spec 0037, AC-7).
export async function resolveSignedInClientId(contactEmail: string): Promise<string | null> {
  const session = await auth();
  if (!session || session.user.role !== "client" || !session.user.email) return null;
  if (normalizeContactEmail(session.user.email) !== contactEmail) return null;
  return getClientIdForUser(session.user.id);
}

// Liczba producentów, którzy widzą nowe zapytanie (spec 0070 AC-10), do alertu
// "brak dopasowanych". Best effort: błąd liczenia nie może zepsuć już zapisanego
// zapytania, więc zwraca undefined i trafia do Sentry.
export async function countMatchedProducers(projectRequestId: string): Promise<number | undefined> {
  try {
    return (await getMatchedProducersForRequest(projectRequestId)).length;
  } catch (error) {
    captureError(error, { path: "submitProjectRequest:countMatchedProducers" });
    return undefined;
  }
}

// Błąd wystawienia tokenu (np. brak AUTH_SECRET) nie może cofnąć już zapisanego zapytania.
export function issueUploadToken(kind: InquiryKind, inquiryId: string, ttlMs: number = UPLOAD_TOKEN_TTL_MS): string | undefined {
  try {
    return createUploadToken(kind, inquiryId, new Date(), ttlMs);
  } catch (error) {
    captureError(error, { path: "issueUploadToken" });
    return undefined;
  }
}
