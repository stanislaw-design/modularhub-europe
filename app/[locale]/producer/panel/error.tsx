"use client";

import { PanelErrorView } from "@/components/support/PanelErrorView";

// Granica błędu panelu producenta (spec 0087 AC-23).
export default function ProducerPanelError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <PanelErrorView error={error} retry={retry} role="producer" />;
}
