import { cookies } from "next/headers";
import { parseTheme, themeCookies, type Theme } from "@/shared/lib/theme";

/**
 * The single source of the theme for a request. Today it reads the dev override cookies.
 * Phase 2 precedence: on the public site the owner's saved database theme always wins; the cookies
 * apply only on dev/gallery routes and admin preview. Calling it makes the caller request-bound
 * (see docs/architecture.md, "Theme on the server").
 */
export async function getRequestTheme(): Promise<Theme> {
  const store = await cookies();
  return parseTheme({
    mode: store.get(themeCookies.mode)?.value,
    accent: store.get(themeCookies.accent)?.value,
  });
}
