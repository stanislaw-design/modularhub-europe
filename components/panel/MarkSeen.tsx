"use client";

import { useEffect } from "react";
import { markProjectQuotesViewedByClient, markProjectRequestViewed } from "@/lib/panel-seen-actions";

// Spec 0088 Key invariants: zapis „otwarte” i „obejrzane” tylko z efektu po zamontowaniu w
// przeglądarce (wzór MarkOfferViewed), nigdy przy renderze na serwerze ani przy prefetchu linku.
// Nic nie renderują.

export function MarkProjectRequestViewed({ requestId }: { requestId: string }) {
  useEffect(() => {
    void markProjectRequestViewed(requestId);
  }, [requestId]);
  return null;
}

export function MarkProjectQuotesViewed() {
  useEffect(() => {
    void markProjectQuotesViewedByClient();
  }, []);
  return null;
}
