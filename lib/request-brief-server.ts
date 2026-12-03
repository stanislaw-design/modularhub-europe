import { captureError } from "@/lib/observability/errors";
import { parseRequestBrief, type RequestBriefData, type RequestBriefSource } from "@/lib/request-brief";

// Spec 0093 AC-26 (Key invariants: odczyt jsonb przez safeParse): zepsuty `position_specs` albo
// `site_scope` nie psuje strony (sekcja znika), a błąd idzie do Sentry przez lib/observability.
export function readRequestBrief(
  requestId: string,
  source: RequestBriefSource,
  context: { path: string; viewer: "producer" | "admin" },
): RequestBriefData {
  const { brief, broken } = parseRequestBrief(source);
  if (broken.length > 0) {
    captureError(new Error(`project_request ${requestId}: invalid ${broken.join(", ")}`), {
      path: context.path,
      area: `request-brief-${context.viewer}`,
      section: broken.join(","),
    });
  }
  return brief;
}
