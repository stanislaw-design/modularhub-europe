// Real schema for the epika Produkcja, spec 0018 ("Prawdziwy model danych").
// All 21 tables are defined now (Foundation), even though most start empty:
// feature 6 onward fill them in one at a time (Tracer Bullet), see spec 0018
// Feature design for the full rationale and per-table notes.
import { sql } from "drizzle-orm";
import type { PendingRegistrationPayload } from "@/lib/auth-shared";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import {
  bigint,
  boolean,
  check,
  customType,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// tsvector nie ma dedykowanego column builder w drizzle-orm (spec 0026, Feature
// design). Read-only: kolumna jest GENERATED ALWAYS AS ... STORED przez Postgres
// (patrz product.searchVector niżej), aplikacja nigdy w nią nie zapisuje.
const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

export const roleEnum = pgEnum("role", ["client", "producer", "admin"]);

export const producerVerificationStatusEnum = pgEnum("producer_verification_status", [
  "not_submitted",
  "pending",
  "approved",
  "rejected",
]);

// Cztery wartości z dzisiejszego mocka, lib/producer-technologies.ts.
export const producerTechnologyEnum = pgEnum("producer_technology", [
  "szkielet-drewniany",
  "modulowa-stal-lekka",
  "plyta-warstwowa-sip",
  "beton-modulowy",
]);

// Orientacyjny wybór przy rejestracji (spec 0040 AC-8), czysto informacyjny,
// odrębny od producerCapacityProfile.unitsPerMonth (dokładna liczba, spec 0037,
// uzupełniana później w panelu).
export const producerProductionScaleEnum = pgEnum("producer_production_scale", [
  "do-10",
  "powyzej-10",
]);

export const productStatusEnum = pgEnum("product_status", ["draft", "published"]);

// "katalogowy" dopisana przez ALTER TYPE ... ADD VALUE (spec 0056 Follow-up):
// slot dla rodzin katalogowych o stałej, gotowej ofercie (outdoor-tv i
// przyszłe podobne), gdzie warianty różnią się czymś innym niż standard
// wykończenia domu (np. rozmiar TV) i nie mają z góry znanej, zamkniętej
// listy wartości. Wszystkie warianty jednego produktu mogą dzielić tę samą
// wartość enum naraz — prawdziwym identyfikatorem wariantu jest wtedy
// productVariant.variantLabel (wolny tekst), nie completionStandard; patrz
// product_variant_product_standard_unique niżej, który celowo wyklucza tę
// wartość ze swojej reguły unikalności.
export const completionStandardEnum = pgEnum("completion_standard", [
  "surowy-zamkniety",
  "deweloperski",
  "pod-klucz",
  "katalogowy",
]);

// "wynajem-hotel" dopisana przez ALTER TYPE ... ADD VALUE (spec 0041 AC-6),
// ten sam wzorzec co productTranslationLocaleEnum wyżej — Postgres nie ma
// DROP VALUE, więc to jednokierunkowe rozszerzenie.
export const productCategoryEnum = pgEnum("product_category", [
  "caloroczny",
  "rekreacyjny-caloroczny",
  "mobilny",
  "wynajem-hotel",
]);

// Rodzina produktu, niezależna od category (spec 0022). Bez wartości
// domyślnej celowo: każdy insert, w tym ręczny przez Neon MCP (funkcja 7),
// musi jawnie podać family (spec 0022 AC-1). "pergola" zastąpiona przez
// "kontenery-modulowe" (spec 0039): przebudowa typu, nie dopisanie wartości
// obok starej — Postgres nie ma ALTER TYPE ... DROP VALUE. "outdoor-tv"
// dopisana przez ALTER TYPE ... ADD VALUE (partnerstwo reseller MirageVision
// Outdoor TVs & Displays, nazwa robocza — katalog/technicalSpecs jeszcze nie
// ustalone, ta rodzina celowo wyłączona z publishedTechnicalSpecsSchemaByFamily/
// TECHNICAL_FIELDS_BY_FAMILY do czasu ustalenia szczegółów).
export const productFamilyEnum = pgEnum("product_family", [
  "dom",
  "spa-modulowe",
  "kontenery-modulowe",
  "outdoor-tv",
  // Kuchnie ogrodowe (spec 0086): rodzina tylko do prezentacji, dane wyłącznie ze skryptu importu.
  "outdoor-kitchen",
]);

// en/nl/de: polski zostaje na product.name/description samym, jako tekst
// źródłowy (spec 0028 Decision) — ten enum nigdy nie nosi "pl". "de" dopisana
// przez ALTER TYPE ... ADD VALUE (spec 0028 rozszerzenie o niemiecki, ten sam
// wzorzec co productFamilyEnum wyżej) — Postgres nie ma DROP VALUE, więc to
// jednokierunkowe rozszerzenie, nie przebudowa typu.
export const productTranslationLocaleEnum = pgEnum("product_translation_locale", ["en", "nl", "de"]);

// Spec 0059: grupa opcji konfiguratora jest "single" (dokładnie jedna
// zaznaczona opcja, np. poziom ocieplenia) albo "multi" (niezależne
// przełączniki, np. kominek, klimatyzacja) — patrz productOptionGroup niżej.
export const productOptionSelectionTypeEnum = pgEnum("product_option_selection_type", ["single", "multi"]);

export const spaSubcategoryEnum = pgEnum("spa_subcategory", ["sauna", "jacuzzi", "wellness-combo"]);

// Zastępuje dawny pergolaSubcategoryEnum (spec 0039): trzy zastosowania
// kontenera modułowego, każde z własnym kształtem technicalSpecs (patrz
// lib/product-technical-specs.ts) zamiast jednego wspólnego na rodzinę.
export const containerSubcategoryEnum = pgEnum("container_subcategory", [
  "gastronomiczne",
  "uslugowe",
  "mieszkalne",
]);

// Współdzielony przez product_country_eligibility, plot_analysis_result i
// producer_export_readiness (patrz spec 0018 Rationale: ten sam kształt
// {status, reason}, ale trzy osobne tabele bo różne klucze biznesowe).
export const eligibilityStatusEnum = pgEnum("eligibility_status", [
  "approved",
  "conditional",
  "blocked",
]);

export const inquiryStatusEnum = pgEnum("inquiry_status", ["open", "offered", "closed"]);

// Zarządzany przepływ doradczy (spec 0048). `stage` to maszyna stanów sprawy,
// `legacy_direct` to dotychczasowe zapytania wysyłane prosto do producenta.
export const caseStageEnum = pgEnum("case_stage", [
  "nowe",
  "rozmowa",
  "brief_do_zatwierdzenia",
  "producenci_odpowiadaja",
  "porownanie_w_przygotowaniu",
  "porownanie_gotowe",
  "finalista_wybrany",
  "wspolne_ustalenia",
  "zamkniete_bez_wyboru",
  "legacy_direct",
]);

export const caseWaitingOnEnum = pgEnum("case_waiting_on", ["client", "advisor", "producer"]);

export const caseClosedReasonEnum = pgEnum("case_closed_reason", [
  "brak_ofert",
  "klient_zrezygnowal",
  "poza_obszarem",
  "do_b2b",
  "inny",
]);

export const channelKindEnum = pgEnum("channel_kind", ["klient_doradca", "producent_doradca", "wspolny"]);

export const messageAuthorKindEnum = pgEnum("message_author_kind", ["client", "advisor", "producer", "system"]);

// Podsumowanie potrzeb sprawy doradczej (spec 0048 AC-12). "confirmed" i
// "missing" to też jedyne dwa stany, jakie zapisuje karta startowa lub karta
// doradcy (AC-40): wybór opcji daje confirmed, "nie wiem" daje missing.
export const caseFieldStateEnum = pgEnum("case_field_state", [
  "confirmed",
  "assumption",
  "missing",
  "not_applicable",
]);

export const caseFieldSourceEnum = pgEnum("case_field_source", ["client_card", "client_form", "advisor"]);

export const messageTypeEnum = pgEnum("message_type", [
  "text",
  "question_card",
  "answer",
  "file_request",
  "file",
  "brief_preview",
  "brief_approval",
  "consent",
  "alternative_proposal",
  "system_notice",
]);

export const offerStatusEnum = pgEnum("offer_status", [
  "active",
  "accepted",
  "rejected",
  "superseded",
]);

export const orderStageEnum = pgEnum("order_stage", [
  "produkcja",
  "transport",
  "montaz",
  "odbior",
  "gwarancja",
]);

export const paymentPurposeEnum = pgEnum("payment_purpose", [
  "plot_analysis_fee",
  "platform_commission",
]);

export const paymentStatusEnum = pgEnum("payment_status", [
  "pending",
  "paid",
  "failed",
  "refunded",
]);

// "product_realization_photo" dopisana przez ALTER TYPE ... ADD VALUE (spec
// 0041 AC-9), odróżniona od "product_photo" (wizualizacje/marketing).
// "product_specification" dopisana tak samo (spec 0049 AC-6): jeden plik PDF
// specyfikacji na produkt, zawsze productVariantId = NULL.
// "ai_source_pdf" jest martwa od spec 0050 (AC-38 do AC-40): Postgres nie
// pozwala usunąć pojedynczej wartości enum bez przebudowy typu, więc zostaje
// w typie na stałe, ale nowy kreator już jej nie zapisuje.
// "product_sales_pdf" dopisana tak samo jak "product_specification" (spec
// 0050 AC-25, AC-26): opcjonalny PDF sprzedażowy, ten sam wzorzec co
// specyfikacja (najwyżej jeden aktywny plik na produkt).
// "project_quote_pdf" dopisana tak samo (spec 0063 AC-5): opcjonalny PDF
// wyceny na tablicy ogłoszeń B2B, jedyny purpose trzymany w prywatnym
// kubełku R2 (lib/storage/private-r2-client.ts), nigdy w publicznym.
export const documentPurposeEnum = pgEnum("document_purpose", [
  "product_photo",
  "product_floor_plan",
  "order_stage",
  "company_verification",
  "producer_photo",
  "product_realization_photo",
  "ai_source_pdf",
  "product_specification",
  "product_sales_pdf",
  "project_quote_pdf",
]);

export const aiExtractionStatusEnum = pgEnum("ai_extraction_status", [
  "uploading",
  "queued",
  "scanning",
  "extracting",
  "normalizing",
  "review_ready",
  "applying",
  "applied",
  "cancel_requested",
  "cancelled",
  "failed",
]);

export const aiExtractionStageEnum = pgEnum("ai_extraction_stage", [
  "upload",
  "queue",
  "security_scan",
  "document_intelligence",
  "model_extraction",
  "normalization",
  "review",
  "apply",
]);

export const aiPdfKindEnum = pgEnum("ai_pdf_kind", ["text", "scan", "mixed"]);
export const aiOcrStatusEnum = pgEnum("ai_ocr_status", ["pending", "processing", "ready", "failed"]);
export const aiCandidateOriginEnum = pgEnum("ai_candidate_origin", [
  "extracted",
  "inferred",
  "generated",
  "translated",
]);
export const aiConfidenceEnum = pgEnum("ai_confidence", ["high", "medium", "low"]);
export const aiEvidenceTypeEnum = pgEnum("ai_evidence_type", ["source", "context"]);
export const aiDecisionTypeEnum = pgEnum("ai_decision_type", [
  "accepted",
  "manual",
  "rejected",
  "not_applicable",
  "keep_current",
  "overwrite_changed",
]);
export const aiTranslationStatusEnum = pgEnum("ai_translation_status", [
  "queued",
  "processing",
  "ready",
  "failed",
  "superseded",
]);
export const aiTranslationLocaleEnum = pgEnum("ai_translation_locale", ["en", "de", "nl"]);
export const aiDocumentIssueStageEnum = pgEnum("ai_document_issue_stage", [
  "security_scan",
  "document_intelligence",
  "model_extraction",
  "normalization",
]);
export const aiObservationReviewStatusEnum = pgEnum("ai_observation_review_status", [
  "unreviewed",
  "acknowledged",
  "dismissed",
]);
export const aiSupportAccessResultEnum = pgEnum("ai_support_access_result", ["granted", "denied", "used", "failed"]);

export const auditActionEnum = pgEnum("audit_action", ["create", "update", "delete"]);

// Duże zamówienia B2B (spec 0037).
export const bulkRequestStatusEnum = pgEnum("bulk_request_status", [
  "open",
  "quoted",
  // Spec 0070: podsumowanie opublikowane klientowi (między quoted a accepted).
  "published",
  "accepted",
  "closed",
  // Spec 0094: zapytanie niezweryfikowanego inwestora czeka na zatwierdzenie admina. Żadna lista
  // statusów producenta go nie zawiera (lib/project-request-statuses.ts).
  "pending_review",
]);

// Spec 0070: powód zamknięcia dużego zamówienia.
export const bulkCloseReasonEnum = pgEnum("bulk_close_reason", [
  "client_cancelled",
  "no_offers",
  "expired",
  "staff_closed",
]);

// Spec 0070: tryb ceny w ofercie (netto lub brutto), wynik zwycięskiego producenta
// i rodzaj wyjątku admina od reguły dopasowania.
export const quotePriceTaxModeEnum = pgEnum("quote_price_tax_mode", ["net", "gross"]);
// Spec 0095 AC-25: oferta z formularza albo sam PDF (bez ceny i pól w bazie).
export const projectQuoteKindEnum = pgEnum("project_quote_kind", ["form", "pdf_only"]);
export const quoteProducerOutcomeEnum = pgEnum("quote_producer_outcome", ["signed", "no_agreement", "withdrew"]);
export const projectRequestOverrideModeEnum = pgEnum("project_request_override_mode", ["include", "exclude"]);

// Tablica ogłoszeń B2B (spec 0062 AC-1): etykieta kosmetyczna, nigdy
// weryfikacja tożsamości przez ModularHub ("complete" znaczy tylko "dane
// kontaktowe wyglądają kompletne"). Ustawiana raz w submitProjectRequest,
// nigdy przeliczana później.
export const trustSignalEnum = pgEnum("trust_signal", ["new", "complete"]);

export const clientVerificationStatusEnum = pgEnum("client_verification_status", [
  "not_submitted",
  "pending",
  "approved",
  "rejected",
]);

// Pięć statusów pozycji kosztowej wariantu (spec 0041 AC-2): nigdy puste,
// aplikacja czytająca te dane nigdy nie zgaduje statusu z braku wartości.
export const costLineItemStatusEnum = pgEnum("cost_line_item_status", [
  "w-cenie",
  "obowiazkowa-doplata",
  "opcja",
  "po-stronie-klienta",
  "do-wyceny",
]);

// Pięć etapów realizacji, jeden wiersz na (product_variant, stage_key)
// (spec 0041 AC-3).
export const productTimelineStageKeyEnum = pgEnum("product_timeline_stage_key", [
  "formalnosci",
  "produkcja",
  "transport",
  "montaz",
  "wykonczenie",
]);

export const projectTypeEnum = pgEnum("project_type", [
  "resort",
  "holiday-park",
  "housing-development",
  "student-housing",
  "senior-living",
  "workforce-accommodation",
  "other",
]);

// Spec 0075: parametry izolacji przegród, posadowienie, planowane użytkowanie.
export const envelopeElementEnum = pgEnum("envelope_element", [
  "wall",
  "roof",
  "floor_ground",
  "floor_air",
  "window",
  "glazing",
  "door",
]);
export const envelopeQuantityEnum = pgEnum("envelope_quantity", ["u_value", "rc_value"]);
export const envelopeMethodEnum = pgEnum("envelope_method", [
  "calculation",
  "lab_test",
  "manufacturer_declaration",
]);
export const foundationStatusEnum = pgEnum("foundation_status", ["permanent", "temporary"]);
export const intendedUseEnum = pgEnum("intended_use", ["year_round", "seasonal"]);
// Spec 0092 AC-10: opcjonalna etykieta pliku inwestora (pozycji albo wspólnego).
export const attachmentLabelEnum = pgEnum("attachment_label", [
  "interior",
  "facade",
  "layout",
  "materials",
  "site",
  "other",
]);

// ---------------------------------------------------------------------------
// Dictionary: country
// ---------------------------------------------------------------------------

export const country = pgTable("country", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// Auth.js (v5, adapter Drizzle) core tables. Column shape follows the
// adapter's own convention, extended only with `role` on users (AC-6);
// wiring the actual adapter is feature 6, not this schema.
// ---------------------------------------------------------------------------

export const users = pgTable("users", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").notNull().unique(),
  emailVerified: timestamp("emailVerified", { mode: "date" }),
  image: text("image"),
  role: roleEnum("role").notNull(),
  // Brakowało w spec 0018 (przewidział tylko migawkę telefonu na inquiry).
  // Wspólne dla klienta i producenta, zbierane raz przy rejestracji (spec 0023).
  phone: text("phone").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  // Spec 0055: blokada dotyczy wyłącznie producentów, wymuszone w akcji
  // serwerowej, nie tu (CHECK zależny od innej kolumny utrudniałby migracje).
  blockedAt: timestamp("blocked_at", { withTimezone: true }),
  blockedBy: text("blocked_by").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
  blockedReason: text("blocked_reason"),
  // Spec 0087: ukrycie przewodnika „Pierwsze kroki” (per osoba, nie per firma) i
  // jednorazowy mail powitalny (warunkowy zapis chroni przed podwójną wysyłką).
  onboardingGuideHiddenAt: timestamp("onboarding_guide_hidden_at", { withTimezone: true }),
  welcomeEmailSentAt: timestamp("welcome_email_sent_at", { withTimezone: true }),
});

// Dane z formularza rejestracji do chwili potwierdzenia e mailem (spec 0023
// Key invariants): users/client/producer powstają dopiero przy pierwszym
// udanym logowaniu, ten wiersz jest wtedy kasowany. Zapobiega zajęciu cudzego
// NIP/e maila przez niepotwierdzone konto.
export const pendingRegistration = pgTable("pending_registration", {
  email: text("email").primaryKey(),
  role: roleEnum("role").notNull(),
  payload: jsonb("payload").$type<PendingRegistrationPayload>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (table) => [
    uniqueIndex("accounts_provider_account_unique").on(table.provider, table.providerAccountId),
  ],
);

export const sessions = pgTable("sessions", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.identifier, table.token] })],
);

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

