import Studio from "@/components/studio/Studio";
import { requirePanelProducerSession } from "@/lib/panel-session";

export const instant = false;

export default async function StudioPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await requirePanelProducerSession(
    locale,
    `/${locale}/producer/panel/studio`,
  );
  return <Studio owner={session.user.id} />;
}
