"use server";

import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { refresh } from "next/cache";
import { auth } from "@/auth";
import { quoteBelongsToClientSql } from "@/lib/client-panel-summary";
import { db } from "@/lib/db/client";
import {
  getClientIdForUser,
  getProducerVolumeVerificationStatus,
  getProjectRequestForBoardDetail,
} from "@/lib/db/queries";
import { projectQuote, projectRequestView } from "@/lib/db/schema";
import { captureError, trackEvent } from "@/lib/observability";
import { requireProducerActor } from "@/lib/producer-actor";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Spec 0088 AC-15 (i 0089 AC-10): zapis „otwarte” ogłoszenia ModularProjects dla zalogowanego użytkownika.
// Woła go tylko komponent kliencki po zamontowaniu strony (nigdy render ani prefetch).
// Ta sama kontrola dostępu co strona szczegółu: dopasowanie do firmy i weryfikacja wolumenowa
// (projekt własny ModularHub ją omija). Brak dostępu albo obce id: cichy no-op.
export async function markProjectRequestViewed(requestId: string): Promise<void> {
  if (!UUID_PATTERN.test(requestId)) return;
  const actor = await requireProducerActor();
  if (!actor) return;

  try {
    const [volumeStatus, detail] = await Promise.all([
      getProducerVolumeVerificationStatus(actor.producerId),
      getProjectRequestForBoardDetail(requestId, actor.producerId),
    ]);
    if (!detail) return;
    if (volumeStatus !== "approved" && !detail.isPlatformOwned) return;

    // Spec 0089 AC-10: to samo otwarcie oznacza decyzję w sprawie ofert firmy (accepted albo
    // rejected, także warianty 0077) jako zobaczoną. Tylko z NULL na wartość, nigdy cofane.
    const [newViews, seenDecisions] = await db.batch([
      db
        .insert(projectRequestView)
        .values({ projectRequestId: requestId, userId: actor.userId })
        .onConflictDoNothing()
        .returning({ id: projectRequestView.projectRequestId }),
      db
        .update(projectQuote)
        .set({ producerDecisionViewedAt: new Date() })
        .where(
          and(
            eq(projectQuote.projectRequestId, requestId),
            eq(projectQuote.producerId, actor.producerId),
            inArray(projectQuote.status, ["accepted", "rejected"]),
            isNull(projectQuote.producerDecisionViewedAt),
          ),
        )
        .returning({ id: projectQuote.id }),
    ]);
    // Licznik w menu żyje w układzie panelu, którego nawigacja w obrębie panelu nie renderuje
    // ponownie. Odświeżenie routera tylko wtedy, gdy coś się faktycznie zmieniło.
    if (newViews.length > 0 || seenDecisions.length > 0) refresh();
  } catch (error) {
    captureError(error, { path: "markProjectRequestViewed", userId: actor.userId, area: "producer-panel" });
  }
}

// Spec 0088 AC-25: wyświetlenie /panel/quotes oznacza opublikowane, jeszcze nieobejrzane wyceny
// tego klienta jako obejrzane. Tylko z NULL na wartość, tylko wyceny jego własnych zapytań.
export async function markProjectQuotesViewedByClient(): Promise<void> {
  const session = await auth();
  if (!session || session.user.role !== "client") return;

  try {
    const clientId = await getClientIdForUser(session.user.id);
    if (!clientId) return;
    const seen = await db
      .update(projectQuote)
      .set({ clientViewedAt: new Date() })
      .where(
        and(
          isNotNull(projectQuote.publishedToClientAt),
          isNull(projectQuote.clientViewedAt),
          quoteBelongsToClientSql(clientId),
        ),
      )
      .returning({ id: projectQuote.id });
    // Ten sam powód co wyżej: licznik w menu panelu klienta odświeża się tylko po zmianie.
    if (seen.length > 0) refresh();
  } catch (error) {
    captureError(error, { path: "markProjectQuotesViewedByClient", userId: session.user.id, area: "client-panel" });
  }
}

// Spec 0088 AC-5: kliknięcie telefonu w menu „?”. trackEvent jest tylko serwerowy, więc
// przeglądarka woła tę akcję; panel przychodzi z listy dozwolonych wartości.
export async function trackSupportPhoneClicked(panel: string): Promise<void> {
  if (panel !== "producer" && panel !== "client") return;
  const session = await auth();
  if (!session) return;
  trackEvent("support_phone_clicked", { panel }, session.user.id);
}
