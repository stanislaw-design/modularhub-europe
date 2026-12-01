import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { client } from "@/lib/db/schema";

// Spec 0094 AC-1: stan początkowy zapytania z kreatora. Ustala go wyłącznie serwer z sesji i
// weryfikacji B2B klienta; przeglądarka nie ma pola, które na to wpływa.
export type ReviewState = "pending_review" | "open";

// null (gość albo e mail inny niż sesji) lub B2B inne niż "approved" => bramka.
export function reviewStateFor(clientRow: { b2bVerificationStatus: string } | null): ReviewState {
  return clientRow?.b2bVerificationStatus === "approved" ? "open" : "pending_review";
}

export async function reviewStateForClientId(clientId: string | null): Promise<ReviewState> {
  if (!clientId) return reviewStateFor(null);
  const [row] = await db
    .select({ b2bVerificationStatus: client.b2bVerificationStatus })
    .from(client)
    .where(eq(client.id, clientId));
  return reviewStateFor(row ?? null);
}
