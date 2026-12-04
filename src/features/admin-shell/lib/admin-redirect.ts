export type AdminSessionState =
  | { state: "signed_out" }
  | { state: "two_factor_pending" }
  | { state: "owner"; owner: { id: string; email: string } };

const SIGN_IN_PATH = "/admin/sign-in";
const CODE_PATH = "/admin/sign-in/code";

function hasDotDotSegment(value: string): boolean {
  return value.split("/").some((segment) => {
    if (segment === ".." || segment === ".") return true;
    try {
      const decoded = decodeURIComponent(segment);
      return decoded === ".." || decoded === ".";
    } catch {
      return true;
    }
  });
}

/**
 * Validates an admin `next` redirect target (ADM-004): must be a same-origin path equal to `/admin` or
 * starting with `/admin/`, with no scheme, protocol-relative `//`, backslash, whitespace, dot segments or
 * sign-in loop. Anything else falls back to `/admin`.
 */
export function safeAdminNext(raw: unknown): string {
  if (typeof raw !== "string") return "/admin";
  if (!raw.startsWith("/admin")) return "/admin";
  if (/[\s\u0000-\u001f\u007f]/.test(raw)) return "/admin";
  if (raw.includes("\\") || raw.includes("//")) return "/admin";
  let url: URL;
  try {
    url = new URL(raw, "https://plinth.local");
  } catch {
    return "/admin";
  }
  if (url.origin !== "https://plinth.local") return "/admin";
  if (url.pathname !== "/admin" && !url.pathname.startsWith("/admin/")) return "/admin";
  if (hasDotDotSegment(url.pathname)) return "/admin";
  if (url.pathname === SIGN_IN_PATH || url.pathname.startsWith(`${SIGN_IN_PATH}/`)) return "/admin";
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * Computes the server redirect destination for an admin page request given its session state (ADM-004..006),
 * or `null` when the route may render.
 */
export function adminRedirect(
  pathname: string,
  search: string,
  session: AdminSessionState,
): string | null {
  const isSignIn = pathname === SIGN_IN_PATH;
  const isCode = pathname === CODE_PATH;
  const params = new URLSearchParams(search);

  if (session.state === "owner") {
    if (isSignIn || isCode) return safeAdminNext(params.get("next"));
    return null;
  }

  if (session.state === "two_factor_pending") {
    if (isSignIn || isCode) return null;
    const next = safeAdminNext(`${pathname}${search}`);
    return `${CODE_PATH}?next=${encodeURIComponent(next)}`;
  }

  if (isSignIn) return null;
  if (isCode) {
    const rawNext = params.get("next");
    if (!rawNext) return SIGN_IN_PATH;
    return `${SIGN_IN_PATH}?next=${encodeURIComponent(safeAdminNext(rawNext))}`;
  }

  const next = safeAdminNext(`${pathname}${search}`);
  return `${SIGN_IN_PATH}?next=${encodeURIComponent(next)}`;
}

