import { Container, Stack } from "@/components/ui";
import { LoginForm } from "@/components/auth/LoginForm";
import { safeInternalPath } from "@/lib/safe-internal-path";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default async function LogowaniePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const [{ locale }, { callbackUrl }] = await Promise.all([params, searchParams]);
  // Only ever redirect to a relative in-app path (open redirect protection,
  // per Auth.js's own "validate redirects" guidance).
  const safeCallbackUrl = safeInternalPath(callbackUrl) ?? `/${locale}`;

  return (
    <Container className="py-brand-6">
      {/* Bez dużego logo nad formularzem: nagłówek strony już je pokazuje (link do strony głównej). */}
      <Stack gap={5} className="mx-auto max-w-lg">
        <LoginForm locale={locale} callbackUrl={safeCallbackUrl} />
      </Stack>
    </Container>
  );
}