export const producer = pgTable("producer", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => users.id),
  nip: text("nip").notNull().unique(),
  name: text("name").notNull(),
  countryCode: text("country_code")
    .notNull()
    .references(() => country.code),
  rating: real("rating"),
  reviewCount: integer("review_count").notNull().default(0),
  // Nullable od spec 0040: formularz rejestracji przestał je zbierać (AC-8);
  // istniejące konta nietknięte, nowe konta mają NULL do czasu ekranu edycji
  // profilu producenta (spec 0040 Follow-up).
  technology: producerTechnologyEnum("technology"),
  // Orientacyjna skala produkcji zbierana przy rejestracji (spec 0040 AC-8),
  // bez wpływu na żadną inną regułę czy walidację.
  productionScale: producerProductionScaleEnum("production_scale"),
  verificationStatus: producerVerificationStatusEnum("verification_status")
    .notNull()
    .default("not_submitted"),
  // Trzy pola zaufania na kartę projektu (spec 0042 AC-9, AC-10), wpisywane
  // ręcznie przez Neon MCP jak reszta danych producenta w tym etapie. Puste
  // showroomVisitAvailable renderuje się jako "do potwierdzenia", nigdy jako
  // ciche "nie" (patrz components/klient/ProducerCard.tsx).
  inquiryResponseTimeLabel: text("inquiry_response_time_label"),
  showroomVisitAvailable: boolean("showroom_visit_available"),
  showroomVisitNote: text("showroom_visit_note"),
  // Generic producer bio (spec 0056 AC-9); any producer may use it, not just
  // a reseller partner. Empty renders as an absent section (never a blank one).
  description: text("description"),
  // Język maili o dużych zamówieniach do producenta (spec 0077 AC-29), niezależny od języka
  // interfejsu panelu. Domyślnie pl, więc istniejące konta nic nie zauważają (AC-33).
  communicationLocale: text("communication_locale").notNull().default("pl"),
  // Producent marki własnej ModularHub (spec 0086 AC-4, AC-18): nie pojawia się na żadnej
  // publicznej liście producentów, nie ma publicznego profilu ani sekcji partnera.
  isPlatformBrand: boolean("is_platform_brand").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (table) => [
  check("producer_communication_locale_check", sql`${table.communicationLocale} IN ('pl','en','de','nl')`),
]);

export const producerDeliveryCountry = pgTable(
  "producer_delivery_country",
  {
    producerId: uuid("producer_id")
      .notNull()
      .references(() => producer.id),
    countryCode: text("country_code")
      .notNull()
      .references(() => country.code),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.producerId, table.countryCode] })],
);

// Tabela łącząca producent <-> użytkownicy (spec 0057 AC-1, AC-2): jeden
// producent może mieć wielu użytkowników, każdy z pełnym dostępem, ale jeden
// użytkownik należy najwyżej do jednego producenta (unique na userId). Faza 1
// migracji: producer.userId zostaje jako dual write (NOT NULL) do fazy 2.
export const producerMember = pgTable(
  "producer_member",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    producerId: uuid("producer_id")
      .notNull()
      .references(() => producer.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    addedBy: text("added_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("producer_member_producer_idx").on(table.producerId)],
);

export const client = pgTable("client", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => users.id),
  // Duże zamówienia B2B (spec 0037 AC-8): uzupełnienie obu pól przenosi
  // b2bVerificationStatus na 'pending', zatwierdzane/odrzucane przez admina.
  // Nullable, bez wpływu na dzisiejszych klientów detalicznych (spec 0037
  // Consequences, Neutral).
  nip: text("nip"),
  companyName: text("company_name"),
  b2bVerificationStatus: clientVerificationStatusEnum("b2b_verification_status")
    .notNull()
    .default("not_submitted"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

// ---------------------------------------------------------------------------
// Katalog: product (łączy dzisiejsze Project i SavedProduct, patrz spec 0018
// Feature design). Pola poniżej są nullable dopóki status = 'draft', wymagane
// od status = 'published'; walidacja tego jest po stronie aplikacji, nie CHECK
// constraint (zbyt wiele pól, patrz spec Key invariants). Wyjątek: zgodność
// family/category/spaSubcategory/containerSubcategory JEST ograniczeniem CHECK
// (spec 0022, rozszerzone spec 0039, patrz product_family_subcategory_match
// niżej) — wąski, celowy wyjątek od tej konwencji, bo funkcja 7 wstawia wiersze ręcznie przez Neon
// MCP, mijając walidację aplikacji.
// ---------------------------------------------------------------------------

export const product = pgTable(
  "product",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    producerId: uuid("producer_id")
      .notNull()
      .references(() => producer.id),
    status: productStatusEnum("status").notNull().default("draft"),
    // Rodzina produktu, niezmienna po utworzeniu (spec 0022 AC-1, AC-7).
    family: productFamilyEnum("family").notNull(),
    name: text("name"),
    // Czytelny publiczny adres (spec 0058 AC-1): null dopóki name jest puste,
    // wyliczany raz przy pierwszym niepustym zapisie name (lib/product-slug.ts),
    // nigdy przeliczany przy kolejnych zmianach name. `.unique()`, ten sam
    // wzorzec co producer.nip powyżej.
    slug: text("slug").unique(),
    countryOfProduction: text("country_of_production").references(() => country.code),
    floorAreaM2: real("floor_area_m2"),
    builtUpAreaM2: real("built_up_area_m2"),
    description: text("description"),
    completionStandard: completionStandardEnum("completion_standard"),
    productionLeadTimeWeeksMin: integer("production_lead_time_weeks_min"),
    productionLeadTimeWeeksMax: integer("production_lead_time_weeks_max"),
    onSiteAssemblyDaysMin: integer("on_site_assembly_days_min"),
    onSiteAssemblyDaysMax: integer("on_site_assembly_days_max"),
    housePriceMinCents: integer("house_price_min_cents"),
    housePriceMaxCents: integer("house_price_max_cents"),
    structuralWarrantyYears: integer("structural_warranty_years"),
    // Podkategoria, znacząca tylko dla family dopasowanej do jej nazwy;
    // egzekwowane niżej przez product_family_subcategory_match (spec 0022 AC-2, AC-3).
    category: productCategoryEnum("category"),
    spaSubcategory: spaSubcategoryEnum("spa_subcategory"),
    containerSubcategory: containerSubcategoryEnum("container_subcategory"),
    // Posadowienie stałe albo tymczasowe (spec 0075 AC-5): NULL znaczy "nie podano".
    // Niezależne od product.category (w tym `mobilny`). Znaczące tylko dla domu
    // i kontenera mieszkalnego (product_foundation_status_family_match).
    foundationStatus: foundationStatusEnum("foundation_status"),
    // Wartości filtrów paska Outdoor TV (spec 0071 AC-8): tekst z CHECK, nie enum
    // Postgresa (enum jest nieodwracalny, ta sama zasada co document.floor_level).
    // Znaczące tylko dla family = 'outdoor-tv' (product_outdoor_tv_family_match).
    outdoorTvMounting: text("outdoor_tv_mounting"),
    outdoorTvSunExposure: text("outdoor_tv_sun_exposure"),
    // Dane techniczne, kształt zależny od family, walidowane schematem Zod
    // po stronie formularza kreatora i zapisu (spec 0022 AC-4). Zastępuje
    // dawnych 8 płaskich kolumn technicznych domu (spec 0022 AC-5).
    technicalSpecs: jsonb("technical_specs"),
    // Uklad pomieszczen (spec 0042 Feature design): tablica {name, areaM2,
    // function, isMezzanine}, wspolna dla calego produktu (nie per wariant).
    // Ten sam wzorzec co technicalSpecs wyzej (jsonb bez wlasnej tabeli, bo
    // nikt dzis nie planuje zapytan przekrojowych po nazwie pomieszczenia),
    // walidacja Zod na granicy aplikacji jest otwartym Follow-up spec 0042.
    roomLayout: jsonb("room_layout"),
    // Pola obecne tylko w dzisiejszym fixture Project, których kreator
    // producenta (spec 0016) jeszcze nie zbiera: nullable, wypełniane później
    // (patrz spec 0018 Follow-up).
    rooms: integer("rooms"),
    bedrooms: integer("bedrooms"),
    bathrooms: integer("bathrooms"),
    storeys: integer("storeys"),
    externalDimensions: text("external_dimensions"),
    roofType: text("roof_type"),
    constructionSystem: text("construction_system"),
    foundationOptions: text("foundation_options"),
    customizationScope: text("customization_scope"),
    priceMinCents: integer("price_min_cents"),
    priceMaxCents: integer("price_max_cents"),
    currency: text("currency").notNull().default("EUR"),
    priceIncludes: jsonb("price_includes").$type<string[]>(),
    priceExcludes: jsonb("price_excludes").$type<string[]>(),
    // Dodane spec 0041 AC-9 (logistyka/gwarancja per produkt, poza wariantem):
    // gwarancja instalacji jest osobna od structuralWarrantyYears wyżej (spec
    // 0018), bo dotyczy montażu, nie samej konstrukcji.
    installationWarrantyYears: integer("installation_warranty_years"),
    serviceScopeDescription: text("service_scope_description"),
    transportDimensions: text("transport_dimensions"),
    craneRequirements: text("crane_requirements"),
    minPlotWidthM: real("min_plot_width_m"),
    // Zgłoszenie zamiast pozwolenia na budowę (spec 0045 AC-8): czysto
    // deklaratywny checkbox producenta, bez żadnej reguły wyliczającej za
    // nim i bez wartości domyślnej (nieustawiony != "nie").
    simplifiedPermitEligible: boolean("simplified_permit_eligible"),
    // Pytania i odpowiedzi specyficzne dla modelu (sekcja "Dokumenty i
    // pytania" na karcie projektu klienta): tablica {question, answer}, ten
    // sam wzorzec co roomLayout wyżej (jsonb bez własnej tabeli; walidacja
    // Zod na granicy aplikacji jest otwartym Follow-up, tak jak roomLayout).
    faq: jsonb("faq"),
    // Co musi zapewnić klient niezależnie od standardu (spec 0050 AC-23):
    // tablica {id, key, label, custom}[], jeden raz na produkt. `key` istnieje
    // tylko dla pozycji z katalogu w kodzie (custom: false); `id` stabilny per
    // wpis, ten sam wzorzec dopasowania co roomLayout wyżej (spec 0042/0045).
    clientRequirements: jsonb("client_requirements"),
    featured: boolean("featured").notNull().default(false),
    // Tymczasowe: zwykły URL zewnętrzny, zastąpione realnym przechowywaniem
    // plików (Cloudflare R2) w Slice 5 (spec 0023 Context, Follow-up).
    coverImageUrl: text("cover_image_url"),
    // Generyczny link do wideo produktu (spec 0056 AC-9), dostępny dla każdej
    // rodziny, nie tylko outdoor-tv. Puste renderuje się jako brak sekcji.
    videoUrl: text("video_url"),
    // Wyszukiwanie pełnotekstowe (spec 0026 AC-6, AC-13): kolumna generowana przez
    // Postgres (GENERATED ALWAYS AS ... STORED, migracja ręczna drizzle/NNNN, ten
    // sam wzorzec spoza DSL drizzle-kit co drizzle/0002_audit_log_trigger.sql —
    // patrz lib/db/AGENTS.md). Zadeklarowana tu z komentarzem ostrzegawczym: NIE
    // dodawaj tu `.generatedAlwaysAs()` i nie licz na to, że `db:generate`
    // zarządzi tą kolumną — jej DDL żyje wyłącznie w tamtej migracji.
    searchVector: tsvector("search_vector"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    // Żadne pole podkategorii nie może być wypełnione dla rodziny, do której
    // nie pasuje. Nie wymusza, że dokładnie jedno jest wypełnione (to zostaje
    // po stronie aplikacji, patrz komentarz nad tabelą) — spec 0022 AC-2.
    check(
      "product_family_subcategory_match",
      sql`(${table.category} IS NULL OR ${table.family} = 'dom') AND (${table.spaSubcategory} IS NULL OR ${table.family} = 'spa-modulowe') AND (${table.containerSubcategory} IS NULL OR ${table.family} = 'kontenery-modulowe')`,
    ),
    // Wszystkie cztery poniżej wspierają /wyniki (spec 0026 AC-13): każde
    // dzisiejsze zapytanie filtruje po status+family naraz, stąd złożony indeks
    // zamiast dwóch osobnych; floor_area_m2/price_min_cents dostają zwykły
    // B-drzewa, bo filtr ceny/metrażu przenosi się do WHERE (task 4); indeksy
    // wyrażeniowe na trzech kluczach jsonb faktycznie filtrowanych, bez nich
    // nowe filtry atrybutów skanowałyby całą tabelę mimo enumów.
    check(
      "product_outdoor_tv_mounting_values",
      sql`${table.outdoorTvMounting} IS NULL OR ${table.outdoorTvMounting} IN ('na-sciane', 'w-szafie-z-winda')`,
    ),
    check(
      "product_outdoor_tv_sun_exposure_values",
      sql`${table.outdoorTvSunExposure} IS NULL OR ${table.outdoorTvSunExposure} IN ('cien', 'czesciowe-slonce', 'pelne-slonce')`,
    ),
    check(
      "product_outdoor_tv_family_match",
      sql`(${table.outdoorTvMounting} IS NULL AND ${table.outdoorTvSunExposure} IS NULL) OR ${table.family} = 'outdoor-tv'`,
    ),
    check(
      "product_foundation_status_family_match",
      sql`${table.foundationStatus} IS NULL OR ${table.family} = 'dom' OR (${table.family} = 'kontenery-modulowe' AND ${table.containerSubcategory} = 'mieszkalne')`,
    ),
    index("product_status_family_idx").on(table.status, table.family),
    index("product_floor_area_m2_idx").on(table.floorAreaM2),
    index("product_price_min_cents_idx").on(table.priceMinCents),
    index("product_technical_specs_heat_source_idx").on(sql`(${table.technicalSpecs}->>'heatSource')`),
    index("product_technical_specs_ventilation_idx").on(sql`(${table.technicalSpecs}->>'ventilation')`),
    index("product_technical_specs_energy_class_idx").on(
      sql`(${table.technicalSpecs}->>'heatTransferCoefficients')`,
    ),
    // Indeks GIN na search_vector: zadeklarowany tu (drizzle-kit umie zwykłe
    // indeksy DSL), ale sama kolumna istnieje tylko dzięki migracji ręcznej
    // powyżej — ta migracja SQL musi wykonać się PRZED tą, którą wygeneruje
    // `db:generate` dla tego indeksu (kolejność w drizzle/, patrz Build plan zadanie 1).
    index("product_search_vector_idx").using("gin", table.searchVector),
  ],
);

// ---------------------------------------------------------------------------
// Wariant produktu (spec 0041 Decision): jeden nazwany standard wykonania
// dostaje własną, pełną parę cena/zakres, żeby cena nigdy nie mogła być
// pokazana obok zakresu innego standardu. product.priceMinCents/priceMaxCents
// wyżej stają się od tej migracji pochodną wyzwalacza price_sync_trigger
// (patrz drizzle/, migracja tej funkcji), nigdy polem wpisywanym wprost —
// patrz lib/db/AGENTS.md.
// ---------------------------------------------------------------------------

export const productVariant = pgTable(
  "product_variant",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => product.id),
    completionStandard: completionStandardEnum("completion_standard").notNull(),
    // Opcjonalna własna nazwa marketingowa producenta (np. "Comfort"); tylko
    // opisowa, nigdy używana do reguł biznesowych czy unikalności (spec 0041
    // Feature design) — to zostaje completionStandard.
    variantLabel: text("variant_label"),
    priceMinCents: integer("price_min_cents"),
    priceMaxCents: integer("price_max_cents"),
    scopeSummary: text("scope_summary"),
    // Wycena indywidualna zamiast liczby (spec 0050 AC-13, AC-37): jawna flaga,
    // nigdy wyliczana z braku ceny. Patrz CHECK product_variant_price_on_request
    // niżej: nie może współistnieć z żadną z dwóch cen.
    priceOnRequest: boolean("price_on_request").notNull().default(false),
    // Co nie wchodzi w cenę tego standardu (spec 0050 AC-13, AC-24): osobny,
    // krótki opis, nie łączony z product.clientRequirements wyżej.
    excludedScope: text("excluded_scope"),
    isDefault: boolean("is_default").notNull().default(false),
    sortOrder: integer("sort_order"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    // product_variant_price_order (porównanie min/max) usunięty spec 0051 AC-2,
    // migracja faza 1 (drizzle/, ten sam hand-enriched wzorzec co reszta tego
    // pliku poza DSL drizzle-kit): price_max_cents przestaje istnieć jako pole
    // porównywalne, więc porządek między dwiema cenami przestaje mieć sens.
    check(
      "product_variant_price_on_request",
      sql`${table.priceOnRequest} = false OR ${table.priceMinCents} IS NULL`,
    ),
    // Co najwyżej jeden aktywny wariant na (product, standard); indeks
    // częściowy tak, żeby usunięty miękko wariant nie blokował ponownego
    // dodania tego samego standardu (spec 0041 Feature design).
    // completionStandard = 'katalogowy' celowo wyłączona z tej reguły (spec
    // 0056 Follow-up): rodziny katalogowe (np. outdoor-tv) mogą mieć wiele
    // aktywnych wariantów dzielących tę samą wartość enum naraz, rozróżnianych
    // przez variantLabel zamiast completionStandard — patrz komentarz przy
    // completionStandardEnum wyżej.
    uniqueIndex("product_variant_product_standard_unique")
      .on(table.productId, table.completionStandard)
      .where(sql`${table.deletedAt} IS NULL AND ${table.completionStandard} <> 'katalogowy'`),
    // Co najwyżej jeden aktywny wariant domyślny na produkt, ten sam wzorzec
    // częściowego indeksu co document_one_cover_per_product.
    uniqueIndex("product_variant_one_default_per_product")
      .on(table.productId)
      .where(sql`${table.isDefault} AND ${table.deletedAt} IS NULL`),
    index("product_variant_product_id_idx").on(table.productId),
  ],
);

// Pozycje kosztowe, zawsze przy konkretnym wariancie (status często różni się
// między standardami tego samego produktu, spec 0041 AC-2).
export const costLineItem = pgTable(
  "cost_line_item",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productVariantId: uuid("product_variant_id")
      .notNull()
      .references(() => productVariant.id),
    label: text("label").notNull(),
    status: costLineItemStatusEnum("status").notNull(),
    responsibleParty: text("responsible_party"),
    sortOrder: integer("sort_order"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("cost_line_item_product_variant_id_idx").on(table.productVariantId)],
);

// Tłumaczenie EN/NL/DE etykiet pozycji kosztowych, dodane 2026-09-22 (poza
// zakresem spec 0028/0041, znalezione na żywo przez zamawiającego na stronie
// klienta w /nl). `cost_line_item.label` jest świadomie wolnym tekstem bez
// wspólnego słownika (spec 0041 Feature design) — ta tabela NIE zmienia tego,
// pozostaje osobnym, opcjonalnym słownikiem tłumaczeń, dopasowywanym po
// dokładnym tekście polskiej etykiety (label_pl), nie po id wiersza
// cost_line_item: ten sam tekst etykiety powtarza się dziś w praktyce na
// setkach wierszy w wielu produktach/wariantach (125 unikalnych etykiet na
// 639 wierszy w żywym katalogu), więc jeden wpis słownika obsługuje wszystkie
// wystąpienia naraz, zamiast tłumaczyć każdy wiersz osobno. To też zachowuje
// istniejące dopasowanie wierszy między wariantami w
// ProjectCostComparisonTable.tsx (po dokładnym tekście `label`) bez zmiany —
// tłumaczenie podmienia się na poziomie odczytu (lib/data/projects.ts), więc
// identyczne polskie etykiety wciąż dają identyczne przetłumaczone etykiety.
// Od 2026-09-25 wypełnia się też automatycznie: generateMissingCostLineItemLabelTranslations
// (lib/producer-project-translation-actions.ts) dopisuje tu brakujące wiersze
// w tle po każdym zapisie/klonowaniu pozycji kosztowej
// (lib/producer-product-variant-actions.ts), ON CONFLICT DO NOTHING, więc
// ręczny backfill (scripts/backfill-cost-line-item-label-translations-2026-09-22.ts)
// zostaje jednorazowym uzupełnieniem historii, nie jedynym pisarzem tej tabeli.
export const costLineItemLabelTranslation = pgTable(
  "cost_line_item_label_translation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    labelPl: text("label_pl").notNull(),
    locale: productTranslationLocaleEnum("locale").notNull(),
    translatedLabel: text("translated_label").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("cost_line_item_label_translation_label_pl_locale_idx").on(table.labelPl, table.locale)],
);

// Etapy harmonogramu, też per wariant, bo czas wykończenia zależy od standardu
// (świadomy kompromis, spec 0041 Feature design: formalności/produkcja/transport
// bywają identyczne między wariantami tego samego produktu, ale mimo to żyją
// per wariant, nie per produkt).
export const productTimelineStage = pgTable(
  "product_timeline_stage",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productVariantId: uuid("product_variant_id")
      .notNull()
      .references(() => productVariant.id),
    stageKey: productTimelineStageKeyEnum("stage_key").notNull(),
    // Jedna wspólna jednostka (dni) zamiast dzisiejszej mieszanki tygodni
    // (produkcja) i dni (montaż) na product.
    durationMinDays: integer("duration_min_days"),
    durationMaxDays: integer("duration_max_days"),
    startsFromLabel: text("starts_from_label"),
    responsibleParty: text("responsible_party"),
    sortOrder: integer("sort_order"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      "product_timeline_stage_duration_order",
      sql`${table.durationMinDays} IS NULL OR ${table.durationMaxDays} IS NULL OR ${table.durationMaxDays} >= ${table.durationMinDays}`,
    ),
    uniqueIndex("product_timeline_stage_variant_stage_unique").on(
      table.productVariantId,
      table.stageKey,
    ),
  ],
);

