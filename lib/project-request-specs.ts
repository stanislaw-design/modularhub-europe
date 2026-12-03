import { z } from "zod";
import { PRODUCT_FAMILIES } from "@/lib/product-technical-specs";
import { getPgErrorCode, getPgErrorMessage } from "@/lib/db/pg-error";

// Duże zamówienia B2B (spec 0037). families jest jsonb na project_request
// (AC-1, AC-12), walidowane tu na granicy aplikacji, ten sam wzorzec co
// lib/product-technical-specs.ts (spec 0022); egzekwowane też przez CHECK
// project_request_families_not_empty w bazie (obrona w głąb, na wypadek
// wstawienia z pominięciem tej walidacji).
export const projectRequestFamiliesSchema = z
  .array(z.enum(PRODUCT_FAMILIES))
  .min(1, "Wybierz przynajmniej jedną rodzinę produktu.");

// Powielone ręcznie z lib/db/schema.ts (projectTypeEnum).
export const PROJECT_TYPES = [
  "resort",
  "holiday-park",
  "housing-development",
  "student-housing",
  "senior-living",
  "workforce-accommodation",
  "other",
] as const;

// Znormalizowany e mail (małe litery, przycięty) przed każdym zapisem/odczytem
// porównawczym na project_request/bulk_product_inquiry (AC-7, AC-10, spec
// 0037 Key invariants) — jedno miejsce, żeby submitProjectRequest,
// submitBulkProductInquiry i linkRequestsToClientOnLogin nigdy nie rozjechały się.
export function normalizeContactEmail(email: string): string {
  return email.trim().toLowerCase();
}

// Krótka, własna lista domen jednorazowych (spec 0062 AC-1): nie weryfikacja
// tożsamości, tylko kosmetyczna etykieta "dane kontaktowe wyglądają
// kompletne". Domena spoza tej listy + podany telefon => "complete"; inaczej
// "new". Ustawiane raz w submitProjectRequest, nigdy przeliczane później
// (spec 0062 Key invariants).
const DISPOSABLE_EMAIL_DOMAINS = new Set([
  "mailinator.com",
  "tempmail.com",
  "temp-mail.org",
  "guerrillamail.com",
  "10minutemail.com",
  "yopmail.com",
  "trashmail.com",
  "throwawaymail.com",
  "fakeinbox.com",
  "discard.email",
]);

export function computeTrustSignal(contactEmail: string, contactPhone: string | null | undefined): "new" | "complete" {
  const domain = contactEmail.split("@")[1]?.toLowerCase().trim();
  const isDisposableDomain = !domain || DISPOSABLE_EMAIL_DOMAINS.has(domain);
  const hasPhone = Boolean(contactPhone && contactPhone.trim().length > 0);
  return !isDisposableDomain && hasPhone ? "complete" : "new";
}

// Limit nierozstrzygniętych dużych zamówień na e mail (spec 0037 AC-10, 0070 AC-38,
// od spec 0092 AC-16 piętnaście). Prawdziwą granicą jest wyzwalacz w bazie (drizzle/0014,
// 0056, 0079), ta stała służy licznikowi, tekstom w interfejsie i liczeniu `remaining`.
export const BULK_REQUEST_EMAIL_LIMIT = 15;

export const BULK_REQUEST_EMAIL_LIMIT_ERROR =
  "Masz już 15 nierozstrzygniętych zgłoszeń na ten adres e mail. Poczekaj na odpowiedź albo zamknij jedno z nich, zanim wyślesz kolejne.";

// SQLSTATE P0001 to trigger enforce_bulk_request_email_limit()
// (drizzle/0014_bulk_request_limit_and_audit.sql), zawsze z tym jednym
// komunikatem — odróżnia limit od każdego innego błędu zapisu. getPgErrorCode
// (nie samo error.code, patrz lib/db/pg-error.ts) odpakowuje prawdziwy kod
// spod DrizzleQueryError.cause — bez tego ta funkcja nigdy nie dopasowywała
// (/debug, /check verify spec 0037: czwarte zgłoszenie było poprawnie
// blokowane w bazie, ale użytkownik widział ogólny błąd zamiast tego komunikatu).
//
// Spec 0092: wyzwalacz numeru pozycji grupy też rzuca P0001 (`project_request_group_full`),
// więc przy znanym komunikacie rozstrzyga jego treść. Bez komunikatu (dubel testowy) zostaje
// samo SQLSTATE, jak dotąd.
export function isBulkRequestEmailLimitError(error: unknown): boolean {
  if (getPgErrorCode(error) !== "P0001") return false;
  const message = getPgErrorMessage(error);
  return message === undefined || message.includes("bulk_request_email_limit_exceeded");
}

export function isProjectRequestGroupFullError(error: unknown): boolean {
  return getPgErrorCode(error) === "P0001" && (getPgErrorMessage(error) ?? "").includes("project_request_group_full");
}
