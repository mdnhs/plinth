import { requireSignInPage, safeAdminNext } from "@/features/admin-shell";
import { headers } from "next/headers";
import { getAuth, pendingSecondFactorMethods, TwoFactorForm } from "@/features/auth";
import { getEnv } from "@/server/env";

// Reads searchParams per request (`next`, `reason`), so this page is never an instant navigation.
export const instant = false;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function AdminSignInCodePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requireSignInPage();
  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const nextPath = safeAdminNext(rawNext);
  const siteDomain = new URL(getEnv().NEXT_PUBLIC_SITE_URL).host;
  // Which factors to offer (AUTH-060); only readable with a valid pending challenge.
  const methods = (await pendingSecondFactorMethods(getAuth(), await headers())) ?? undefined;

  return <TwoFactorForm siteDomain={siteDomain} nextPath={nextPath} methods={methods} />;
}