// ---------------------------------------------------------------------------
// Płatne opcje konfiguratora dla produktów katalogowych (spec 0059 Decision,
// Option 2): katalog opcji współdzielony per producent, przypisywany do wielu
// jego produktów naraz (product_option_group_assignment niżej), zamiast
// wpisywany osobno na każdym. Wywołane importem katalogu Dampola, gdzie ta
// sama lista dopłat (okna, ocieplenie, ogrzewanie) powtarza się między jego
// modelami. Zapis wyłącznie ręczny przez Neon MCP na ten etap (spec 0059
// Security model) — żadna ścieżka aplikacji nie wymusza, że grupę przypisuje
// się tylko do produktu TEGO SAMEGO producenta (table.producerId na grupie
// musi zgadzać się z product.producerId po stronie przypisania); sprawdzać to
// ręcznie przy każdym zapisie, patrz spec 0059 Follow-up.
// ---------------------------------------------------------------------------

export const productOptionGroup = pgTable(
  "product_option_group",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    producerId: uuid("producer_id")
      .notNull()
      .references(() => producer.id),
    name: text("name").notNull(),
    selectionType: productOptionSelectionTypeEnum("selection_type").notNull(),
    sortOrder: integer("sort_order"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [index("product_option_group_producer_id_idx").on(table.producerId)],
);

export const productOption = pgTable(
  "product_option",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => productOptionGroup.id),
    label: text("label").notNull(),
    priceCents: integer("price_cents"),
    priceOnRequest: boolean("price_on_request").notNull().default(false),
    isDefault: boolean("is_default").notNull().default(false),
    // Opis dopłaty pokazywany zamiast "w cenie", gdy opcja nie zmienia wyświetlanej ceny (price_cents = 0), a
    // producent podał dopłatę w innej jednostce, np. "+27 € za m²" albo "dopłata do ustalenia". Czysto
    // informacyjny: nie wchodzi do sumy opcji (getSelectedProductOptionsPrice liczy tylko price_cents).
    priceNote: text("price_note"),
    // Opcjonalna ikona/zdjęcie opcji (spec 0059 follow-up, 2026-10-01): zwykły
    // zewnętrzny URL, ten sam wzorzec co product.coverImageUrl/videoUrl, nie
    // pełny pipeline lib/storage (zbyt ciężki dla kilku małych ikon
    // konfiguratora). Puste → opcja renderuje się bez ikony, ten sam fallback
    // co dziś (żadna opcja nie miała obrazka).
    imageUrl: text("image_url"),
    sortOrder: integer("sort_order"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    // Ściślejsze niż product_variant_price_on_request wyżej (jednokierunkowy
    // CHECK): tu obie połówki są wymuszone, bo opcja nie ma stanu "draft", w
    // którym cena bywa tymczasowo nieustawiona (spec 0059 Feature design >
    // Key invariants) — price_cents IS NULL przy price_on_request = false nie
    // powinno się nigdy zdarzyć.
    check(
      "product_option_price_on_request",
      sql`(${table.priceOnRequest} = true AND ${table.priceCents} IS NULL) OR (${table.priceOnRequest} = false AND ${table.priceCents} IS NOT NULL)`,
    ),
    // Co najwyżej jedna opcja is_default = true na grupę, ten sam wzorzec
    // częściowego indeksu co product_variant_one_default_per_product.
    uniqueIndex("product_option_one_default_per_group")
      .on(table.groupId)
      .where(sql`${table.isDefault} AND ${table.deletedAt} IS NULL`),
    index("product_option_group_id_idx").on(table.groupId),
  ],
);

// Przypisanie wiele-do-wielu grupy do produktu (spec 0059 Decision): ta sama
// grupa reużyta na dowolnej liczbie produktów tego samego producenta.
export const productOptionGroupAssignment = pgTable(
  "product_option_group_assignment",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => product.id),
    groupId: uuid("group_id")
      .notNull()
      .references(() => productOptionGroup.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique("product_option_group_assignment_product_group_unique").on(table.productId, table.groupId),
    index("product_option_group_assignment_product_id_idx").on(table.productId),
  ],
);

// ---------------------------------------------------------------------------
// Zgodność: trzy osobne tabele, ten sam kształt {status, reason}, różne klucze
// biznesowe (patrz spec 0018 Rationale).
// ---------------------------------------------------------------------------

export const productCountryEligibility = pgTable(
  "product_country_eligibility",
  {
    productId: uuid("product_id")
      .notNull()
      .references(() => product.id),
    countryCode: text("country_code")
      .notNull()
      .references(() => country.code),
    status: eligibilityStatusEnum("status").notNull(),
    reason: text("reason").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.productId, table.countryCode] })],
);

// Tłumaczenia opcji konfiguratora, producenta i certyfikatów oraz słownik
// krótkich powtarzalnych zdań (spec 0067). Tłumaczenie pasuje po id wiersza
// źródłowego (nigdy po pozycji), brak/puste pole spada na polski tekst
// (resolveTranslatedText, spec 0028 AC-6). Zapisują tu tylko backfill i
// skrypty importu, żadna ścieżka aplikacji.
export const productOptionGroupTranslation = pgTable(
  "product_option_group_translation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => productOptionGroup.id),
    locale: productTranslationLocaleEnum("locale").notNull(),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("product_option_group_translation_group_locale_idx").on(table.groupId, table.locale)],
);

export const productOptionTranslation = pgTable(
  "product_option_translation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    optionId: uuid("option_id")
      .notNull()
      .references(() => productOption.id),
    locale: productTranslationLocaleEnum("locale").notNull(),
    label: text("label").notNull(),
    priceNote: text("price_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("product_option_translation_option_locale_idx").on(table.optionId, table.locale)],
);

// Układ wnętrz przypisany do opcji, czyli "wersja układu" (spec 0069): jeden
// wiersz na opcję niosącą własne pomieszczenia, metraż i opis. Wszystkie pola
// poza kluczem puste dozwolone, puste oznacza wartość z produktu. Reguły, że
// najwyżej jedna grupa single na produkt niesie układ i że opcja należy do
// grupy przypisanej do produktu rzutu, pilnuje kod (assertLayoutGroupRule w
// lib/data/project-layout.ts), nie baza. Zapisują tu tylko skrypty importu i
// ręczne zapisy, żadna ścieżka aplikacji. Klucz obcy bez ON DELETE (usuwanie
// opcji jest miękkie).
export const productOptionLayout = pgTable(
  "product_option_layout",
  {
    optionId: uuid("option_id")
      .primaryKey()
      .references(() => productOption.id),
    floorAreaM2: real("floor_area_m2"),
    rooms: integer("rooms"),
    bedrooms: integer("bedrooms"),
    bathrooms: integer("bathrooms"),
    // Ten sam kształt co product.room_layout ([{id, name, areaM2, floorLevel}]),
    // walidowany tym samym roomLayoutSchema na granicy aplikacji.
    roomLayout: jsonb("room_layout"),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      "product_option_layout_floor_area_positive",
      sql`${table.floorAreaM2} IS NULL OR ${table.floorAreaM2} > 0`,
    ),
  ],
);

export const productOptionLayoutTranslation = pgTable(
  "product_option_layout_translation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    optionId: uuid("option_id")
      .notNull()
      .references(() => productOptionLayout.optionId),
    locale: productTranslationLocaleEnum("locale").notNull(),
    description: text("description"),
    // [{id, name}] dopasowane po id pomieszczenia, jak product_translation.room_layout.
    roomLayout: jsonb("room_layout"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("product_option_layout_translation_option_locale_idx").on(table.optionId, table.locale),
  ],
);

export const producerTranslation = pgTable(
  "producer_translation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    producerId: uuid("producer_id")
      .notNull()
      .references(() => producer.id),
    locale: productTranslationLocaleEnum("locale").notNull(),
    description: text("description"),
    showroomVisitNote: text("showroom_visit_note"),
    inquiryResponseTimeLabel: text("inquiry_response_time_label"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("producer_translation_producer_locale_idx").on(table.producerId, table.locale)],
);

export const producerCertificationTranslation = pgTable(
  "producer_certification_translation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    certificationId: uuid("certification_id")
      .notNull()
      .references(() => producerCertification.id, { onDelete: "cascade" }),
    locale: productTranslationLocaleEnum("locale").notNull(),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("producer_certification_translation_cert_locale_idx").on(table.certificationId, table.locale),
  ],
);

// Słownik po dokładnym polskim tekście (bez klucza obcego), ten sam wzorzec co
// costLineItemLabelTranslation: powody zgodności, responsible_party i
// starts_from_label harmonogramu.
export const referenceTextTranslation = pgTable(
  "reference_text_translation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourcePl: text("source_pl").notNull(),
    locale: productTranslationLocaleEnum("locale").notNull(),
    translated: text("translated").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("reference_text_translation_source_locale_idx").on(table.sourcePl, table.locale)],
);

// Tłumaczenie EN/NL nazwy i opisu produktu, wprowadzane ręcznie przez
// producenta (spec 0028 Decision, Feature design). Co najwyżej jeden wiersz
// na (product, locale); name/description nullable, brak lub puste pole
// spada na fallback do polskiego source of truth na `product` (AC-6),
// rozwiązywane w lib/data/projects.ts, nie tutaj.
export const productTranslation = pgTable(
  "product_translation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => product.id),
    locale: productTranslationLocaleEnum("locale").notNull(),
    name: text("name"),
    description: text("description"),
    // Tłumaczenie wpisów product.room_layout/faq (spec 0045 AC-5, AC-6, AC-10):
    // tablica o tym samym kształcie co źródło polskie na `product`, dopasowana
    // po stabilnym `id` wpisu (pole w jsonb, nie kolumna), nigdy po indeksie —
    // może być krótsza niż polska wersja (tłumaczenie częściowe).
    roomLayout: jsonb("room_layout"),
    faq: jsonb("faq"),
    // Tłumaczenie pozycji własnych product.clientRequirements (custom: true,
    // spec 0050 AC-28): tablica {id, label}[] dopasowana po id; pozycje z
    // katalogu (custom: false) tłumaczą się z katalogu opcji, nie stąd.
    clientRequirements: jsonb("client_requirements"),
    // Tłumaczenie product.foundationOptions (spec 0053 AC-4): wolny tekst,
    // ten sam wzorzec co description wyżej (nie jsonb, bo źródło na product
    // też jest zwykłym text, nie tablicą pozycji jak roomLayout/faq).
    foundationOptions: text("foundation_options"),
    // Tłumaczenie product.technicalSpecs dla rodzin bez własnego schematu Zod
    // (dziś outdoor-tv, spec 0056 Follow-up): jedna kolumna niesie trzy
    // niezależne kawałki naraz, `{ specs: { "<polski klucz>": { label, value }
    // }, features: string[], usageNote: string, priceNote: string }`. Klucz w
    // "specs" to dosłownie ten sam polski klucz co w product.technical_specs
    // (pełni rolę stabilnego id, tak jak roomLayout/faq wyżej dopasowują po
    // id) — etykieta ORAZ wartość tłumaczą się niezależnie, bo etykieta w tej
    // rodzinie i tak jest tylko "humanizowanym" polskim kluczem
    // (lib/data/AGENTS.md), nie ma osobnego katalogu tłumaczeń pól jak
    // ProjectOptions dla "dom". Brakujący klucz w "specs" albo brak features/
    // usageNote/priceNote spada na polski tekst (ten sam wzorzec AC-6 co
    // reszta tej tabeli).
    technicalSpecs: jsonb("technical_specs"),
    // Automatyczne tłumaczenie AI (spec 0028 AC-11 do AC-17, rozszerzenie
    // 2026-09-22): "własność" pola (AI vs producent) jest wyliczona, nie
    // przechowywana jako osobna flaga — patrz lib/producer-product-actions.ts
    // (generateMissingProductTranslations). ai_generated_* to dokładny tekst,
    // jaki AI ostatnio wpisało do name/description; ai_translated_from_* to
    // polski product.name/description użyty jako wejście tej generacji. Pole
    // jest "własnością AI" dokładnie wtedy, gdy jego zapisana wartość
    // (znormalizowana, trim() || null) równa się odpowiedniej ai_generated_*
    // (też znormalizowanej); producent zapisujący inną wartość automatycznie
    // przełącza je na "własność producenta", bez jawnego zerowania flagi.
    // Addytywne, nullable: każdy wiersz sprzed tej funkcji dostaje NULL, co z
    // definicji wyżej czyni go "własnością producenta" — bezpieczny domyślny
    // stan, żadne istniejące tłumaczenie nie zaczyna się nagle automatycznie
    // zmieniać.
    // Tłumaczenie pól tekstowych produktu (spec 0067 AC-3): zwykły text, null =
    // spada na polskie pole na `product` (resolveTranslatedText, AC-6).
    constructionSystem: text("construction_system"),
    roofType: text("roof_type"),
    customizationScope: text("customization_scope"),
    serviceScopeDescription: text("service_scope_description"),
    aiGeneratedName: text("ai_generated_name"),
    aiGeneratedDescription: text("ai_generated_description"),
    aiTranslatedFromName: text("ai_translated_from_name"),
    aiTranslatedFromDescription: text("ai_translated_from_description"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("product_translation_product_id_locale_idx").on(table.productId, table.locale)],
);

// Tłumaczenie opisu zakresu wariantu (spec 0045 AC-10 Feature design): osobna
// tabela, nie kolumny na productVariant, ten sam wzorzec co productTranslation
// powyżej ale keyed po variantId zamiast productId, bo scope_summary żyje na
// product_variant, nie na product.
export const productVariantTranslation = pgTable(
  "product_variant_translation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productVariantId: uuid("product_variant_id")
      .notNull()
      .references(() => productVariant.id),
    locale: productTranslationLocaleEnum("locale").notNull(),
    scopeSummary: text("scope_summary"),
    // Tłumaczenie productVariant.excludedScope (spec 0050 AC-28), ten sam
    // wzorzec co scopeSummary wyżej.
    excludedScope: text("excluded_scope"),
    // Tłumaczenie productVariant.variantLabel (spec 0056 Follow-up): jedyna
    // czytelna nazwa wariantu dla rodzin katalogowych (outdoor-tv), gdzie
    // completionStandard jest tylko technicznym slotem ("katalogowy"), nie
    // etykietą — patrz komentarz przy completionStandardEnum wyżej.
    variantLabel: text("variant_label"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("product_variant_translation_variant_id_locale_idx").on(
      table.productVariantId,
      table.locale,
    ),
  ],
);

