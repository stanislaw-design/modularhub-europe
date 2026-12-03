export type Role = "klient" | "producent";

export type ObservabilityEnvironment = "development" | "staging" | "production";

export type ErrorContext = {
  path?: string;
  role?: Role;
  userId?: string;
  distinctId?: string;
  // Gdzie błąd został złapany i połknięty (np. strona główna ukrywa sekcję), żeby dało się
  // ustawić alert w Sentry (spec 0073 AC-8).
  area?: string;
  section?: string;
};

export type EventName =
  | "user_registered"
  | "product_added"
  | "product_updated"
  | "product_deleted"
  | "query_sent"
  | "offer_submitted"
  | "offer_accepted"
  | "offer_rejected"
  | "payment_completed"
  | "order_status_changed"
  | "product_favorited"
  | "project_request_submitted"
  // Spec 0092 AC-27: jedno wysłanie kreatora (grupa N zapytań), bez danych osobowych.
  | "project_request_group_submitted"
  // Spec 0094 AC-14: decyzja admina o grupie z bramki akceptacji (bez danych osobowych i bez notatki).
  | "project_request_group_reviewed"
  | "platform_project_created"
  | "platform_quote_marked"
  | "platform_selection_finished"
  | "platform_quote_variant_withdrawn"
  | "bulk_product_inquiry_submitted"
  | "commercial_display_inquiry_submitted"
  | "request_cancelled_by_client"
  | "request_closed_by_staff"
  | "request_reopened"
  | "project_quote_outcome_reported"
  | "project_quote_submitted"
  // Spec 0095 AC-28: kreator wyceny (source, isRevision, step; bez kwot i treści).
  | "quote_wizard_started"
  | "quote_draft_saved"
  | "quote_wizard_step_viewed"
  | "project_quote_selected"
  | "large_order_connected"
  | "project_quote_pdf_uploaded"
  | "inquiry_attachment_uploaded"
  | "producer_volume_verification_decided"
  | "client_b2b_verification_decided"
  | "case_created"
  | "case_first_advisor_reply"
  | "case_brief_approved"
  | "case_invitation_sent"
  | "case_offer_submitted"
  | "case_comparison_published"
  | "case_finalist_selected"
  | "case_closed_no_choice"
  | "notification_email_sent"
  | "notification_email_failed"
  | "onboarding_guide_hidden"
  | "support_ticket_submitted"
  | "support_phone_clicked"
  // Spec 0091 AC-20: otwarcie poradnika w Pomocy (slug i źródło wejścia, bez treści wyszukiwania).
  | "help_tutorial_opened"
  // Spec 0090 AC-20: zdarzenia z przeglądarki (lib/observability/analytics-client.ts).
  | "entry_door_selected"
  | "request_cta_clicked"
  // Spec 0092 AC-27: koszyk i kreator zapytania (z przeglądarki, tylko po zgodzie).
  | "inspiration_added"
  | "inspiration_removed"
  | "request_wizard_step";
