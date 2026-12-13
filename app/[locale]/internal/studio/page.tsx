import { redirect } from "next/navigation";
import { auth } from "@/auth";
import Studio from "@/components/studio/Studio";

export const instant = false;
export const metadata = {
  title: "Kreator domu 3D · Beta testy",
  robots: { index: false, follow: false },
};

export default async function InternalStudioPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await auth();
  const selfHref = `/${locale}/internal/studio`;

  if (!session) {
    redirect(`/${locale}/login?callbackUrl=${encodeURIComponent(selfHref)}`);
  }
  if (session.user.role !== "admin") {
    redirect(`/${locale}`);
  }

  return <Studio owner={session.user.id} adminBeta />;
}