// Kluczowane per (product, client), nie per product samo: dwóch różnych
// klientów analizujących ten sam produkt dla różnych działek to dwa osobne
// wiersze (spec 0018 Rationale, poprawka po cross checku).
export const plotAnalysisResult = pgTable(
  "plot_analysis_result",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => product.id),
    clientId: uuid("client_id")
      .notNull()
      .references(() => client.id),
    status: eligibilityStatusEnum("status").notNull(),
    reason: text("reason").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("plot_analysis_result_product_client_unique").on(table.productId, table.clientId),
  ],
);

export const producerExportReadiness = pgTable(
  "producer_export_readiness",
  {
    producerId: uuid("producer_id")
      .notNull()
      .references(() => producer.id),
    countryCode: text("country_code")
      .notNull()
      .references(() => country.code),
    status: eligibilityStatusEnum("status").notNull(),
    reason: text("reason").notNull(),
    gaps: jsonb("gaps").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.producerId, table.countryCode] })],
);

// ---------------------------------------------------------------------------
// Zapytanie -> oferta -> zamówienie
// ---------------------------------------------------------------------------

export const inquiry = pgTable(
  "inquiry",
  {
  id: uuid("id").primaryKey().defaultRandom(),
  // Nullable od specyfikacji 0066: sprawa gościa (zapytanie bez logowania)
  // nie ma klienta do czasu dowiązania po e mailu przy logowaniu.
  clientId: uuid("client_id").references(() => client.id),
  // Migawka danych kontaktowych w chwili wysłania (spec 0018 Rationale):
  // niezależna od tego, co klient później zmieni na swoim koncie.
  name: text("name").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull(),
  deliveryCountryCode: text("delivery_country_code")
    .notNull()
    .references(() => country.code),
  status: inquiryStatusEnum("status").notNull().default("open"),
  receivedAt: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  // Wygenerowany po stronie przeglądarki przy otwarciu formularza; ponowne
  // wysłanie z tym samym kluczem po błędzie nie tworzy drugiego wiersza
  // (spec 0023 AC-7, AC-8).
  idempotencyKey: text("idempotency_key").unique(),
  // Zarządzany przepływ doradczy (spec 0048). Wszystko nullable albo z
  // domyślną wartością, więc wiersze sprzed zmiany dostają stage =
  // 'legacy_direct' i działają jak dotąd. Pełny adres działki jest wymagany
  // przez akcję dla nowych spraw, nie przez bazę.
  plotStreet: text("plot_street"),
  plotPostalCode: text("plot_postal_code"),
  plotCity: text("plot_city"),
  plotRegion: text("plot_region"),
  clientMessage: text("client_message"),
  assignedAdvisorId: text("assigned_advisor_id").references(() => users.id),
  stage: caseStageEnum("stage").notNull().default("legacy_direct"),
  waitingOn: caseWaitingOnEnum("waiting_on"),
  // Bez klucza obcego do offer w tej migracji: offer.inquiry_id już wskazuje
  // na inquiry, więc FK w drugą stronę zamknąłby cykl. Relację dokłada
  // migracja z ofertą we wspólnym formacie (spec 0048 krok 10).
  finalistOfferId: uuid("finalist_offer_id"),
  finalistSelectedAt: timestamp("finalist_selected_at", { withTimezone: true }),
  closedReason: caseClosedReasonEnum("closed_reason"),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  lastClientActivityAt: timestamp("last_client_activity_at", { withTimezone: true }),
  lastAdvisorActivityAt: timestamp("last_advisor_activity_at", { withTimezone: true }),
  // Spec 0066: kiedy właściciel e maila potwierdził kontakt (logowanie
  // linkiem, zapytanie zalogowanego klienta, pierwsza wiadomość klienta).
  // NULL u sprawy utworzonej po wdrożeniu znaczy "e mail niepotwierdzony".
  contactEmailVerifiedAt: timestamp("contact_email_verified_at", { withTimezone: true }),
  // Język maili do gościa (spec 0066 AC-12), zapisywany przy wysyłce.
  locale: text("locale"),
  // Spec 0075 AC-6: planowane użytkowanie, opcjonalne. Miesiące tylko przy `seasonal`.
  intendedUse: intendedUseEnum("intended_use"),
  intendedUseMonths: integer("intended_use_months"),
  },
  (table) => [
    index("inquiry_email_received_idx").on(sql`lower(${table.email})`, table.receivedAt),
    check(
      "inquiry_intended_use_months",
      sql`${table.intendedUseMonths} IS NULL OR (${table.intendedUseMonths} BETWEEN 1 AND 11 AND ${table.intendedUse} = 'seasonal')`,
    ),
  ],
);

export const inquiryItem = pgTable(
  "inquiry_item",
  {
    inquiryId: uuid("inquiry_id")
      .notNull()
      .references(() => inquiry.id),
    productId: uuid("product_id")
      .notNull()
      .references(() => product.id),
    // Migawka konfiguracji z strony produktu (spec 0081): wariant, opcje, stylistyka i suma, budowana
    // na serwerze z identyfikatorów (lib/configuration-snapshot.ts), nigdy z tekstu od klienta.
    configurationSnapshot: jsonb("configuration_snapshot"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.inquiryId, table.productId] })],
);

// ---------------------------------------------------------------------------
// Stylistyki wnętrz i treść producenta (spec 0081). Katalog producenta przypisywany do produktów,
// ten sam wzorzec co grupy opcji (spec 0059): zapisują tu tylko skrypty importu, żadna ścieżka
// aplikacji. Że stylistyka i produkt mają tego samego producenta, pilnuje skrypt, nie baza.
// ---------------------------------------------------------------------------

export const producerInteriorStyle = pgTable(
  "producer_interior_style",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    producerId: uuid("producer_id")
      .notNull()
      .references(() => producer.id),
    name: text("name").notNull(),
    description: text("description"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [index("producer_interior_style_producer_id_idx").on(table.producerId)],
);

export const producerInteriorStyleTranslation = pgTable(
  "producer_interior_style_translation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    styleId: uuid("style_id")
      .notNull()
      .references(() => producerInteriorStyle.id),
    locale: productTranslationLocaleEnum("locale").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("producer_interior_style_translation_style_locale_idx").on(table.styleId, table.locale)],
);

export const producerInteriorStyleImage = pgTable(
  "producer_interior_style_image",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    styleId: uuid("style_id")
      .notNull()
      .references(() => producerInteriorStyle.id),
    url: text("url").notNull(),
    alt: text("alt"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("producer_interior_style_image_style_id_idx").on(table.styleId)],
);

export const producerInteriorStyleMaterial = pgTable(
  "producer_interior_style_material",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    styleId: uuid("style_id")
      .notNull()
      .references(() => producerInteriorStyle.id),
    zone: text("zone").notNull(),
    // Nazwa własna materiału (np. "Sonoma Oak PD 3000 WP"), bez tłumaczenia.
    name: text("name").notNull(),
    code: text("code"),
    swatchUrl: text("swatch_url"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      "producer_interior_style_material_zone",
      sql`${table.zone} IN ('walls_ceilings', 'flooring', 'built_in_furniture', 'bathroom', 'kitchen', 'beds_textiles')`,
    ),
    index("producer_interior_style_material_style_id_idx").on(table.styleId),
  ],
);

export const productInteriorStyleAssignment = pgTable(
  "product_interior_style_assignment",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => product.id),
    styleId: uuid("style_id")
      .notNull()
      .references(() => producerInteriorStyle.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique("product_interior_style_assignment_product_style_unique").on(table.productId, table.styleId),
    index("product_interior_style_assignment_product_id_idx").on(table.productId),
  ],
);

export const producerContentItem = pgTable(
  "producer_content_item",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    producerId: uuid("producer_id")
      .notNull()
      .references(() => producer.id),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    sortOrder: integer("sort_order").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    check("producer_content_item_kind", sql`${table.kind} IN ('collaboration_step', 'commercial_use')`),
    index("producer_content_item_producer_kind_idx").on(table.producerId, table.kind),
  ],
);

export const producerContentItemTranslation = pgTable(
  "producer_content_item_translation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    itemId: uuid("item_id")
      .notNull()
      .references(() => producerContentItem.id),
    locale: productTranslationLocaleEnum("locale").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("producer_content_item_translation_item_locale_idx").on(table.itemId, table.locale)],
);

// ---------------------------------------------------------------------------
// Komunikator sprawy doradczej (spec 0048): kanały, wiadomości, stan
// przeczytania. Dostęp wylicza lib/cases/access.ts z rodzaju kanału i roli.
// ---------------------------------------------------------------------------

