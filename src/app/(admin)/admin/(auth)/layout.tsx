import type { ReactNode } from "react";
import { MAIN_ID, requireSignInPage } from "@/features/admin-shell";

/** Auth routes (`/admin/sign-in`, `/admin/sign-in/code`) render without the admin shell (AUTH-031). */
export default async function AdminAuthLayout({ children }: { children: ReactNode }) {
  await requireSignInPage();
  return (
    <main id={MAIN_ID} tabIndex={-1} className="min-h-dvh outline-none">
      {children}
    </main>
  );
}

