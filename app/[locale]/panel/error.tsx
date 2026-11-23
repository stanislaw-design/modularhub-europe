"use client";

import { PanelErrorView } from "@/components/support/PanelErrorView";

// Granica błędu panelu inwestora (spec 0087 AC-23).
export default function ClientPanelError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <PanelErrorView error={error} retry={retry} role="client" />;
}