export const channel = pgTable(
  "channel",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    inquiryId: uuid("inquiry_id")
      .notNull()
      .references(() => inquiry.id),
    kind: channelKindEnum("kind").notNull(),
    // Wymagane dla producent_doradca i wspolny, puste dla klient_doradca.
    producerId: uuid("producer_id").references(() => producer.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      "channel_producer_matches_kind",
      sql`(${table.kind} = 'klient_doradca' AND ${table.producerId} IS NULL) OR (${table.kind} <> 'klient_doradca' AND ${table.producerId} IS NOT NULL)`,
    ),
    // coalesce, bo NULL w indeksie unikalnym nie koliduje: bez tego sprawa
    // mogłaby mieć dwa kanały klient_doradca.
    uniqueIndex("channel_unique_per_inquiry_kind_producer").on(
      table.inquiryId,
      table.kind,
      sql`coalesce(${table.producerId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
    ),
    // Wybór finalisty jest jednokrotny: druga próba otwarcia kanału wspólnego
    // na tej samej sprawie kończy się błędem (spec 0048 Key invariants).
    uniqueIndex("channel_one_wspolny_per_inquiry")
      .on(table.inquiryId)
      .where(sql`${table.kind} = 'wspolny'`),
  ],
);

export const message = pgTable(
  "message",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    channelId: uuid("channel_id")
      .notNull()
      .references(() => channel.id),
    // NULL dla wiadomości systemowych.
    authorUserId: text("author_user_id").references(() => users.id),
    authorKind: messageAuthorKindEnum("author_kind").notNull(),
    type: messageTypeEnum("type").notNull().default("text"),
    // Wiadomości są niezmienne (trigger message_immutable), jedyny wyjątek to
    // redakcja na prośbę klienta: body i payload na NULL, redacted_at ustawione.
    body: text("body"),
    payload: jsonb("payload"),
    locale: text("locale").notNull(),
    idempotencyKey: text("idempotency_key"),
    redactedAt: timestamp("redacted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("message_channel_created_idx").on(table.channelId, table.createdAt, table.id),
    // Jedno idempotency_key na kanał; NULL nie koliduje.
    unique("message_idempotency_per_channel").on(table.channelId, table.idempotencyKey),
  ],
);

export const channelReadState = pgTable(
  "channel_read_state",
  {
    channelId: uuid("channel_id")
      .notNull()
      .references(() => channel.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    lastReadAt: timestamp("last_read_at", { withTimezone: true }),
    // Ostatni poll, do reguły "bez e maila dla aktywnego odbiorcy" (AC-10).
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    lastEmailAt: timestamp("last_email_at", { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.channelId, table.userId] })],
);

// Podsumowanie potrzeb sprawy (spec 0048 AC-12): klucz z katalogu w kodzie
// (lib/cases/case-fields.ts), nie z enumu bazy, żeby dodanie pola nie
// wymagało migracji. Klient odpowiada kartom startowym (AC-38 do AC-44) albo
// kartom doradcy (AC-7), doradca poprawia bezpośrednio (upsertCaseField).
// Wiersz jest nadpisywany (ostatni zapis wygrywa, AC-40), nie ma triggera
// niezmienności jak message czy brief_version.
export const caseField = pgTable(
  "case_field",
  {
    inquiryId: uuid("inquiry_id")
      .notNull()
      .references(() => inquiry.id),
    key: text("key").notNull(),
    value: jsonb("value"),
    state: caseFieldStateEnum("state").notNull(),
    source: caseFieldSourceEnum("source").notNull(),
    updatedBy: text("updated_by").references(() => users.id),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.inquiryId, table.key] })],
);

// Klucz (clientId, productId) unikalny (spec 0024 Feature design): jeden
// klient nie może dodać tego samego produktu dwa razy. toggleFavorite
// (lib/favorite-actions.ts) traktuje to jako idempotentny insert/delete, nigdy
// sprawdź-potem-zapisz (spec 0024 Key invariants).
export const favorite = pgTable(
  "favorite",
  {
    clientId: uuid("client_id")
      .notNull()
      .references(() => client.id),
    productId: uuid("product_id")
      .notNull()
      .references(() => product.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.clientId, table.productId] })],
);

export const offer = pgTable(
  "offer",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    inquiryId: uuid("inquiry_id")
      .notNull()
      .references(() => inquiry.id),
    producerId: uuid("producer_id")
      .notNull()
      .references(() => producer.id),
    currency: text("currency").notNull().default("EUR"),
    // Migawka zapisana w chwili złożenia oferty, nie liczona na żywo (spec
    // 0018 Feature design).
    installationPriceCents: integer("installation_price_cents").notNull(),
    transportPriceCents: integer("transport_price_cents").notNull(),
    status: offerStatusEnum("status").notNull().default("active"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    // Sygnał nieprzeczytane/przeczytane, spec 0033 AC-11/AC-12. Ustawiane
    // wyłącznie w ścieżce faktycznej nawigacji (nigdy w czymś, co Next.js
    // mógłby prefetchować), zapis idempotentny (patrz lib/offer-actions.ts).
    clientViewedAt: timestamp("client_viewed_at", { withTimezone: true }),
    producerDecisionViewedAt: timestamp("producer_decision_viewed_at", { withTimezone: true }),
  },
  (table) => [
    // Najwyżej jedna oferta status='active' na parę (inquiry, producer); nowa
    // oferta ustawia poprzednią na 'superseded' zamiast nadpisywać ją (spec
    // 0018 Key invariants).
    uniqueIndex("offer_active_per_inquiry_producer")
      .on(table.inquiryId, table.producerId)
      .where(sql`${table.status} = 'active'`),
  ],
);

export const offerItem = pgTable(
  "offer_item",
  {
    offerId: uuid("offer_id")
      .notNull()
      .references(() => offer.id),
    productId: uuid("product_id")
      .notNull()
      .references(() => product.id),
    // Cena każdego produktu w ofercie osobno, nie jedna spłaszczona kwota
    // (spec 0018 Feature design).
    housePriceCents: integer("house_price_cents").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.offerId, table.productId] })],
);

export const order = pgTable("order", {
  id: uuid("id").primaryKey().defaultRandom(),
  // order istnieje wyłącznie jako efekt offer.status = 'accepted' (spec 0018
  // Key invariants): FK wymagany i unikalny, nie da się utworzyć zamówienia
  // bez zaakceptowanej oferty.
  offerId: uuid("offer_id")
    .notNull()
    .unique()
    .references(() => offer.id),
  currentStage: orderStageEnum("current_stage").notNull().default("produkcja"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const orderStageEvent = pgTable("order_stage_event", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => order.id),
  stage: orderStageEnum("stage").notNull(),
  reachedAt: timestamp("reached_at", { withTimezone: true }).defaultNow().notNull(),
  changedByUserId: text("changed_by_user_id").references(() => users.id),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// Duże zamówienia B2B (spec 0037): dwa osobne wejścia bez logowania
// (projectRequest — wolne zapytanie, bulkProductInquiry — konkretny produkt),
// jedna współdzielona wycena (projectQuote), profil zdolności producenta jeden
// do jednego. Żyje obok inquiry/offer powyżej (zakłada klienta zalogowanego i
// 1-3 konkretne produkty), który zostaje nietknięty dla zwykłych zapytań.
// ---------------------------------------------------------------------------

// Spec 0092: grupa zapytań („inwestycja”) z jednego przejścia kreatora. Cienka warstwa nad
// zwykłymi zapytaniami 0070: każde zapytanie ma pełną kopię tych danych, grupa służy do
// pokazania całości (panel, admin, maile) i do plików wspólnych. Nie ma własnego stanu ani
// właściciela: stan wynika z zapytań, właściciel to `project_request.client_id` jej zapytań.
// Id nadawane w kodzie przed zapisem (jeden db.batch z zapytaniami).
export const projectRequestGroup = pgTable(
  "project_request_group",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contactName: text("contact_name").notNull(),
    // Znormalizowany jak project_request.contact_email.
    contactEmail: text("contact_email").notNull(),
    contactPhone: text("contact_phone"),
    contactLocale: text("contact_locale").notNull().default("pl"),
    countryCode: text("country_code")
      .notNull()
      .references(() => country.code),
    locationDetail: text("location_detail"),
    projectType: projectTypeEnum("project_type").notNull(),
    startWindowFrom: date("start_window_from"),
    startWindowTo: date("start_window_to"),
    deliveryWindowFrom: date("delivery_window_from"),
    deliveryWindowTo: date("delivery_window_to"),
    intendedUse: intendedUseEnum("intended_use"),
    intendedUseMonths: integer("intended_use_months"),
    // Wartości domyślne dla pozycji (pozycja może je nadpisać).
    floorAreaM2Min: real("floor_area_m2_min"),
    floorAreaM2Max: real("floor_area_m2_max"),
    completionStandard: completionStandardEnum("completion_standard"),
    // Uwagi ogólne inwestycji.
    extrasNote: text("extras_note"),
    // Spec 0093 AC-16, AC-17: „Zakres i teren” całej inwestycji, kopiowany do każdego zapytania.
    // Kształt pilnuje Zod w lib/project-request-site-scope.ts.
    siteScope: jsonb("site_scope"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check("project_request_group_contact_locale", sql`${table.contactLocale} IN ('pl', 'en', 'de', 'nl')`),
    check("project_request_group_site_scope_shape", sql`${table.siteScope} IS NULL OR jsonb_typeof(${table.siteScope}) = 'object'`),
    check(
      "project_request_group_intended_use_months",
      sql`${table.intendedUseMonths} IS NULL OR (${table.intendedUseMonths} BETWEEN 1 AND 11 AND ${table.intendedUse} = 'seasonal')`,
    ),
    check(
      "project_request_group_start_window_order",
      sql`${table.startWindowFrom} IS NULL OR ${table.startWindowTo} IS NULL OR ${table.startWindowTo} >= ${table.startWindowFrom}`,
    ),
    check(
      "project_request_group_delivery_window_order",
      sql`${table.deliveryWindowFrom} IS NULL OR ${table.deliveryWindowTo} IS NULL OR ${table.deliveryWindowTo} >= ${table.deliveryWindowFrom}`,
    ),
    index("project_request_group_contact_email_idx").on(table.contactEmail),
  ],
);

export const projectRequest = pgTable(
  "project_request",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Uzupełniane dopiero przy pierwszym logowaniu z pasującym e mailem (AC-7),
    // nigdy przy samym wysłaniu formularza (spec 0037 Key invariants).
    clientId: uuid("client_id").references(() => client.id),
    // Spec 0077: projekt własny ModularHub (zamawiającym jest platforma, nie klient).
    // Tytuł obowiązkowy tylko dla projektu własnego; `platformMarkedQuoteId` to
    // tymczasowe oznaczenie admina, a `selectedQuoteId` dla projektu własnego
    // ustawia dopiero zakończenie wyboru.
    isPlatformOwned: boolean("is_platform_owned").notNull().default(false),
    title: text("title"),
    platformMarkedQuoteId: uuid("platform_marked_quote_id").references((): AnyPgColumn => projectQuote.id),
    contactName: text("contact_name").notNull(),
    // Znormalizowany (małe litery, przycięty) przed zapisem, żeby dopasowanie
    // przy logowaniu (AC-7) i limit zgłoszeń (AC-10) nie ominęły wariantów
    // wielkości liter tego samego adresu.
    contactEmail: text("contact_email").notNull(),
    contactPhone: text("contact_phone"),
    countryCode: text("country_code")
      .notNull()
      .references(() => country.code),
    locationDetail: text("location_detail"),
    projectType: projectTypeEnum("project_type").notNull(),
    families: jsonb("families").$type<(typeof productFamilyEnum.enumValues)[number][]>().notNull(),
    // Spec 0070 AC-8: jedna dokładna liczba domów (od 1, spec 0090 AC-5). Dawne kolumny zakresu
    // zniknęły w migracji 0060 (zwężenie, zadanie 24).
    unitCount: integer("unit_count").notNull(),
    floorAreaM2Min: real("floor_area_m2_min"),
    floorAreaM2Max: real("floor_area_m2_max"),
    completionStandard: completionStandardEnum("completion_standard"),
    startWindowFrom: date("start_window_from"),
    startWindowTo: date("start_window_to"),
    deliveryWindowFrom: date("delivery_window_from"),
    deliveryWindowTo: date("delivery_window_to"),
    extrasNote: text("extras_note"),
    // Spec 0075 AC-6: planowane użytkowanie, opcjonalne.
    intendedUse: intendedUseEnum("intended_use"),
    intendedUseMonths: integer("intended_use_months"),
    status: bulkRequestStatusEnum("status").notNull().default("open"),
    // AC-1 (spec 0062): ustawiane raz przy wstawieniu, nigdy przeliczane.
    trustSignal: trustSignalEnum("trust_signal").notNull().default("new"),
    // Spec 0070: przetarg. Termin składania ofert (domyślnie 14 dni od złożenia).
    deadlineAt: timestamp("deadline_at", { withTimezone: true })
      .notNull()
      .default(sql`now() + interval '14 days'`),
    // Wybór klienta przed połączeniem stron: jeden zapis na zapytaniu.
    selectedQuoteId: uuid("selected_quote_id").references((): AnyPgColumn => projectQuote.id),
    selectedAt: timestamp("selected_at", { withTimezone: true }),
    // Język maili do klienta, z języka strony, na której złożono zapytanie.
    contactLocale: text("contact_locale").notNull().default("pl"),
    createdByStaffUserId: text("created_by_staff_user_id").references(() => users.id),
    staffConsentNote: text("staff_consent_note"),
    summaryPublishedAt: timestamp("summary_published_at", { withTimezone: true }),
    // Spec 0070 AC-33: chwila ostatniej zmiany plików zapytania (wgranie, usunięcie,
    // ukrycie, przywrócenie), ustawiana w tym samym zapisie co zmiana.
    attachmentsChangedAt: timestamp("attachments_changed_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    closedReason: bulkCloseReasonEnum("closed_reason"),
    // Spec 0092: pozycja grupy. `positionIndex` nadaje wyzwalacz w bazie (drizzle/0079), nigdy kod.
    groupId: uuid("group_id").references(() => projectRequestGroup.id),
    positionIndex: smallint("position_index"),
    // Inspiracja z katalogu; nazwa i okładka kopiowane przy wysyłce (AC-15).
    inspirationProductId: uuid("inspiration_product_id").references(() => product.id, { onDelete: "set null" }),
    inspirationName: text("inspiration_name"),
    inspirationImageUrl: text("inspiration_image_url"),
    // Uwagi pozycji, osobno od ogólnych extras_note.
    positionNote: text("position_note"),
    // Spec 0093 AC-7, AC-12: podkategoria pozycji (czyta ją dopasowanie, więc prawdziwe kolumny)
    // i pola rodziny pozycji { v: 1, kind, investor, model }. Kształt dokumentu pilnuje Zod w
    // lib/project-request-position-specs.ts (wzorzec product.technical_specs).
    spaSubcategory: spaSubcategoryEnum("spa_subcategory"),
    containerSubcategory: containerSubcategoryEnum("container_subcategory"),
    positionSpecs: jsonb("position_specs"),
    // Spec 0093 AC-17: kopia project_request_group.site_scope z chwili utworzenia zapytania, żeby
    // zapytanie było pełne bez grupy.
    siteScope: jsonb("site_scope"),
    // Spec 0094: chwila zatwierdzenia przez admina, notatka odrzucenia widoczna dla inwestora i znacznik
    // „trafiło do bramki” (odróżnia nigdy niezatwierdzone zapytanie od zwykłego open sprzed wdrożenia).
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    reviewNote: text("review_note"),
    heldForReview: boolean("held_for_review").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check("project_request_site_scope_shape", sql`${table.siteScope} IS NULL OR jsonb_typeof(${table.siteScope}) = 'object'`),
    check(
      "project_request_spa_subcategory_family",
      sql`${table.spaSubcategory} IS NULL OR ${table.families} = '["spa-modulowe"]'::jsonb`,
    ),
    check(
      "project_request_container_subcategory_family",
      sql`${table.containerSubcategory} IS NULL OR ${table.families} = '["kontenery-modulowe"]'::jsonb`,
    ),
    check(
      "project_request_position_specs_shape",
      sql`${table.positionSpecs} IS NULL OR (jsonb_typeof(${table.positionSpecs}) = 'object' AND ${table.positionSpecs}->>'v' = '1')`,
    ),
    check(
      "project_request_group_position",
      sql`(${table.groupId} IS NULL) = (${table.positionIndex} IS NULL) AND (${table.positionIndex} IS NULL OR ${table.positionIndex} BETWEEN 1 AND 10)`,
    ),
    uniqueIndex("project_request_group_position_idx")
      .on(table.groupId, table.positionIndex)
      .where(sql`${table.groupId} IS NOT NULL`),
    index("project_request_group_id_idx").on(table.groupId),
    check("project_request_families_not_empty", sql`jsonb_array_length(${table.families}) > 0`),
    check(
      "project_request_unit_count",
      sql`${table.unitCount} >= 1`,
    ),
    check(
      "project_request_platform_title",
      sql`NOT ${table.isPlatformOwned} OR (${table.title} IS NOT NULL AND char_length(btrim(${table.title})) BETWEEN 3 AND 120)`,
    ),
    check(
      "project_request_intended_use_months",
      sql`${table.intendedUseMonths} IS NULL OR (${table.intendedUseMonths} BETWEEN 1 AND 11 AND ${table.intendedUse} = 'seasonal')`,
    ),
    check("project_request_contact_locale", sql`${table.contactLocale} IN ('pl', 'en', 'de', 'nl')`),
    check(
      "project_request_staff_consent",
      sql`${table.createdByStaffUserId} IS NULL OR ${table.staffConsentNote} IS NOT NULL OR ${table.isPlatformOwned}`,
    ),
    check(
      "project_request_closed_consistent",
      sql`(${table.status} = 'closed') = (${table.closedAt} IS NOT NULL AND ${table.closedReason} IS NOT NULL)`,
    ),
    check(
      "project_request_start_window_order",
      sql`${table.startWindowFrom} IS NULL OR ${table.startWindowTo} IS NULL OR ${table.startWindowTo} >= ${table.startWindowFrom}`,
    ),
    check(
      "project_request_delivery_window_order",
      sql`${table.deliveryWindowFrom} IS NULL OR ${table.deliveryWindowTo} IS NULL OR ${table.deliveryWindowTo} >= ${table.deliveryWindowFrom}`,
    ),
    index("project_request_contact_email_idx").on(table.contactEmail),
    index("project_request_client_id_idx").on(table.clientId),
  ],
);

// Zapytanie o konkretny, opublikowany produkt w dużej ilości (AC-4): odbiorca
// to bezpośrednio product.producerId, bez osobnej tabeli łączącej.
export const bulkProductInquiry = pgTable(
  "bulk_product_inquiry",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id").references(() => client.id),
    productId: uuid("product_id")
      .notNull()
      .references(() => product.id),
    contactName: text("contact_name").notNull(),
    contactEmail: text("contact_email").notNull(),
    contactPhone: text("contact_phone"),
    // Spec 0070 AC-8: jedna dokładna liczba domów (od 3). Dawne kolumny zakresu
    // zniknęły w migracji 0060 (zwężenie, zadanie 24).
    unitCount: integer("unit_count").notNull(),
    deliveryCountryCode: text("delivery_country_code")
      .notNull()
      .references(() => country.code),
    startWindowFrom: date("start_window_from"),
    startWindowTo: date("start_window_to"),
    deliveryWindowFrom: date("delivery_window_from"),
    deliveryWindowTo: date("delivery_window_to"),
    note: text("note"),
    // Spec 0075 AC-6: planowane użytkowanie, opcjonalne.
    intendedUse: intendedUseEnum("intended_use"),
    intendedUseMonths: integer("intended_use_months"),
    status: bulkRequestStatusEnum("status").notNull().default("open"),
    // Spec 0070: przetarg. Termin składania ofert (domyślnie 14 dni od złożenia).
    deadlineAt: timestamp("deadline_at", { withTimezone: true })
      .notNull()
      .default(sql`now() + interval '14 days'`),
    // Wybór klienta przed połączeniem stron: jeden zapis na zapytaniu.
    selectedQuoteId: uuid("selected_quote_id").references((): AnyPgColumn => projectQuote.id),
    selectedAt: timestamp("selected_at", { withTimezone: true }),
    // Język maili do klienta, z języka strony, na której złożono zapytanie.
    contactLocale: text("contact_locale").notNull().default("pl"),
    createdByStaffUserId: text("created_by_staff_user_id").references(() => users.id),
    staffConsentNote: text("staff_consent_note"),
    summaryPublishedAt: timestamp("summary_published_at", { withTimezone: true }),
    // Spec 0070 AC-33: chwila ostatniej zmiany plików zapytania (wgranie, usunięcie,
    // ukrycie, przywrócenie), ustawiana w tym samym zapisie co zmiana.
    attachmentsChangedAt: timestamp("attachments_changed_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    closedReason: bulkCloseReasonEnum("closed_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check("bulk_product_inquiry_unit_count", sql`${table.unitCount} >= 3`),
    check(
      "bulk_product_inquiry_intended_use_months",
      sql`${table.intendedUseMonths} IS NULL OR (${table.intendedUseMonths} BETWEEN 1 AND 11 AND ${table.intendedUse} = 'seasonal')`,
    ),
    check("bulk_product_inquiry_contact_locale", sql`${table.contactLocale} IN ('pl', 'en', 'de', 'nl')`),
    check(
      "bulk_product_inquiry_staff_consent",
      sql`${table.createdByStaffUserId} IS NULL OR ${table.staffConsentNote} IS NOT NULL`,
    ),
    check(
      "bulk_product_inquiry_closed_consistent",
      sql`(${table.status} = 'closed') = (${table.closedAt} IS NOT NULL AND ${table.closedReason} IS NOT NULL)`,
    ),
    check(
      "bulk_product_inquiry_start_window_order",
      sql`${table.startWindowFrom} IS NULL OR ${table.startWindowTo} IS NULL OR ${table.startWindowTo} >= ${table.startWindowFrom}`,
    ),
    check(
      "bulk_product_inquiry_delivery_window_order",
      sql`${table.deliveryWindowFrom} IS NULL OR ${table.deliveryWindowTo} IS NULL OR ${table.deliveryWindowTo} >= ${table.deliveryWindowFrom}`,
    ),
    index("bulk_product_inquiry_contact_email_idx").on(table.contactEmail),
    index("bulk_product_inquiry_client_id_idx").on(table.clientId),
    index("bulk_product_inquiry_product_id_idx").on(table.productId),
  ],
);

// Odpowiedź producenta, współdzielona przez obie ścieżki (AC-3, AC-5):
// dokładnie jedno z projectRequestId/bulkProductInquiryId jest ustawione.
// bigint zamiast integer na cenach (spec 0037 Feature design): integer starcza
// do ok. 21,4 mln EUR w groszach, zbyt ciasne dla projektu 100+ domów.
export const projectQuote = pgTable(
  "project_quote",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectRequestId: uuid("project_request_id").references(() => projectRequest.id),
    bulkProductInquiryId: uuid("bulk_product_inquiry_id").references(() => bulkProductInquiry.id),
    producerId: uuid("producer_id")
      .notNull()
      .references(() => producer.id),
    // Spec 0077: nazwa wariantu oferty, tylko dla projektu własnego (dla zapytań klientów NULL).
    variantLabel: text("variant_label"),
    currency: text("currency").notNull().default("EUR"),
    unitPriceCents: bigint("unit_price_cents", { mode: "number" }),
    // Spec 0095 AC-25: NULL tylko dla kind = 'pdf_only' (CHECK project_quote_form_has_price).
    totalPriceCents: bigint("total_price_cents", { mode: "number" }),
    kind: projectQuoteKindEnum("kind").notNull().default("form"),
    proposedLeadTimeWeeks: integer("proposed_lead_time_weeks"),
    notes: text("notes"),
    status: offerStatusEnum("status").notNull().default("active"),
    // AC-7 (spec 0062): ustawiane wyłącznie przez acceptProjectQuote, w tej
    // samej operacji, w której status przechodzi na 'accepted'; nigdy cofane.
    // Dziś matematycznie równoważne status = 'accepted' tej samej wyceny, ale
    // trzymane jako osobna kolumna pod odłożony ręczny override (Follow-up).
    contactRevealedAt: timestamp("contact_revealed_at", { withTimezone: true }),
    // Spec 0070: wspólny format oferty. scope_included i valid_until są wymagane
    // w akcji, w bazie nullable (stare oferty ich nie mają).
    priceTaxMode: quotePriceTaxModeEnum("price_tax_mode").notNull().default("net"),
    vatRatePercent: numeric("vat_rate_percent", { precision: 4, scale: 1 }),
    scopeIncluded: text("scope_included"),
    scopeExcluded: text("scope_excluded"),
    // { transport, assembly, crane }, każdy { mode: amount | range | tbd, ... }, Zod w aplikacji.
    logistics: jsonb("logistics").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    paymentPlan: text("payment_plan"),
    validUntil: date("valid_until"),
    warrantyNote: text("warranty_note"),
    deliveryWindowFrom: date("delivery_window_from"),
    deliveryWindowTo: date("delivery_window_to"),
    // Komentarz ModularHub, widoczny klientowi po publikacji.
    advisorNote: text("advisor_note"),
    // Bramka widoczności dla klienta (spec 0070 AC-13). NULL = klient oferty nie
    // widzi; ustawia ją publishSummary, zdejmuje unpublishQuote. Migracja 3
    // usunęła tymczasowy default now() z migracji 1.
    publishedToClientAt: timestamp("published_to_client_at", { withTimezone: true }),
    // Spec 0088 AC-24, AC-25: kiedy klient pierwszy raz zobaczył opublikowaną wycenę na
    // /panel/quotes. Ustawiane tylko z NULL na wartość, tylko przy niepustym published_to_client_at.
    clientViewedAt: timestamp("client_viewed_at", { withTimezone: true }),
    // Spec 0089 AC-10: kiedy firma producenta zobaczyła decyzję (accepted albo rejected) w panelu.
    // Ustawiane tylko z NULL na wartość przy otwarciu /producer/panel/board/[id], nigdy cofane.
    producerDecisionViewedAt: timestamp("producer_decision_viewed_at", { withTimezone: true }),
    producerOutcome: quoteProducerOutcomeEnum("producer_outcome"),
    producerOutcomeAt: timestamp("producer_outcome_at", { withTimezone: true }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      "project_quote_exactly_one_link",
      sql`((${table.projectRequestId} IS NOT NULL)::int + (${table.bulkProductInquiryId} IS NOT NULL)::int) = 1`,
    ),
    check("project_quote_unit_price_positive", sql`${table.unitPriceCents} IS NULL OR ${table.unitPriceCents} > 0`),
    check("project_quote_total_price_positive", sql`${table.totalPriceCents} > 0`),
    check("project_quote_form_has_price", sql`${table.kind} = 'pdf_only' OR ${table.totalPriceCents} IS NOT NULL`),
    check(
      "project_quote_delivery_window_order",
      sql`${table.deliveryWindowFrom} IS NULL OR ${table.deliveryWindowTo} IS NULL OR ${table.deliveryWindowTo} >= ${table.deliveryWindowFrom}`,
    ),
    // Najwyżej jedna wycena 'active' na parę (zapytanie, producent), osobny
    // indeks na każdy opcjonalny klucz obcy (NULL nigdy nie koliduje z NULL,
    // patrz lib/db/AGENTS.md, document_one_cover_per_product, więc rząd z
    // przeciwnej ścieżki po prostu nigdy nie trafia w ten indeks) — ten sam
    // wzorzec co offer_active_per_inquiry_producer (spec 0018).
    check(
      "project_quote_variant_label",
      sql`${table.variantLabel} IS NULL OR char_length(btrim(${table.variantLabel})) BETWEEN 1 AND 60`,
    ),
    // Spec 0077: etykieta wariantu wchodzi do klucza (dla klientów jest pusta, więc
    // zasada "jedna aktywna oferta na producenta" działa jak dawniej).
    uniqueIndex("project_quote_active_per_request_producer")
      .on(table.projectRequestId, table.producerId, sql`COALESCE(lower(btrim(${table.variantLabel})), '')`)
      .where(sql`${table.status} = 'active'`),
    uniqueIndex("project_quote_active_per_bulk_inquiry_producer")
      .on(table.bulkProductInquiryId, table.producerId)
      .where(sql`${table.status} = 'active'`),
    // Najwyżej jedna wycena 'accepted' na całe zapytanie, niezależnie od
    // producenta (AC-9): dwie równoległe akceptacje nie mogą obie się powieść.
    uniqueIndex("project_quote_accepted_per_request")
      .on(table.projectRequestId)
      .where(sql`${table.status} = 'accepted'`),
    uniqueIndex("project_quote_accepted_per_bulk_inquiry")
      .on(table.bulkProductInquiryId)
      .where(sql`${table.status} = 'accepted'`),
  ],
);

// Spec 0095: szkic wyceny producenta. Nigdy nie jest ofertą: żaden odczyt project_quote go nie
// widzi. Klucz jak w project_quote_active_per_request_producer: (producent, zapytanie, nazwa
// wariantu znormalizowana). Triggery z drizzle/0084 usuwają szkice przy zamknięciu zapytania.
export const projectQuoteDraft = pgTable(
  "project_quote_draft",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    producerId: uuid("producer_id")
      .notNull()
      .references(() => producer.id, { onDelete: "cascade" }),
    projectRequestId: uuid("project_request_id").references(() => projectRequest.id, { onDelete: "cascade" }),
    bulkProductInquiryId: uuid("bulk_product_inquiry_id").references(() => bulkProductInquiry.id, { onDelete: "cascade" }),
    variantKey: text("variant_key").notNull().default(""),
    baseQuoteId: uuid("base_quote_id").references(() => projectQuote.id, { onDelete: "set null" }),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    payloadVersion: smallint("payload_version").notNull().default(1),
    lastStep: smallint("last_step").notNull().default(1),
    revision: integer("revision").notNull().default(1),
    updatedByUserId: text("updated_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      "project_quote_draft_exactly_one_link",
      sql`((${table.projectRequestId} IS NOT NULL)::int + (${table.bulkProductInquiryId} IS NOT NULL)::int) = 1`,
    ),
    check(
      "project_quote_draft_product_inquiry_no_variant",
      sql`${table.bulkProductInquiryId} IS NULL OR ${table.variantKey} = ''`,
    ),
    check("project_quote_draft_last_step", sql`${table.lastStep} BETWEEN 1 AND 5`),
    uniqueIndex("project_quote_draft_per_request")
      .on(table.producerId, table.projectRequestId, table.variantKey)
      .where(sql`${table.projectRequestId} IS NOT NULL`),
    uniqueIndex("project_quote_draft_per_product_inquiry")
      .on(table.producerId, table.bulkProductInquiryId)
      .where(sql`${table.bulkProductInquiryId} IS NOT NULL`),
    index("project_quote_draft_producer_idx").on(table.producerId, table.updatedAt.desc()),
  ],
);

// Spec 0088 AC-14, AC-15: które ogłoszenie ModularProjects dany użytkownik producenta już
// otworzył (na osobę, nie na firmę). Wiersz powstaje najwyżej raz (ON CONFLICT DO NOTHING),
// viewed_at się nie zmienia. Licznik w menu i etykieta „Nowe” liczą brak wiersza.
export const projectRequestView = pgTable(
  "project_request_view",
  {
    projectRequestId: uuid("project_request_id")
      .notNull()
      .references(() => projectRequest.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    viewedAt: timestamp("viewed_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.projectRequestId, table.userId] }),
    index("project_request_view_user_idx").on(table.userId),
  ],
);

// Spec 0070 część D (AC-28 do AC-34): pliki inwestora dołączone do zapytania.
// Osobna tabela zamiast document, bo document.owner_user_id jest NOT NULL, a gość
// nie ma użytkownika. Typ i rodzaj autora w kolumnach tekstowych z CHECK (enum
// Postgresa jest nieodwracalny). Limity i stan zapytania egzekwuje wyzwalacz
// BEFORE INSERT (drizzle/0059), nie sam kod aplikacji.
export const inquiryAttachment = pgTable(
  "inquiry_attachment",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectRequestId: uuid("project_request_id").references(() => projectRequest.id),
    bulkProductInquiryId: uuid("bulk_product_inquiry_id").references(() => bulkProductInquiry.id),
    // Spec 0092 AC-18: plik wspólny grupy, widoczny w każdym jej zapytaniu.
    projectRequestGroupId: uuid("project_request_group_id").references(() => projectRequestGroup.id),
    // Spec 0092 AC-10: opcjonalna etykieta i dopisek do 200 znaków.
    label: attachmentLabelEnum("label"),
    caption: text("caption"),
    r2Key: text("r2_key").notNull(),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    uploadedByKind: text("uploaded_by_kind").notNull(),
    uploadedByUserId: text("uploaded_by_user_id").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    hiddenAt: timestamp("hidden_at", { withTimezone: true }),
    hiddenReason: text("hidden_reason"),
    hiddenByUserId: text("hidden_by_user_id").references(() => users.id),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedByKind: text("deleted_by_kind"),
    purgedAt: timestamp("purged_at", { withTimezone: true }),
  },
  (table) => [
    check(
      "inquiry_attachment_exactly_one_link",
      sql`((${table.projectRequestId} IS NOT NULL)::int + (${table.bulkProductInquiryId} IS NOT NULL)::int + (${table.projectRequestGroupId} IS NOT NULL)::int) = 1`,
    ),
    check("inquiry_attachment_caption_length", sql`${table.caption} IS NULL OR char_length(${table.caption}) <= 200`),
    check("inquiry_attachment_size_positive", sql`${table.sizeBytes} > 0`),
    check("inquiry_attachment_uploaded_by_kind", sql`${table.uploadedByKind} IN ('client', 'guest', 'staff')`),
    check(
      "inquiry_attachment_guest_has_no_user",
      sql`(${table.uploadedByKind} = 'guest') = (${table.uploadedByUserId} IS NULL)`,
    ),
    check(
      "inquiry_attachment_hidden_consistent",
      sql`(${table.hiddenAt} IS NOT NULL) = (${table.hiddenReason} IS NOT NULL AND ${table.hiddenByUserId} IS NOT NULL)`,
    ),
    check(
      "inquiry_attachment_deleted_consistent",
      sql`(${table.deletedAt} IS NOT NULL) = (${table.deletedByKind} IS NOT NULL)`,
    ),
    check(
      "inquiry_attachment_deleted_by_kind",
      sql`${table.deletedByKind} IS NULL OR ${table.deletedByKind} IN ('client', 'staff')`,
    ),
    index("inquiry_attachment_project_request_idx")
      .on(table.projectRequestId)
      .where(sql`${table.deletedAt} IS NULL`),
    index("inquiry_attachment_bulk_product_inquiry_idx")
      .on(table.bulkProductInquiryId)
      .where(sql`${table.deletedAt} IS NULL`),
    index("inquiry_attachment_project_request_group_idx")
      .on(table.projectRequestGroupId)
      .where(sql`${table.deletedAt} IS NULL`),
  ],
);

// Spec 0087: zgłoszenie problemu z Pomocy (panel producenta, panel inwestora, publiczna /help).
// Kontekst (strona, identyfikator błędu, przeglądarka) dokleja akcja, nie użytkownik.
// Zasada „guest wtedy i tylko wtedy, gdy brak user_id” jest sprawdzana w akcji, nie w CHECK,
// bo `on delete set null` przy kasowaniu konta złamałby takie ograniczenie.
export const supportTicket = pgTable(
  "support_ticket",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    actorKind: text("actor_kind").notNull(),
    contactEmail: text("contact_email").notNull(),
    category: text("category").notNull(),
    description: text("description").notNull(),
    pagePath: text("page_path"),
    errorId: text("error_id"),
    userAgent: text("user_agent"),
    locale: text("locale").notNull(),
    ipHash: text("ip_hash"),
    status: text("status").notNull().default("new"),
    adminNote: text("admin_note"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("support_ticket_reference_idx").on(table.reference),
    check("support_ticket_actor_kind", sql`${table.actorKind} IN ('producer', 'client', 'guest')`),
    check(
      "support_ticket_category",
      sql`${table.category} IN ('login', 'products', 'orders_offers', 'profile_verification', 'inquiries', 'offers_comparison', 'company_verification', 'files', 'other')`,
    ),
    check("support_ticket_description_length", sql`char_length(${table.description}) BETWEEN 10 AND 4000`),
    check("support_ticket_page_path_length", sql`${table.pagePath} IS NULL OR char_length(${table.pagePath}) <= 500`),
    check("support_ticket_error_id_length", sql`${table.errorId} IS NULL OR char_length(${table.errorId}) <= 100`),
    check("support_ticket_user_agent_length", sql`${table.userAgent} IS NULL OR char_length(${table.userAgent}) <= 500`),
    check("support_ticket_locale", sql`${table.locale} IN ('pl', 'en', 'de', 'nl')`),
    check("support_ticket_status", sql`${table.status} IN ('new', 'in_progress', 'resolved')`),
    index("support_ticket_status_created_idx").on(table.status, table.createdAt.desc()),
    index("support_ticket_user_created_idx").on(table.userId, table.createdAt),
    index("support_ticket_email_created_idx").on(table.contactEmail, table.createdAt),
    index("support_ticket_ip_created_idx").on(table.ipHash, table.createdAt),
  ],
);

// Spec 0087: zrzuty ekranu zgłoszenia (najwyżej 3, pilnuje akcja i polecenie SQL potwierdzenia).
export const supportTicketAttachment = pgTable(
  "support_ticket_attachment",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => supportTicket.id, { onDelete: "cascade" }),
    r2Key: text("r2_key").notNull(),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    purgedAt: timestamp("purged_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("support_ticket_attachment_r2_key_idx").on(table.r2Key),
    index("support_ticket_attachment_ticket_idx").on(table.ticketId),
    check("support_ticket_attachment_mime", sql`${table.mimeType} IN ('image/jpeg', 'image/png', 'image/webp')`),
    check("support_ticket_attachment_size", sql`${table.sizeBytes} BETWEEN 1 AND 5242880`),
  ],
);

// Spec 0085: zamiar bezpośredniego wgrania pliku do prywatnego R2. Jedno miejsce prawdy o
// rozpoczętych wgraniach (limity z oknem 15 minut, limit dzienny gościa, wyścig dwóch potwierdzeń,
// sprzątanie obiektów tymczasowych `uploads/<uuid>`).
export const uploadIntent = pgTable(
  "upload_intent",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    purpose: text("purpose").notNull(),
    projectRequestId: uuid("project_request_id").references(() => projectRequest.id),
    bulkProductInquiryId: uuid("bulk_product_inquiry_id").references(() => bulkProductInquiry.id),
    // Spec 0092: wgranie pliku wspólnego grupy.
    projectRequestGroupId: uuid("project_request_group_id").references(() => projectRequestGroup.id),
    projectQuoteId: uuid("project_quote_id").references(() => projectQuote.id),
    supportTicketId: uuid("support_ticket_id").references(() => supportTicket.id, { onDelete: "cascade" }),
    actorKind: text("actor_kind").notNull(),
    actorUserId: text("actor_user_id").references(() => users.id),
    r2Key: text("r2_key").notNull(),
    mimeType: text("mime_type").notNull(),
    declaredSizeBytes: integer("declared_size_bytes").notNull(),
    filename: text("filename").notNull(),
    consentConfirmed: boolean("consent_confirmed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    purgedAt: timestamp("purged_at", { withTimezone: true }),
  },
  (table) => [
    check(
      "upload_intent_purpose",
      sql`${table.purpose} IN ('inquiry_attachment', 'project_quote_pdf', 'support_attachment', 'project_quote_pdf_only')`,
    ),
    check("upload_intent_actor_kind", sql`${table.actorKind} IN ('staff', 'client', 'guest', 'producer')`),
    check("upload_intent_guest_has_no_user", sql`(${table.actorKind} = 'guest') = (${table.actorUserId} IS NULL)`),
    check("upload_intent_size_range", sql`${table.declaredSizeBytes} BETWEEN 1 AND 20971520`),
    check(
      "upload_intent_target",
      sql`(
        ${table.purpose} = 'inquiry_attachment'
        AND ((${table.projectRequestId} IS NOT NULL)::int + (${table.bulkProductInquiryId} IS NOT NULL)::int + (${table.projectRequestGroupId} IS NOT NULL)::int) = 1
        AND ${table.projectQuoteId} IS NULL
        AND ${table.supportTicketId} IS NULL
      ) OR (
        ${table.purpose} = 'project_quote_pdf'
        AND ${table.projectQuoteId} IS NOT NULL
        AND ${table.projectRequestId} IS NULL
        AND ${table.bulkProductInquiryId} IS NULL
        AND ${table.projectRequestGroupId} IS NULL
        AND ${table.supportTicketId} IS NULL
      ) OR (
        ${table.purpose} = 'support_attachment'
        AND ${table.supportTicketId} IS NOT NULL
        AND ${table.actorKind} IN ('client', 'producer')
        AND ${table.actorUserId} IS NOT NULL
        AND ${table.projectRequestId} IS NULL
        AND ${table.bulkProductInquiryId} IS NULL
        AND ${table.projectRequestGroupId} IS NULL
        AND ${table.projectQuoteId} IS NULL
      ) OR (
        ${table.purpose} = 'project_quote_pdf_only'
        AND ((${table.projectRequestId} IS NOT NULL)::int + (${table.bulkProductInquiryId} IS NOT NULL)::int) = 1
        AND ${table.projectQuoteId} IS NULL
        AND ${table.projectRequestGroupId} IS NULL
        AND ${table.supportTicketId} IS NULL
        AND ${table.actorKind} = 'producer'
      )`,
    ),
    uniqueIndex("upload_intent_r2_key_idx").on(table.r2Key),
    index("upload_intent_open_expires_idx")
      .on(table.expiresAt)
      .where(sql`${table.consumedAt} IS NULL AND ${table.purgedAt} IS NULL`),
    index("upload_intent_project_request_idx")
      .on(table.projectRequestId)
      .where(sql`${table.projectRequestId} IS NOT NULL AND ${table.consumedAt} IS NULL AND ${table.purgedAt} IS NULL`),
    index("upload_intent_bulk_inquiry_idx")
      .on(table.bulkProductInquiryId)
      .where(sql`${table.bulkProductInquiryId} IS NOT NULL AND ${table.consumedAt} IS NULL AND ${table.purgedAt} IS NULL`),
    index("upload_intent_project_quote_idx")
      .on(table.projectQuoteId)
      .where(sql`${table.projectQuoteId} IS NOT NULL AND ${table.consumedAt} IS NULL AND ${table.purgedAt} IS NULL`),
    index("upload_intent_project_request_group_idx")
      .on(table.projectRequestGroupId)
      .where(sql`${table.projectRequestGroupId} IS NOT NULL AND ${table.consumedAt} IS NULL AND ${table.purgedAt} IS NULL`),
    index("upload_intent_support_ticket_idx")
      .on(table.supportTicketId)
      .where(sql`${table.supportTicketId} IS NOT NULL`),
  ],
);

// Rozszerzenie producenta jeden do jednego (AC-6): brak osobnego id, PK = FK.
export const producerCapacityProfile = pgTable("producer_capacity_profile", {
  producerId: uuid("producer_id")
    .primaryKey()
    .references(() => producer.id),
  unitsPerMonth: integer("units_per_month"),
  productionLines: integer("production_lines"),
  // Lista {units, weeks}, walidowana schematem Zod (lib/producer-capacity-profile-specs.ts),
  // ten sam wzorzec co product.technicalSpecs (spec 0022).
  leadTimeTiers: jsonb("lead_time_tiers")
    .$type<{ units: number; weeks: number }[]>()
    .notNull()
    .default(sql`'[]'::jsonb`),
  maxModuleSizeM2: real("max_module_size_m2"),
  completionStandardsSupported: jsonb("completion_standards_supported")
    .$type<(typeof completionStandardEnum.enumValues)[number][]>()
    .notNull()
    .default(sql`'[]'::jsonb`),
  certifications: jsonb("certifications").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  canCustomizeClientDesign: boolean("can_customize_client_design").notNull().default(false),
  customizationNote: text("customization_note"),
  canHandleTransport: boolean("can_handle_transport").notNull().default(false),
  canHandleAssembly: boolean("can_handle_assembly").notNull().default(false),
  capabilityNote: text("capability_note"),
  pastProjectReferences: jsonb("past_project_references").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  volumeVerificationStatus: producerVerificationStatusEnum("volume_verification_status")
    .notNull()
    .default("not_submitted"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// Spec 0070: wyjątki admina od reguły dopasowania producentów (tylko project_request).
export const projectRequestProducerOverride = pgTable(
  "project_request_producer_override",
  {
    projectRequestId: uuid("project_request_id")
      .notNull()
      .references(() => projectRequest.id),
    producerId: uuid("producer_id")
      .notNull()
      .references(() => producer.id),
    mode: projectRequestOverrideModeEnum("mode").notNull(),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.projectRequestId, table.producerId] })],
);

// Spec 0070: dziennik wysłanych przypomnień, pilnuje, żeby wyszły dokładnie raz.
export const projectNotificationLog = pgTable(
  "project_notification_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectRequestId: uuid("project_request_id").references(() => projectRequest.id),
    bulkProductInquiryId: uuid("bulk_product_inquiry_id").references(() => bulkProductInquiry.id),
    producerId: uuid("producer_id").references(() => producer.id),
    kind: text("kind").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      "project_notification_log_exactly_one_target",
      sql`((${table.projectRequestId} IS NOT NULL)::int + (${table.bulkProductInquiryId} IS NOT NULL)::int) = 1`,
    ),
    // Wiersz z producent NULL (alert zespołu) nie koliduje sam ze sobą w zwykłym
    // unikalnym indeksie, więc COALESCE na stałą zamyka tę lukę.
    uniqueIndex("project_notification_log_unique_idx").on(
      sql`coalesce(${table.projectRequestId}, ${table.bulkProductInquiryId})`,
      sql`coalesce(${table.producerId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
      table.kind,
    ),
  ],
);

// Spec 0065: certyfikat firmy i ocena zgodności projektu z przepisami kraju
// rozdzielone od płaskiej listy certyfikatów. Status potwierdzenia ustawia
// wyłącznie administrator; CHECK pilnuje, że pola potwierdzenia są spójne ze statusem.
export const producerCertificationStatusEnum = pgEnum("producer_certification_status", [
  "self_reported",
  "platform_confirmed",
]);
export const complianceAssessmentStatusEnum = pgEnum("compliance_assessment_status", [
  "approved",
  "conditional",
  "blocked",
]);

const confirmationConsistent = <T extends { confirmationStatus: unknown; confirmedAt: unknown; confirmedBy: unknown }>(
  table: T,
) =>
  sql`(${table.confirmationStatus} = 'platform_confirmed' AND ${table.confirmedAt} IS NOT NULL AND ${table.confirmedBy} IS NOT NULL) OR (${table.confirmationStatus} = 'self_reported' AND ${table.confirmedAt} IS NULL AND ${table.confirmedBy} IS NULL)`;

export const producerCertification = pgTable(
  "producer_certification",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    producerId: uuid("producer_id")
      .notNull()
      .references(() => producer.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    issuer: text("issuer"),
    confirmationStatus: producerCertificationStatusEnum("confirmation_status").notNull().default("self_reported"),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    confirmedBy: text("confirmed_by").references(() => users.id, { onDelete: "restrict" }),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique("producer_certification_producer_name_unique").on(table.producerId, table.name),
    index("producer_certification_producer_idx").on(table.producerId),
    check("producer_certification_name_length", sql`char_length(btrim(${table.name})) between 1 and 200`),
    check("producer_certification_confirmation_consistent", confirmationConsistent(table)),
  ],
);

export const productComplianceAssessment = pgTable(
  "product_compliance_assessment",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => product.id, { onDelete: "cascade" }),
    countryCode: text("country_code")
      .notNull()
      .references(() => country.code),
    rule: text("rule").notNull(),
    status: complianceAssessmentStatusEnum("status").notNull(),
    reason: text("reason").notNull(),
    confirmationStatus: producerCertificationStatusEnum("confirmation_status").notNull().default("self_reported"),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    confirmedBy: text("confirmed_by").references(() => users.id, { onDelete: "restrict" }),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique("product_compliance_assessment_product_country_rule_unique").on(
      table.productId,
      table.countryCode,
      table.rule,
    ),
    check("product_compliance_assessment_rule_nonempty", sql`char_length(btrim(${table.rule})) > 0`),
    check("product_compliance_assessment_reason_nonempty", sql`char_length(btrim(${table.reason})) > 0`),
    check("product_compliance_assessment_confirmation_consistent", confirmationConsistent(table)),
  ],
);

// Spec 0075: parametry izolacji przegród produktu (U, Rc), każdy z własną metodą,
// datą i potwierdzeniem administratora (ten sam wzorzec co spec 0065).
export const productEnvelopeParameter = pgTable(
  "product_envelope_parameter",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => product.id, { onDelete: "cascade" }),
    element: envelopeElementEnum("element").notNull(),
    quantity: envelopeQuantityEnum("quantity").notNull(),
    value: numeric("value", { precision: 6, scale: 3 }).notNull(),
    method: envelopeMethodEnum("method").notNull(),
    methodNote: text("method_note"),
    asOfDate: date("as_of_date").notNull(),
    confirmationStatus: producerCertificationStatusEnum("confirmation_status").notNull().default("self_reported"),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    confirmedBy: text("confirmed_by").references(() => users.id, { onDelete: "restrict" }),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique("product_envelope_parameter_product_element_quantity_unique").on(
      table.productId,
      table.element,
      table.quantity,
    ),
    index("product_envelope_parameter_product_idx").on(table.productId),
    check(
      "product_envelope_parameter_quantity_by_element",
      sql`(${table.element} IN ('window', 'glazing', 'door') AND ${table.quantity} = 'u_value') OR ${table.element} IN ('wall', 'roof', 'floor_ground', 'floor_air')`,
    ),
    check(
      "product_envelope_parameter_value_range",
      sql`(${table.quantity} = 'u_value' AND ${table.value} BETWEEN 0.05 AND 6) OR (${table.quantity} = 'rc_value' AND ${table.value} BETWEEN 0.1 AND 20)`,
    ),
    check(
      "product_envelope_parameter_method_note_length",
      sql`${table.methodNote} IS NULL OR char_length(${table.methodNote}) <= 300`,
    ),
    check("product_envelope_parameter_confirmation_consistent", confirmationConsistent(table)),
  ],
);

// ---------------------------------------------------------------------------
// Płatność i dokumenty
// ---------------------------------------------------------------------------

export const payment = pgTable("payment", {
  id: uuid("id").primaryKey().defaultRandom(),
  purpose: paymentPurposeEnum("purpose").notNull(),
  amountCents: integer("amount_cents").notNull(),
  currency: text("currency").notNull().default("EUR"),
  status: paymentStatusEnum("status").notNull().default("pending"),
  providerReference: text("provider_reference"),
  orderId: uuid("order_id").references(() => order.id),
  plotAnalysisResultId: uuid("plot_analysis_result_id").references(() => plotAnalysisResult.id),
  paidByUserId: text("paid_by_user_id")
    .notNull()
    .references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const document = pgTable(
  "document",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    r2Key: text("r2_key").notNull(),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    purpose: documentPurposeEnum("purpose").notNull(),
    // Zastępuje dzisiejsze coverImageUrl/featuredPhotoUrl (spec 0018 Feature design).
    isCover: boolean("is_cover").notNull().default(false),
    sortOrder: integer("sort_order"),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => users.id),
    productId: uuid("product_id").references(() => product.id),
    // Puste znaczy: dokument dotyczy każdego wariantu tego produktu (spec 0041
    // Feature design). document_one_cover_per_product niżej zostaje bez zmian,
    // bo nadal działa na poziomie produktu, nie wariantu.
    productVariantId: uuid("product_variant_id").references(() => productVariant.id),
    orderStageEventId: uuid("order_stage_event_id").references(() => orderStageEvent.id),
    producerId: uuid("producer_id").references(() => producer.id),
    // Ustawiane wyłącznie dla purpose = 'project_quote_pdf' (spec 0063 Feature
    // design), tak jak każde inne specific FK na tej tabeli; bez ON DELETE
    // CASCADE, bo project_quote nigdy nie jest usuwana, tylko zmienia status.
    projectQuoteId: uuid("project_quote_id").references(() => projectQuote.id),
    // Wersja układu wnętrz (spec 0069): opcja z grupy single, do której należy
    // ten rzut. Puste znaczy rzut produktu bez wersji (zapasowy, jak dotąd).
    // Tylko dla purpose = 'product_floor_plan' (CHECK niżej).
    productOptionId: uuid("product_option_id").references(() => productOption.id),
    // Piętro rzutu: parter, pietro albo poddasze (spec 0069). Tekst z CHECK
    // zamiast enuma Postgresa, bo enum jest nieodwracalny. Puste: podpis
    // neutralny "Rzut N".
    floorLevel: text("floor_level"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    check(
      "document_product_option_floor_plan_only",
      sql`${table.productOptionId} IS NULL OR ${table.purpose} = 'product_floor_plan'`,
    ),
    check(
      "document_floor_level_values",
      sql`${table.floorLevel} IS NULL OR ${table.floorLevel} IN ('parter', 'pietro', 'poddasze')`,
    ),
    index("document_product_option_idx").on(table.productId, table.productOptionId),
    // Najwyżej jedna okładka (is_cover) na produkt, filtrowane też po purpose
    // (spec 0031 Feature design): bez tego filtru zdjęcie i przyszły rzut
    // techniczny tego samego produktu mogłyby rywalizować o ten sam indeks.
    uniqueIndex("document_one_cover_per_product")
      .on(table.productId)
      .where(sql`${table.isCover} AND ${table.purpose} = 'product_photo' AND ${table.deletedAt} IS NULL`),
    // Najwyżej jeden aktywny plik specyfikacji na produkt (spec 0049 AC-6,
    // AC-7): ten sam wzorzec co document_one_cover_per_product, bez filtru
    // is_cover bo ten purpose nigdy go nie ustawia.
    uniqueIndex("document_one_specification_per_product")
      .on(table.productId)
      .where(sql`${table.purpose} = 'product_specification' AND ${table.deletedAt} IS NULL`),
    // Najwyżej jeden aktywny PDF sprzedażowy na produkt (spec 0050 AC-25,
    // AC-26), dokładnie ten sam wzorzec co specyfikacja wyżej.
    uniqueIndex("document_one_sales_pdf_per_product")
      .on(table.productId)
      .where(sql`${table.purpose} = 'product_sales_pdf' AND ${table.deletedAt} IS NULL`),
    // Najwyżej jeden aktywny PDF wyceny na wycenę (spec 0063 AC-5), ten sam
    // wzorzec co wyżej; rewizja wyceny to nowy wiersz project_quote (nowy
    // id), więc nigdy nie koliduje z plikiem poprzedniej rewizji.
    uniqueIndex("document_one_quote_pdf_per_quote")
      .on(table.projectQuoteId)
      .where(sql`${table.purpose} = 'project_quote_pdf' AND ${table.deletedAt} IS NULL`),
  ],
);

// ---------------------------------------------------------------------------
// Import projektu domu z PDF, spec 0047. Te tabele przechowują wyłącznie
// zwalidowane dane przeglądu. Pełny OCR i surowa odpowiedź modelu nigdy nie
// trafiają do bazy.
// ---------------------------------------------------------------------------

export const aiExtractionSession = pgTable(
  "ai_extraction_session",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => product.id, { onDelete: "cascade" }),
    producerId: uuid("producer_id")
      .notNull()
      .references(() => producer.id),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => users.id),
    status: aiExtractionStatusEnum("status").notNull().default("uploading"),
    currentStage: aiExtractionStageEnum("current_stage").notNull().default("upload"),
    progress: integer("progress").notNull().default(0),
    attemptCount: integer("attempt_count").notNull().default(0),
    lastHeartbeatAt: timestamp("last_heartbeat_at", { withTimezone: true }),
    decisionRevision: integer("decision_revision").notNull().default(0),
    schemaVersion: text("schema_version").notNull(),
    baseLocale: text("base_locale").notNull().default("pl"),
    targetLocales: text("target_locales").array().notNull().default(sql`ARRAY['en', 'de', 'nl']::text[]`),
    provider: text("provider").notNull().default("azure"),
    model: text("model").notNull(),
    safeErrorCode: text("safe_error_code"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    retentionDueAt: timestamp("retention_due_at", { withTimezone: true }),
    purgedAt: timestamp("purged_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("ai_extraction_session_product_created_idx").on(table.productId, table.createdAt),
    index("ai_extraction_session_producer_created_idx").on(table.producerId, table.createdAt),
    uniqueIndex("ai_extraction_session_one_active_per_producer")
      .on(table.producerId)
      .where(sql`${table.status} IN ('uploading', 'queued', 'scanning', 'extracting', 'normalizing', 'applying', 'cancel_requested')`),
    check("ai_extraction_session_progress_range", sql`${table.progress} BETWEEN 0 AND 100`),
    check("ai_extraction_session_attempt_nonnegative", sql`${table.attemptCount} >= 0`),
    check("ai_extraction_session_locale_contract", sql`${table.baseLocale} = 'pl' AND ${table.targetLocales} = ARRAY['en', 'de', 'nl']::text[]`),
  ],
);

export const aiSourceDocument = pgTable(
  "ai_source_document",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => aiExtractionSession.id, { onDelete: "cascade" }),
    documentId: uuid("document_id")
      .notNull()
      .references(() => document.id),
    safeFilename: text("safe_filename").notNull(),
    sha256: text("sha256").notNull(),
    pageCount: integer("page_count").notNull(),
    detectedLanguage: text("detected_language"),
    pdfKind: aiPdfKindEnum("pdf_kind").notNull(),
    ocrStatus: aiOcrStatusEnum("ocr_status").notNull().default("pending"),
    sortOrder: integer("sort_order").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("ai_source_document_session_sha_unique").on(table.sessionId, table.sha256),
    uniqueIndex("ai_source_document_session_sort_unique").on(table.sessionId, table.sortOrder),
    uniqueIndex("ai_source_document_document_unique").on(table.documentId),
    check("ai_source_document_page_count_positive", sql`${table.pageCount} > 0`),
    check("ai_source_document_sort_nonnegative", sql`${table.sortOrder} >= 0`),
  ],
);

// Kształt jsonb normalization_metadata niżej, dawniej importowany z
// lib/house-ai-schemas.ts (usunięty razem z resztą kodu spec 0047, patrz
// spec 0050 AC-39); tabela sama zostaje aż do migracji usuwającej (zadanie 11).
type FxNormalizationMetadata = {
  kind: "fx";
  provider: "ECB";
  series: string;
  sourceAmount: string;
  sourceCurrency: string;
  targetCurrency: "EUR";
  rate: string;
  rateDate: string;
  retrievedAt: string;
  rounding: "HALF_UP_2";
};

export const aiFieldCandidate = pgTable(
  "ai_field_candidate",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => aiExtractionSession.id, { onDelete: "cascade" }),
    sourceCandidateId: uuid("source_candidate_id").references((): AnyPgColumn => aiFieldCandidate.id),
    fieldPath: text("field_path").notNull(),
    entityKey: text("entity_key"),
    parentEntityKey: text("parent_entity_key"),
    rawValue: jsonb("raw_value").notNull(),
    normalizedValue: jsonb("normalized_value").notNull(),
    normalizationMetadata: jsonb("normalization_metadata").$type<FxNormalizationMetadata>(),
    origin: aiCandidateOriginEnum("origin").notNull(),
    confidence: aiConfidenceEnum("confidence").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("ai_field_candidate_session_field_idx").on(table.sessionId, table.fieldPath)],
);

export const aiCandidateEvidence = pgTable(
  "ai_candidate_evidence",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    candidateId: uuid("candidate_id")
      .notNull()
      .references(() => aiFieldCandidate.id, { onDelete: "cascade" }),
    sourceDocumentId: uuid("source_document_id")
      .notNull()
      .references(() => aiSourceDocument.id, { onDelete: "cascade" }),
    evidenceType: aiEvidenceTypeEnum("evidence_type").notNull(),
    pageNumber: integer("page_number"),
    excerpt: text("excerpt"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("ai_candidate_evidence_candidate_idx").on(table.candidateId),
    check("ai_candidate_evidence_page_positive", sql`${table.pageNumber} IS NULL OR ${table.pageNumber} > 0`),
  ],
);

export const aiFieldSnapshot = pgTable(
  "ai_field_snapshot",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => aiExtractionSession.id, { onDelete: "cascade" }),
    fieldPath: text("field_path").notNull(),
    entityKey: text("entity_key"),
    parentEntityKey: text("parent_entity_key"),
    snapshotValue: jsonb("snapshot_value").notNull(),
    valueHash: text("value_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique("ai_field_snapshot_identity_unique")
      .on(table.sessionId, table.fieldPath, table.entityKey, table.parentEntityKey)
      .nullsNotDistinct(),
  ],
);

export const aiFieldDecision = pgTable(
  "ai_field_decision",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => aiExtractionSession.id, { onDelete: "cascade" }),
    selectedCandidateId: uuid("selected_candidate_id").references(() => aiFieldCandidate.id),
    previousDecisionId: uuid("previous_decision_id").references((): AnyPgColumn => aiFieldDecision.id),
    fieldPath: text("field_path").notNull(),
    entityKey: text("entity_key"),
    parentEntityKey: text("parent_entity_key"),
    finalValue: jsonb("final_value").notNull(),
    decisionType: aiDecisionTypeEnum("decision_type").notNull(),
    version: integer("version").notNull(),
    comparedValueHash: text("compared_value_hash"),
    decidedByUserId: text("decided_by_user_id")
      .notNull()
      .references(() => users.id),
    decidedAt: timestamp("decided_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique("ai_field_decision_identity_version_unique")
      .on(table.sessionId, table.fieldPath, table.entityKey, table.parentEntityKey, table.version)
      .nullsNotDistinct(),
    index("ai_field_decision_session_decided_idx").on(table.sessionId, table.decidedAt),
    check("ai_field_decision_version_positive", sql`${table.version} > 0`),
  ],
);

export const aiTranslationRequest = pgTable(
  "ai_translation_request",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => aiExtractionSession.id, { onDelete: "cascade" }),
    fieldPath: text("field_path").notNull(),
    entityKey: text("entity_key"),
    parentEntityKey: text("parent_entity_key"),
    sourceDecisionId: uuid("source_decision_id")
      .notNull()
      .references(() => aiFieldDecision.id),
    targetLocale: aiTranslationLocaleEnum("target_locale").notNull(),
    status: aiTranslationStatusEnum("status").notNull().default("queued"),
    candidateId: uuid("candidate_id").references(() => aiFieldCandidate.id),
    safeErrorCode: text("safe_error_code"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("ai_translation_request_source_locale_unique").on(table.sourceDecisionId, table.targetLocale),
    index("ai_translation_request_session_status_idx").on(table.sessionId, table.status),
  ],
);

export const aiDocumentIssue = pgTable(
  "ai_document_issue",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => aiExtractionSession.id, { onDelete: "cascade" }),
    sourceDocumentId: uuid("source_document_id")
      .notNull()
      .references(() => aiSourceDocument.id, { onDelete: "cascade" }),
    pageFrom: integer("page_from"),
    pageTo: integer("page_to"),
    issueCode: text("issue_code").notNull(),
    stage: aiDocumentIssueStageEnum("stage").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("ai_document_issue_session_idx").on(table.sessionId),
    check("ai_document_issue_page_range", sql`(${table.pageFrom} IS NULL AND ${table.pageTo} IS NULL) OR (${table.pageFrom} > 0 AND ${table.pageTo} >= ${table.pageFrom})`),
  ],
);

export const aiDocumentAcknowledgement = pgTable(
  "ai_document_acknowledgement",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => aiExtractionSession.id, { onDelete: "cascade" }),
    documentIssueId: uuid("document_issue_id")
      .notNull()
      .references(() => aiDocumentIssue.id, { onDelete: "cascade" }),
    acknowledgedByUserId: text("acknowledged_by_user_id")
      .notNull()
      .references(() => users.id),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("ai_document_acknowledgement_issue_unique").on(table.sessionId, table.documentIssueId)],
);

export const aiAdditionalObservation = pgTable(
  "ai_additional_observation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => aiExtractionSession.id, { onDelete: "cascade" }),
    sourceDocumentId: uuid("source_document_id")
      .notNull()
      .references(() => aiSourceDocument.id, { onDelete: "cascade" }),
    pageNumber: integer("page_number").notNull(),
    label: text("label").notNull(),
    value: text("value").notNull(),
    excerpt: text("excerpt").notNull(),
    confidence: aiConfidenceEnum("confidence").notNull(),
    reviewStatus: aiObservationReviewStatusEnum("review_status").notNull().default("unreviewed"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("ai_additional_observation_session_idx").on(table.sessionId),
    check("ai_additional_observation_page_positive", sql`${table.pageNumber} > 0`),
  ],
);

export const aiUsageEvent = pgTable(
  "ai_usage_event",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => aiExtractionSession.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    service: text("service").notNull(),
    region: text("region").notNull(),
    meter: text("meter").notNull(),
    quantity: numeric("quantity", { precision: 18, scale: 6 }).notNull(),
    unit: text("unit").notNull(),
    currency: text("currency").notNull().default("USD"),
    unitPrice: numeric("unit_price", { precision: 18, scale: 8 }).notNull(),
    rateRetrievedAt: timestamp("rate_retrieved_at", { withTimezone: true }).notNull(),
    estimatedCost: numeric("estimated_cost", { precision: 18, scale: 8 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("ai_usage_event_session_idx").on(table.sessionId)],
);

export const aiSupportAccessGrant = pgTable(
  "ai_support_access_grant",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    administratorUserId: text("administrator_user_id")
      .notNull()
      .references(() => users.id),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => aiExtractionSession.id, { onDelete: "cascade" }),
    sourceDocumentId: uuid("source_document_id")
      .notNull()
      .references(() => aiSourceDocument.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("ai_support_access_grant_expiry_idx").on(table.expiresAt)],
);

export const aiSupportAccessAudit = pgTable(
  "ai_support_access_audit",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => users.id),
    actorRole: roleEnum("actor_role").notNull(),
    sessionId: uuid("session_id").references(() => aiExtractionSession.id, { onDelete: "set null" }),
    sourceDocumentId: uuid("source_document_id").references(() => aiSourceDocument.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    reason: text("reason").notNull(),
    result: aiSupportAccessResultEnum("result").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("ai_support_access_audit_created_idx").on(table.createdAt)],
);

// ---------------------------------------------------------------------------
// Audyt: wypełniane triggerem Postgres (migracja 0002), nie kodem aplikacji
// (spec 0018 Rationale). Tabela append-only.
// ---------------------------------------------------------------------------

export const auditLog = pgTable("audit_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorUserId: text("actor_user_id").references(() => users.id),
  action: auditActionEnum("action").notNull(),
  tableName: text("table_name").notNull(),
  // Stringified PK: uuid dla większości tabel, id tekstowe dla users.
  recordId: text("record_id").notNull(),
  oldValues: jsonb("old_values").$type<Record<string, unknown>>(),
  newValues: jsonb("new_values").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// Spec 0077 część B: własne grupy producentów admina (lista odbiorców projektu własnego). Nazwa
// jest unikalna po lower(btrim(name)). Gotowe grupy po rodzinie produktu nie mają tabeli, liczą się
// na żywo. Producent nigdy nie widzi grup (AC-28).
export const producerGroup = pgTable(
  "producer_group",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    description: text("description"),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("producer_group_name_unique").on(sql`lower(btrim(${table.name}))`),
    check("producer_group_name_length", sql`char_length(btrim(${table.name})) BETWEEN 2 AND 60`),
    check("producer_group_description_length", sql`${table.description} IS NULL OR char_length(${table.description}) <= 300`),
  ],
);

export const producerGroupMember = pgTable(
  "producer_group_member",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => producerGroup.id, { onDelete: "cascade" }),
    producerId: uuid("producer_id")
      .notNull()
      .references(() => producer.id),
    addedAt: timestamp("added_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.groupId, table.producerId] }), index("producer_group_member_producer_idx").on(table.producerId)],
);

// Spec 0079 etap 2 (AC-10, AC-13, AC-14, AC-15): dziennik maili do producentów, jeden wiersz
// na jednego odbiorcę. Id powstaje przed wysyłką (trafia do tagu Resend `message_id`).
// Celowo nie ma tu adresu e mail odbiorcy (AC-15), odbiorca to tylko `recipient_user_id`.
// Kolumny `tracked`, `first_*`, `*_count` czekają na etap 3 (pikselka i przekierowanie), dziś
// wypełnia je tylko wysyłka (`tracked = false`) i webhook Resend (`delivered/bounced/complained`).
export const emailMessage = pgTable(
  "email_message",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    resendEmailId: text("resend_email_id").unique(),
    emailType: text("email_type").notNull(),
    entityId: text("entity_id").notNull(),
    producerId: uuid("producer_id")
      .notNull()
      .references(() => producer.id),
    recipientUserId: text("recipient_user_id").references(() => users.id, { onDelete: "set null" }),
    tracked: boolean("tracked").notNull().default(false),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    bouncedAt: timestamp("bounced_at", { withTimezone: true }),
    complainedAt: timestamp("complained_at", { withTimezone: true }),
    firstOpenedAt: timestamp("first_opened_at", { withTimezone: true }),
    firstClickedAt: timestamp("first_clicked_at", { withTimezone: true }),
    openCount: integer("open_count").notNull().default(0),
    clickCount: integer("click_count").notNull().default(0),
  },
  (table) => [
    index("email_message_producer_sent_idx").on(table.producerId, table.sentAt),
    index("email_message_type_sent_idx").on(table.emailType, table.sentAt),
  ],
);

// Spec 0079 etap 3 (AC-15, AC-18, AC-19, AC-20): historia zgód użytkowników. Jedna aktywna zgoda
// danego rodzaju na użytkownika (częściowy indeks unikalny), wycofanie ustawia `withdrawn_at`
// i nie kasuje wiersza, ponowna zgoda to nowy wiersz. Bez adresu e mail (AC-15).
export const userConsentKindEnum = pgEnum("user_consent_kind", ["producer_email_tracking"]);

export const userConsent = pgTable(
  "user_consent",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    kind: userConsentKindEnum("kind").notNull(),
    textVersion: text("text_version").notNull(),
    grantedAt: timestamp("granted_at", { withTimezone: true }).defaultNow().notNull(),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
  },
  (table) => [
    index("user_consent_user_kind_idx").on(table.userId, table.kind),
    uniqueIndex("user_consent_one_active_per_kind")
      .on(table.userId, table.kind)
      .where(sql`${table.withdrawnAt} IS NULL`),
  ],
);

// Spec 0079 etap 3 (AC-20, AC-21, AC-22, AC-23): surowe otwarcia i kliknięcia maili w wariancie
// śledzonym. Czyszczone po 13 miesiącach (cron), sumy zostają w `email_message`. Bez adresu e mail.
export const emailEventKindEnum = pgEnum("email_event_kind", ["opened", "clicked"]);

export const emailEvent = pgTable(
  "email_event",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    messageId: uuid("message_id")
      .notNull()
      .references(() => emailMessage.id, { onDelete: "cascade" }),
    kind: emailEventKindEnum("kind").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).defaultNow().notNull(),
    targetUrl: text("target_url"),
    likelyAutomatic: boolean("likely_automatic").notNull().default(false),
  },
  (table) => [index("email_event_message_kind_idx").on(table.messageId, table.kind)],
);

// ---------------------------------------------------------------------------
// Spec 0080: notatnik rozmów z kontrahentami (panel admina, /internal/conversations).
// Firma to `partner` (przedrostek `crm_`), żeby nie mylić jej z organizacją z innych miejsc.
// Ograniczenia typu CHECK na tekście zamiast enumów Postgresa (enumu nie da się cofnąć).
// Status sprawy nie jest zapisany, wylicza go `lib/conversations/queries.ts` z zadań.
// ---------------------------------------------------------------------------

const crmLinkConsistent = <T extends { linkKind: unknown; linkId: unknown }>(table: T) =>
  sql`(${table.linkKind} IS NULL AND ${table.linkId} IS NULL) OR (${table.linkKind} IS NOT NULL AND ${table.linkId} IS NOT NULL)`;

const crmLinkKindValid = <T extends { linkKind: unknown }>(table: T) =>
  sql`${table.linkKind} IS NULL OR ${table.linkKind} IN ('producer', 'project_request', 'bulk_product_inquiry', 'case', 'product')`;

export const crmPartner = pgTable(
  "crm_partner",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    kind: text("kind").notNull(),
    website: text("website"),
    countryCode: text("country_code").references(() => country.code),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    notes: text("notes"),
    producerId: uuid("producer_id").references(() => producer.id),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
  },
  (table) => [
    check(
      "crm_partner_kind_valid",
      sql`${table.kind} IN ('producent', 'dostawca', 'klient', 'partner', 'inny')`,
    ),
    // Archiwizacja nie zwalnia producenta, więc przywrócenie nie zderzy się z inną firmą.
    uniqueIndex("crm_partner_one_per_producer")
      .on(table.producerId)
      .where(sql`${table.producerId} IS NOT NULL`),
    index("crm_partner_lower_name_idx").on(sql`lower(${table.name})`),
  ],
);

export const crmContact = pgTable(
  "crm_contact",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    partnerId: uuid("partner_id")
      .notNull()
      .references(() => crmPartner.id),
    name: text("name").notNull(),
    role: text("role"),
    phone: text("phone"),
    email: text("email"),
    preferredChannel: text("preferred_channel"),
    language: text("language"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    unique("crm_contact_id_partner_unique").on(table.id, table.partnerId),
    index("crm_contact_partner_idx").on(table.partnerId),
    check(
      "crm_contact_channel_valid",
      sql`${table.preferredChannel} IS NULL OR ${table.preferredChannel} IN ('phone', 'whatsapp', 'email')`,
    ),
    check(
      "crm_contact_language_valid",
      sql`${table.language} IS NULL OR ${table.language} IN ('pl', 'en', 'de', 'nl')`,
    ),
  ],
);

export const crmThread = pgTable(
  "crm_thread",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    partnerId: uuid("partner_id")
      .notNull()
      .references(() => crmPartner.id),
    title: text("title").notNull(),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => users.id),
    templateKey: text("template_key"),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    closedBy: text("closed_by").references(() => users.id),
    linkKind: text("link_kind"),
    linkId: text("link_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique("crm_thread_id_partner_unique").on(table.id, table.partnerId),
    index("crm_thread_partner_idx").on(table.partnerId),
    check("crm_thread_link_consistent", crmLinkConsistent(table)),
    check("crm_thread_link_kind_valid", crmLinkKindValid(table)),
    check(
      "crm_thread_closed_consistent",
      sql`(${table.closedAt} IS NULL AND ${table.closedBy} IS NULL) OR (${table.closedAt} IS NOT NULL AND ${table.closedBy} IS NOT NULL)`,
    ),
  ],
);

export const crmEntry = pgTable(
  "crm_entry",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Zwykły FK jest konieczny: klucze złożone niżej są pomijane, gdy pierwsza kolumna jest pusta.
    partnerId: uuid("partner_id")
      .notNull()
      .references(() => crmPartner.id),
    threadId: uuid("thread_id"),
    contactId: uuid("contact_id"),
    authorUserId: text("author_user_id")
      .notNull()
      .references(() => users.id),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    direction: text("direction").notNull(),
    channel: text("channel").notNull(),
    body: text("body").notNull(),
    source: text("source").notNull().default("web"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: "crm_entry_thread_partner_fk",
      columns: [table.threadId, table.partnerId],
      foreignColumns: [crmThread.id, crmThread.partnerId],
    }),
    foreignKey({
      name: "crm_entry_contact_partner_fk",
      columns: [table.contactId, table.partnerId],
      foreignColumns: [crmContact.id, crmContact.partnerId],
    }),
    index("crm_entry_partner_occurred_idx").on(table.partnerId, sql`${table.occurredAt} DESC`),
    index("crm_entry_thread_occurred_idx").on(table.threadId, table.occurredAt),
    check("crm_entry_direction_valid", sql`${table.direction} IN ('outbound', 'inbound', 'internal')`),
    check(
      "crm_entry_channel_valid",
      sql`${table.channel} IN ('phone', 'whatsapp', 'email', 'meeting', 'platform', 'other')`,
    ),
    check("crm_entry_source_valid", sql`${table.source} IN ('web', 'bot')`),
  ],
);

export const crmEntryAttachment = pgTable(
  "crm_entry_attachment",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    entryId: uuid("entry_id")
      .notNull()
      .references(() => crmEntry.id),
    r2Key: text("r2_key").notNull(),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    uploadedBy: text("uploaded_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("crm_entry_attachment_entry_idx").on(table.entryId),
    check("crm_entry_attachment_size_valid", sql`${table.sizeBytes} > 0 AND ${table.sizeBytes} <= 20971520`),
    check(
      "crm_entry_attachment_mime_valid",
      sql`${table.mimeType} IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')`,
    ),
  ],
);

export const crmTask = pgTable(
  "crm_task",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    partnerId: uuid("partner_id")
      .notNull()
      .references(() => crmPartner.id),
    threadId: uuid("thread_id"),
    title: text("title").notNull(),
    note: text("note"),
    dueDate: date("due_date"),
    assigneeKind: text("assignee_kind").notNull(),
    assigneeUserId: text("assignee_user_id").references(() => users.id),
    externalContactId: uuid("external_contact_id"),
    status: text("status").notNull().default("open"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    completedBy: text("completed_by").references(() => users.id),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id),
    linkKind: text("link_kind"),
    linkId: text("link_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    foreignKey({
      name: "crm_task_thread_partner_fk",
      columns: [table.threadId, table.partnerId],
      foreignColumns: [crmThread.id, crmThread.partnerId],
    }),
    foreignKey({
      name: "crm_task_contact_partner_fk",
      columns: [table.externalContactId, table.partnerId],
      foreignColumns: [crmContact.id, crmContact.partnerId],
    }),
    index("crm_task_partner_idx").on(table.partnerId),
    index("crm_task_thread_idx").on(table.threadId),
    index("crm_task_open_due_idx")
      .on(table.dueDate)
      .where(sql`${table.status} = 'open'`),
    check("crm_task_status_valid", sql`${table.status} IN ('open', 'done', 'cancelled')`),
    check(
      "crm_task_assignee_consistent",
      sql`(${table.assigneeKind} = 'user' AND ${table.assigneeUserId} IS NOT NULL AND ${table.externalContactId} IS NULL) OR (${table.assigneeKind} = 'external' AND ${table.assigneeUserId} IS NULL)`,
    ),
    check("crm_task_link_consistent", crmLinkConsistent(table)),
    check("crm_task_link_kind_valid", crmLinkKindValid(table)),
  ],
);

// Dziennik dziennych maili: wiersz na dzień (Europe/Warsaw) zajmuje się przed wysyłką
// (wzór claimNotification, spec 0070) i znika po nieudanej wysyłce, żeby dzień nie był "zużyty".
export const crmDigestLog = pgTable("crm_digest_log", {
  digestDate: date("digest_date")
    .primaryKey()
    .default(sql`(now() AT TIME ZONE 'Europe/Warsaw')::date`),
  claimedAt: timestamp("claimed_at", { withTimezone: true }).defaultNow().notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  recipientCount: integer("recipient_count"),
});

// ---------------------------------------------------------------------------
// Zapytania o ekrany komercyjne ze strony /commercial-displays (spec 0083).
// Prosty zapis zgłoszenia zainteresowania bez konta i bez sprawy doradczej:
// dane kontaktowe, zastosowanie, czego dotyczy i opis. Zespół dostaje mail,
// a wiersz zostaje w bazie jako źródło prawdy. Wartości useCase/interests/status
// pilnują CHECK-i (lista w lib/commercial-display-inquiry-specs.ts).
// ---------------------------------------------------------------------------
export const commercialDisplayInquiry = pgTable(
  "commercial_display_inquiry",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contactName: text("contact_name").notNull(),
    company: text("company"),
    // Zawsze po normalizacji (małe litery, bez spacji): po nim liczymy limit zgłoszeń na dobę.
    contactEmail: text("contact_email").notNull(),
    contactPhone: text("contact_phone"),
    countryCode: text("country_code")
      .notNull()
      .references(() => country.code),
    useCase: text("use_case").notNull(),
    interests: text("interests").array().notNull(),
    screenCount: integer("screen_count"),
    message: text("message").notNull(),
    // Język strony, z której przyszło zgłoszenie (do odpowiedzi w tym samym języku).
    contactLocale: text("contact_locale").notNull().default("pl"),
    status: text("status").notNull().default("new"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      "commercial_display_inquiry_use_case",
      sql`${table.useCase} IN ('hotel', 'restaurant', 'pool-spa', 'residential', 'retail', 'other')`,
    ),
    check("commercial_display_inquiry_status", sql`${table.status} IN ('new', 'contacted', 'closed')`),
    check("commercial_display_inquiry_interests", sql`array_length(${table.interests}, 1) >= 1`),
    check(
      "commercial_display_inquiry_screen_count",
      sql`${table.screenCount} IS NULL OR ${table.screenCount} >= 1`,
    ),
    index("commercial_display_inquiry_email_created_idx").on(table.contactEmail, table.createdAt),
  ],
);
